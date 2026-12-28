import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { setTimeout } from "node:timers/promises"
import { fileURLToPath } from "node:url"

const script = fileURLToPath(new URL("../skills/project-skills-update/scripts/check.mjs", import.meta.url))
const source = "team/collection"
const row = (name, status = "up_to_date") => ({ name, scope: "project", source, status, hash: "internal" })
const entry = { source, sourceType: "github", computedHash: "internal" }
const lock = { version: 2, skills: { a: entry, b: entry } }

function createProject(t, current = lock) {
  const project = mkdtempSync(join(tmpdir(), "project-skills-update-"))
  t.after(() => rmSync(project, { recursive: true, force: true }))
  writeFileSync(join(project, "skills-lock.json"), JSON.stringify(current))
  return project
}

function check(t, input, names, exit, current) {
  const project = createProject(t, current)
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, source, ...names], {
    cwd: project,
    input: typeof input === "string" ? input : JSON.stringify(input),
    encoding: "utf8",
  })
  assert.equal(status, exit, stderr || stdout)
  assert.doesNotMatch(stdout + stderr, /internal/)
  if (exit === 2) {
    assert.equal(stdout, "")
    assert.ok(stderr.trim())
    return
  }
  assert.equal(stderr, "")
  return JSON.parse(stdout)
}

test("only the requested project set can pass, regardless of order", (t) => {
  const a = row("a")
  const b = row("b")
  assert.deepEqual(check(t, [b, a], ["a", "b"], 0), [
    { name: "a", status: "up_to_date", modified: false, explicitRef: false },
    { name: "b", status: "up_to_date", modified: false, explicitRef: false },
  ])
  for (const rows of [[], [a], [a, a], [a, b, row("c")], [a, row("c")]]) {
    check(t, rows, ["a", "b"], 2)
  }
  check(t, [a, a], ["a", "a"], 2)
})

test("waits for a live pipe while the upstream check is still fetching", async (t) => {
  const project = createProject(t)
  const child = spawn(process.execPath, [script, source, "a"], { cwd: project })
  const closed = once(child, "close")
  let stderr = ""
  child.stderr.on("data", chunk => { stderr += chunk })
  child.stdout.resume()
  child.stdin.write("[")
  await setTimeout(200)
  if (child.stdin.writable) child.stdin.end(JSON.stringify(row("a")) + "]")
  const [status] = await closed
  assert.equal(status, 0, stderr)
})

test("same name from a different source or global scope cannot satisfy a project check", (t) => {
  for (const changes of [{ scope: "global" }, { source: "elsewhere/collection" }, { source: null }]) {
    check(t, [{ ...row("a"), ...changes }], ["a"], 2)
  }
})

test("reports an explicit ref without exposing it, even if skills check says up_to_date", (t) => {
  const current = { version: 2, skills: { a: { ...entry, ref: "internal-release" } } }
  assert.equal(check(t, [row("a")], ["a"], 1, current)[0].explicitRef, true)
})

test("rejects stale input and mismatched or unknown lock records", (t) => {
  for (const current of [
    {}, { ...lock, version: 3 }, { ...lock, skills: {} },
    ...[{ source: "elsewhere/collection" }, { computedHash: "stale" }, { sourceType: "local" }]
      .map(change => ({ version: 2, skills: { a: { ...entry, ...change } } })),
  ]) check(t, [row("a")], ["a"], 2, current)
})

test("reports available updates, missing files and local edits without changing them", (t) => {
  for (const status of ["outdated", "missing", "modified"]) {
    const result = check(t, [row("a", status), row("b")], ["a", "b"], 1)
    assert.equal(result[0].status, status)
    check(t, [{ ...row("a", status), hash: "stale" }], ["a"], 2)
    assert.equal(result[0].modified, status === "modified")
  }
  for (const status of ["up_to_date", "outdated"]) {
    const result = check(t, [{ ...row("a", status), modified: true }], ["a"], 1)
    assert.equal(result[0].modified, true)
  }
})

test("fails closed on unknown, skipped, failed or malformed responses without quoting the input", (t) => {
  for (const input of [
    "", "internal", "{internal", {}, [null], [row("a", "skipped")], [row("a", "failed")],
    [row("a", "unknown")], [{ ...row("a"), modified: "false" }],
    [{ ...row("a"), error: "internal" }], [{ ...row("a"), hash: null }],
  ]) check(t, input, ["a"], 2)
  check(t, [row("a")], [], 2)
})
