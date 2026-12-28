import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), "skills-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
const skills = fileURLToPath(new URL("../skills/", import.meta.url))

function run(script, args, { cwd, input, status = 0 } = {}) {
  const result = spawnSync(
    process.execPath,
    [join(skills, script), ...args],
    {
      encoding: "utf8",
      cwd,
      input,
      timeout: 15000,
    },
  )
  assert.ifError(result.error)
  assert.equal(result.status, status, result.stderr + result.stdout)
  return result.stdout
}
const read = "scoped-read/scripts/read.mjs"
const delta = "review-delta/scripts/delta.mjs"
const digest = "verify-digest/scripts/digest.mjs"
// Only the digest command form needs a leading separator after the script path.
const commandSeparator = process.versions.bun ? ["--", "--"] : ["--"]
const fingerprint = (text) => text.match(/fingerprint=([a-f0-9]+)/)[1]

test("scoped-read merges overlapping ranges and only reuses complete results", (t) => {
  const cwd = temp(t)
  const args = ["--find", "a.b", "--context", "1", "--lines", "2-3", "--", "示 例.ts"]
  writeFileSync(join(cwd, "示 例.ts"), "a-b\r\na.b\r\nlast\r\n")
  const text = run(read, args, { cwd })
  assert.match(text, /complete hits=1 lines=3\/3/)
  const seen = ["--seen", fingerprint(text)]
  assert.match(run(read, [...seen, ...args], { cwd }), /^unchanged /)
  writeFileSync(join(cwd, "示 例.ts"), "new\na.b\n" + "x".repeat(2000))
  const clipped = run(read, [...seen, ...args], { cwd })
  assert.match(clipped, /partial/)
  assert.match(run(read, ["--seen", fingerprint(clipped), ...args], { cwd }), /partial/)
  assert.match(run(read, ["--lines", "4", "--", "示 例.ts"], { cwd, status: 1 }), /empty/)
})

function repository(t) {
  const cwd = temp(t)
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd, encoding: "utf8" },
    )
  git("init", "-q")
  return { cwd, git }
}

test("review-delta handles an initial commit without a HEAD", (t) => {
  const { cwd, git } = repository(t)
  writeFileSync(join(cwd, "first"), "one\n")
  git("add", "first")
  assert.match(run(delta, [], { cwd }), /staged files=1 \+1 -0/)
})

test("review-delta separates branch, index and disk, and hashes content beyond line counts", (t) => {
  const { cwd, git } = repository(t)
  const save = (s) => writeFileSync(join(cwd, "a b"), s + "\n")
  save("one")
  git("add", ".")
  git("commit", "-qm", "one")
  save("two")
  git("commit", "-qam", "two")
  save("three")
  git("add", ".")
  save("four")
  writeFileSync(join(cwd, "extra"), "untracked")
  const before = git("status", "--porcelain")
  const branch = run(delta, ["--base", "HEAD~1"], { cwd })
  assert.match(branch, /committed only[\s\S]*branch files=1/)
  assert.doesNotMatch(branch, /unstaged|extra/)
  const work = run(delta, [], { cwd })
  assert.match(work, /staged files=1[\s\S]*unstaged files=1[\s\S]*untracked=1/)
  const seen = ["--seen", fingerprint(work)]
  assert.match(run(delta, seen, { cwd }), /tracked diff unchanged[\s\S]*extra/)
  save("five")
  assert.doesNotMatch(run(delta, seen, { cwd }), /tracked diff unchanged/)
  assert.equal(git("status", "--porcelain"), before)
})

test("verify-digest preserves failure, strips ANSI and keeps output bounded", () => {
  const code =
    'console.error("\\x1b[31merror TS1234\\x1b[0m"); console.log("pass\\n".repeat(5000)); process.exitCode = 7'
  const text = run(digest, [...commandSeparator, process.execPath, "-e", code], { status: 7 })
  assert.match(text, /exit=7[\s\S]*TS1234/)
  assert.ok(text.length < 3500 && !text.includes("\x1b"))
  assert.match(
    run(digest, ["--stdin"], { input: "passed 3 tests" }),
    /exit=unknown[\s\S]*passed 3 tests/,
  )
  assert.match(run(digest, [...commandSeparator, "nonexistent-program-12341234"], { status: 127 }), /exit=127/)
})

