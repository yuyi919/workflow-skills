import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import { setTimeout } from "node:timers/promises"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const script = fileURLToPath(new URL("../skills/backlog-workflow/scripts/inspect.mjs", import.meta.url))
const issue = ["--issue", "https://github.com/team/repo/issues/123"]
const check = ["--check"]
const entry = (id, ...references) => ({
  id, title: "关联工作", status: "Done", assignees: ["@a"], references,
})
const list = (...tasks) => ({ schemaVersion: 1, kind: "task-list", tasks })
const item = (index, checked) => ({ index, text: "internal text", checked })
const view = (fields = {}) => ({
  schemaVersion: 1,
  kind: "task-view",
  task: {
    ...entry("T-1"), archived: false, dependencies: [], subtasks: [],
    acceptanceCriteria: [item(1, true)], definitionOfDone: [],
    readiness: { isBlocked: false, blockingDependencies: [], missingDependencies: [] },
    ...fields,
  },
})

function inspect(args, data, expected = 0) {
  const result = spawnSync(process.execPath, [script, ...args], {
    input: typeof data === "string" ? data : JSON.stringify(data),
    encoding: "utf8",
  })
  assert.equal(result.status, expected, result.stderr || result.stdout)
  assert.doesNotMatch(result.stdout + result.stderr, /internal text/)
  if (expected === 2) {
    assert.equal(result.stdout, "")
    assert.ok(result.stderr)
    return
  }
  assert.equal(result.stderr, "")
  return JSON.parse(result.stdout)
}

test("waits for a complete task list on a slow pipe", async () => {
  const child = spawn(process.execPath, [script, ...issue])
  const closed = once(child, "close")
  let output = ""
  child.stdout.on("data", chunk => { output += chunk })
  const input = JSON.stringify(list(entry("T-1", issue[1])))
  child.stdin.write(input.slice(0, 10))
  await setTimeout(200)
  if (child.stdin.writable) child.stdin.end(input.slice(10))
  assert.equal((await closed)[0], 0)
  assert.equal(JSON.parse(output).matches[0].id, "T-1")
})

test("finds every matching task, including Done, once per task and only in the requested repository", () => {
  const tasks = list(
    entry("T-1", "#123", issue[1], "TEAM/Repo#123"),
    entry("T-2", issue[1] + "/?x=1#issuecomment-456"),
    entry("T-3", "Ref: Team/Repo#123"),
    entry("T-4", "team/other#123", issue[1] + "4", "https://github.com/team/repo/pull/123"),
    entry("T-5", "https://github.com.example.org/team/repo/issues/123", "#12"),
    entry("T-6", "Ref: #123"), entry("T-7", "#123"),
  )
  const { matches, verifyRepo } = inspect(issue, tasks)
  assert.deepEqual(matches.map(t => t.id), ["T-1", "T-2", "T-3"])
  assert.deepEqual(matches[0], { id: "T-1", title: "关联工作", status: "Done", assignees: ["@a"] })
  assert.deepEqual(verifyRepo.map(t => t.id), ["T-6", "T-7"])
  assert.deepEqual(inspect(["--issue", "Team/REPO#123"], tasks), { matches, verifyRepo })
})

test("distinguishes an empty list from unusable input, partial pages and ambiguous targets", () => {
  assert.deepEqual(inspect(issue, list()), { matches: [], verifyRepo: [] })
  for (const invalid of [
    "", "{internal text", view(), { ...list(), schemaVersion: 2 },
    { ...list(), total: 2, nextSkip: 1 }, { ...list(), total: 5, nextSkip: null },
    list({ ...entry("T-1"), references: null }), list(entry("T-1", 123)),
  ]) inspect(issue, invalid, 2)
  for (const target of ["#123", "team/repo#0", "https://github.com/team/repo/pull/123"]) {
    inspect(["--issue", target], list(), 2)
  }
})

test("reports unchecked AC and DoD by their actual 1-based indices even when Done", () => {
  const report = inspect(check, view({
    acceptanceCriteria: [item(1, true), item(2, false)],
    definitionOfDone: [item(1, false), item(2, true)],
  }), 1)
  assert.equal(report.status, "Done")
  assert.deepEqual(report.openAC, [2])
  assert.deepEqual(report.openDoD, [1])
})

test("separates dependency blockers from records that still need manual review", () => {
  const report = inspect(check, view({
    dependencies: ["T-2", "T-3"],
    subtasks: [{ id: "T-1.1", title: "internal text" }],
    readiness: { isBlocked: true, blockingDependencies: ["T-2"], missingDependencies: ["T-3"] },
  }), 1)
  assert.deepEqual(report.blockingDependencies, ["T-2"])
  assert.deepEqual(report.missingDependencies, ["T-3"])
  assert.deepEqual(report.subtasks, ["T-1.1"])
  assert.equal(inspect(check, view({ acceptanceCriteria: [] }), 1).noAC, true)
  assert.equal(inspect(check, view({ archived: true }), 1).archived, true)
  const clean = inspect(check, view({ status: "In Progress", dependencies: ["T-2"] }))
  assert.deepEqual(clean.dependencies, ["T-2"])
  assert.equal(clean.status, "In Progress")
})

test("rejects incomplete checklists and incompatible schema instead of reporting success", () => {
  for (const invalid of [
    list(), view({ readiness: null }), view({ definitionOfDone: null }),
    view({ acceptanceCriteria: [item(0, false)] }), view({ acceptanceCriteria: [item(1, "false")] }),
    view({ acceptanceCriteria: [item(1, true), item(1, true)] }),
  ]) inspect(check, invalid, 2)
  inspect(["--check", "extra"], view(), 2)
})
