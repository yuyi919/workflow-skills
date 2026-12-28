import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import * as zlib from "node:zlib"
import { cloudAudit } from "../skills/codex-usage-audit/scripts/cloud.mjs"

const until = "2025-02-02T00:00:00Z"
const reply = (data) => ({ content: [{ text: JSON.stringify(data) }] })
const start = "2025-02-01T00:00:00Z"
const usage = {
  input_tokens: 9,
  cached_input_tokens: 4,
  output_tokens: 3,
  reasoning_output_tokens: 2,
  total_tokens: 12,
}
const meta = (id) => ({ type: "session_meta", timestamp: start, payload: { id } })
const record = (response_id, u = usage, timestamp = start) => ({
  type: "token_usage_record",
  timestamp,
  payload: { response_id, usage: u },
})
function audit(t, files, status = 0) {
  const home = mkdtempSync(join(tmpdir(), "audit-"))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  for (const dir of ["sessions", "archived_sessions"]) mkdirSync(join(home, dir))
  for (const [name, rows] of Object.entries(files)) {
    const data = Buffer.from(rows.map((row) => JSON.stringify(row)).join("\n"))
    writeFileSync(join(home, name), name.endsWith(".zst") ? zlib.zstdCompressSync(data) : data)
  }
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("../skills/codex-usage-audit/scripts/audit.mjs", import.meta.url)), "1", until, home],
    { encoding: "utf8", timeout: 15000 },
  )
  assert.ifError(result.error)
  assert.equal(result.status, status, result.stderr + result.stdout)
  assert.doesNotMatch(result.stdout + result.stderr, /private-text/)
  return JSON.parse(result.stdout)
}

test("usage avoids double-counting archived, inherited and endpoint records", (t) => {
  const rows = [
    meta("parent"),
    {
      type: "response_item",
      timestamp: start,
      payload: { type: "function_call", name: "exec_command", arguments: "cat private-text" },
    },
    record("r1"),
    record("r2", usage, until),
  ]
  const result = audit(t, {
    "sessions/p.jsonl": rows,
    "archived_sessions/p.jsonl": rows,
    "sessions/c.jsonl": [
      meta("child"),
      { ...record("fork"), payload: { thread_id: "parent", usage } },
      record("child-r"),
    ],
  })
  assert.equal(result.stats.duplicates, 1)
  assert.deepEqual(result.totals, {
    requests: 2,
    total: 24,
    fresh: 10,
    cached: 8,
    output: 6,
    reasoning: 4,
  })
  assert.equal(result.byOperation.read.requests, 1)
})

test("usage reads Zstandard archives", {
  skip: typeof zlib.zstdCompressSync !== "function" || typeof zlib.createZstdDecompress !== "function"
    ? "Zstandard unavailable" : false,
}, (t) => {
  const result = audit(t, { "archived_sessions/p.jsonl.zst": [meta("parent"), record("r1")] })
  assert.equal(result.totals.total, 12)
})

test("legacy mode accounts for deltas, not the full pre-window total", (t) => {
  const event = (timestamp, total) => ({
    type: "event_msg",
    timestamp,
    payload: { type: "token_count", info: { total_token_usage: total } },
  })
  const doubled = Object.fromEntries(Object.entries(usage).map(([k, v]) => [k, v * 2]))
  const result = audit(t, {
    "sessions/l.jsonl": [
      meta("old"),
      event("2025-01-31T23:59:59Z", usage),
      event(start, doubled),
      event(start, doubled),
    ],
  })
  assert.equal(result.stats.legacyFiles, 1)
  assert.equal(result.totals.total, 12)
})

test("invalid records do not poison subsequent totals or appear as clean success", (t) => {
  const result = audit(
    t,
    {
      "sessions/x.jsonl": [
        meta("thread"),
        null,
        record("broken", { ...usage, reasoning_output_tokens: 99 }),
        record("ok"),
      ],
    },
    2,
  )
  assert.equal(result.totals.total, 12)
  assert.equal(result.stats.badLines, 1)
  assert.equal(result.stats.invalid, 1)
})

test("missing legacy first delta remains visible alongside valid results", (t) => {
  const result = audit(
    t,
    {
      "sessions/a.jsonl": [
        meta("a"),
        {
          type: "event_msg",
          timestamp: start,
          payload: { type: "token_count", info: { total_token_usage: usage } },
        },
      ],
      "sessions/b.jsonl": [meta("b"), record("ok")],
    },
    2,
  )
  assert.equal(result.stats.missing, 1)
  assert.equal(result.totals.total, 12)
})