test("verify-digest forwards spaced arguments and downstream separators unchanged", (t) => {
  const probe = join(temp(t), "print args.mjs")
  writeFileSync(probe, "console.log(JSON.stringify(process.argv.slice(2)))")
  const args = ["a b", "--", "--flag"]
  const output = run(digest, [...commandSeparator, process.execPath, probe, ...args])
  assert.ok(output.includes(JSON.stringify(args)), output)
})

test("verify-digest rejects --stdin mixed with a command instead of silently skipping it", () => {
  run(digest, ["--stdin", "--", process.execPath, "--version"], { input: "", status: 1 })
})

test("verify-digest keeps the actual Vitest diff even when unchanged object lines intervene", () => {
  const input = [
    "FAIL test",
    "AssertionError: expected objects to deeply equal",
    "- Expected",
    "+ Received",
    "  {",
    '    "a": 1,',
    '-   "completed": true,',
    '+   "completed": false,',
    '    "title": "Updated",',
    "  }",
    "❯ http.test.ts:24:64",
    "Test Files  1 failed",
    "Tests  1 failed",
    "Start at 15:40",
    "Duration 693ms",
  ].join("\n")
  const text = run(digest, ["--stdin"], { input })
  assert.match(text, /- +"completed": true,[\s\S]*\+ +"completed": false,/)
  assert.match(text, /http.test.ts:24:64/)
})

test("scoped-read does not leave a heading without any lines at the budget boundary", (t) => {
  const cwd = temp(t)
  for (const name of ["first", "second"]) writeFileSync(join(cwd, name), "x".repeat(58))
  const text = run(read, ["--lines", "1", "--budget", "256", "--", "first", "second"], { cwd })
  assert.ok(text.length <= 256)
  assert.match(text, /partial hits=0 lines=1\/2/)
  assert.doesNotMatch(text, /--- second/)
})

test("review-delta distinguishes a diverged base from its merge base", (t) => {
  const { cwd, git } = repository(t)
  git("commit", "-qm", "first", "--allow-empty")
  git("commit", "-qm", "upstream", "--allow-empty")
  git("branch", "prior-review")
  git("checkout", "-q", "--detach", "HEAD~1")
  git("commit", "-qm", "work", "--allow-empty")
  const direct = run(delta, ["--base", "HEAD~1"], { cwd })
  const diverged = run(delta, ["--base", "prior-review", "--seen", fingerprint(direct)], { cwd })
  assert.match(diverged, /base is not an ancestor/)
  assert.doesNotMatch(diverged, /unchanged/)
})

test("scoped-read keeps the hit visible near the end of a clipped line", (t) => {
  const cwd = temp(t)
  writeFileSync(join(cwd, "row"), "x".repeat(3000) + "needle" + "y".repeat(200))
  const result = run(read, ["--find", "needle", "--budget", "600", "--", "row"], { cwd })
  assert.ok(result.length <= 600)
  assert.match(result, /1 \| .*needle.*line clipped/)
  assert.match(result, /partial hits=1/)
})

test("review-delta never reuses a worktree fingerprint during an unresolved merge", (t) => {
  const { cwd, git } = repository(t)
  function commit(text) {
    writeFileSync(join(cwd, "conflict.txt"), text + "\n")
    git("add", ".")
    git("commit", "-qm", text)
  }
  commit("base")
  git("branch", "topic-test")
  commit("ours")
  const previous = git("rev-parse", "HEAD").trim()
  git("checkout", "-q", "topic-test")
  commit("theirs")
  assert.throws(() => git("-c", "merge.conflictStyle=merge", "merge", previous))
  assert.match(git("ls-files", "-u"), /conflict.txt/)
  const result = spawnSync(
    process.execPath,
    [join(skills, delta), "--seen", "abc"],
    {
      cwd,
      encoding: "utf8",
    },
  )
  assert.equal(result.status, 1)
  assert.match(result.stderr, /unmerged/i)
  assert.doesNotMatch(result.stdout, /fingerprint|unchanged/)
  assert.match(run(delta, ["--base", previous], { cwd }), /committed only/)
})

test("verify-digest keeps successful checks out of the failure excerpt", () => {
  const input = [
    "pass: Found no warnings, lint errors, or type errors in 28 files",
    "Test Files 6 passed (6)",
    "Tests 14 passed (14)",
    "Production Web assets, API contract and error path OK",
    "vp run: 8/8 successful.",
  ].join("\n")
  const result = run(digest, ["--stdin"], { input })
  assert.doesNotMatch(result, /\[signals\]/)
  assert.match(result, /14 passed/)
})