test("cloud mock deduplicates lists, follows item pages and separates unknown sizes", async () => {
  const command = {
    type: "commandExecution",
    command: "cat private-text",
    output: { originalChars: 20 },
    exitCode: 0,
  }
  const result = await cloudAudit(
    {
      mcp__codex_app__list_threads: ({ archived, cursor }) =>
        reply({
          threads: [{ id: "a", createdAt: 2, updatedAt: 10 }],
          nextCursor: !archived && !cursor ? "next" : null,
        }),
      mcp__codex_app__read_thread: ({ itemCursor }) =>
        itemCursor
          ? reply({
              turnId: "1",
              items: [command, { ...command, output: null }, { type: "contextCompaction" }],
            })
          : reply({
              turns: [
                { id: "1", startedAt: 2, completedAt: 5, items: [command], nextItemCursor: "n" },
                { id: "2", startedAt: 3, completedAt: 11, items: [command] },
              ],
              page: { nextCursor: null },
            }),
    },
    1,
    10,
  )
  assert.equal(result.listed, 1)
  assert.equal(result.read, 1)
  assert.equal(result.turns, 1)
  assert.equal(result.boundary, 1)
  assert.equal(result.unknownSize, 1)
  assert.equal(result.chars, 40)
  assert.equal(result.repeatReads, 1)
  assert.equal(result.repeatChars, 20)
  assert.equal(result.compactions, 1)
  assert.doesNotMatch(JSON.stringify(result), /private-text/)
})

test("cloud audit fails clearly if the host has no compatible thread APIs", async () => {
  await assert.rejects(cloudAudit({}, 1, 2), /list_threads.*read_thread/)
})

test("cloud pagination keeps partial evidence and terminates on a repeated cursor", async () => {
  const r = await cloudAudit(
    {
      mcp__codex_app__list_threads: () => ({
        structuredContent: { threads: [{ id: "a", createdAt: 2, updatedAt: 8 }] },
      }),
      mcp__codex_app__read_thread: ({ itemCursor }) =>
        itemCursor
          ? reply({ turnId: "t", items: [], nextItemCursor: "repeat" })
          : reply({
              turns: [
                {
                  id: "t",
                  startedAt: 2,
                  completedAt: 5,
                  nextItemCursor: "repeat",
                  items: [
                    {
                      type: "commandExecution",
                      command: "cat private-text",
                      exitCode: 0,
                      output: { originalChars: 8 },
                    },
                  ],
                },
              ],
              page: {},
            }),
    },
    1,
    10,
  )
  assert.equal(r.chars, 8)
  assert.equal(r.partial, 1)
  assert.equal(r.read, 0)
})

test("usage recognizes optional helper commands without requiring them to be installed", async (t) => {
  const commands = [
    "node .agents/skills/scoped-read/scripts/read.mjs --lines 2 -- a.ts",
    "node .agents/skills/review-delta/scripts/delta.mjs --limit 8",
    "node .agents/skills/verify-digest/scripts/digest.mjs -- node --test",
  ]
  const calls = commands.flatMap((command, n) => [
    {
      type: "response_item",
      timestamp: start,
      payload: { type: "function_call", arguments: JSON.stringify({ cmd: command }) },
    },
    record("r" + n),
  ])
  const local = audit(t, { "sessions/one.jsonl": [meta("a"), ...calls] })
  const remote = await cloudAudit(
    {
      mcp__codex_app__list_threads: () =>
        reply({ threads: [{ id: "a", createdAt: 2, updatedAt: 8 }] }),
      mcp__codex_app__read_thread: () =>
        reply({
          turns: [
            {
              id: "t",
              startedAt: 2,
              completedAt: 5,
              items: commands.map((command) => ({
                type: "commandExecution",
                command,
                exitCode: 0,
                output: { originalChars: 8 },
              })),
            },
          ],
          page: {},
        }),
    },
    1,
    10,
  )
  for (const key of ["read", "git", "verify"]) {
    assert.equal(local.byOperation[key]?.requests, 1)
    assert.equal(remote.groups[key]?.commands, 1)
  }
})

test("a fork containing only inherited responses must not replay their legacy counters", (t) => {
  const response = {
    ...record("parent-response"),
    payload: {
      ...record("parent-response").payload,
      thread_id: "p",
    },
  }
  const counter = {
    type: "event_msg",
    timestamp: start,
    payload: {
      type: "token_count",
      info: { total_token_usage: usage, last_token_usage: usage },
    },
  }
  const child = { ...meta("c"), payload: { id: "c", forked_from_id: "p" } }
  const result = audit(t, {
    "sessions/p.jsonl": [meta("p"), response, counter],
    "sessions/c.jsonl": [child, response, counter],
  })
  assert.equal(result.totals.total, 12)
  assert.equal(result.stats.legacyFiles, 0)
  assert.equal(result.stats.inherited, 1)
  assert.deepEqual(
    result.threads.map((row) => row.id),
    ["p"],
  )
})
