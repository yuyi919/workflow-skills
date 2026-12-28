import fs from "node:fs"
import path from "node:path"
import os from "node:os"
import zlib from "node:zlib"
import { createInterface } from "node:readline"
import { pipeline } from "node:stream"

const [
  days = "30",
  until = new Date().toISOString(),
  home = process.env.CODEX_HOME || path.join(os.homedir(), ".codex"),
] = process.argv.slice(2)
const end = Date.parse(until),
  start = end - Number(days) * 86400000
if (
  process.argv.length > 5 ||
  !(end > start && Number.isFinite(start) && Number.isFinite(+new Date(start)))
)
  throw Error("Usage: node audit.mjs [days] [until-ISO] [codex-home]")
const seen = new Set(),
  roots = new Map(),
  stats = {
    files: 0,
    unreadable: 0,
    badLines: 0,
    duplicates: 0,
    inherited: 0,
    legacyFiles: 0,
    missing: 0,
    invalid: 0,
    unmeasured: 0,
  }
const empty = () => ({ requests: 0, total: 0, cached: 0, fresh: 0, output: 0, reasoning: 0 })
const totals = empty(),
  byOperation = {},
  afterOperation = {},
  byThread = Object.create(null),
  byTurn = {}
function add(bucket, u) {
  bucket.requests++
  bucket.total += u.total_tokens
  bucket.cached += u.cached_input_tokens
  bucket.fresh += u.input_tokens - u.cached_input_tokens
  bucket.output += u.output_tokens
  bucket.reasoning += u.reasoning_output_tokens || 0
}
function group(map, k, u) {
  add((map[k] ??= empty()), u)
}
function classify(p) {
  const s = String(p.input || p.arguments || "")
  if (p.name === "spawn_agent") return "delegate"
  if (/^(wait|wait_agent)$/.test(p.name)) return "wait"
  if (/\bscoped-read[\\/]+scripts[\\/]+read\.mjs\b/i.test(s)) return "read"
  if (/\breview-delta[\\/]+scripts[\\/]+delta\.mjs\b/i.test(s)) return "git"
  if (/\bverify-digest[\\/]+scripts[\\/]+digest\.mjs\b/i.test(s)) return "verify"
  if (/apply_patch|Set-Content|writeFile|Add-Content/i.test(s)) return "edit"
  if (/backlog\.md|backlog (task|instructions)/i.test(s)) return "backlog"
  if (
    /\b(test|verify|typecheck|lint|build|vitest|check)\b/i.test(s) &&
    /pnpm|npm|bun |vp |cargo|vitest/.test(s)
  )
    return "verify"
  if (/git (status|diff|show|log|branch)/i.test(s)) return "git"
  if (/Get-Content|\brg\b|Select-String|readFile|\bcat |sed -n|Get-ChildItem/i.test(s))
    return "read"
  return "otherTool"
}
async function scan(file) {
  if (file.endsWith(".zst") && !zlib.createZstdDecompress) throw new Error("Zstandard unavailable")
  let stream = fs.createReadStream(file)
  if (file.endsWith(".zst")) stream = pipeline(stream, zlib.createZstdDecompress(), () => {})
  let prevOp = "start",
    id,
    parent,
    turn,
    op = "start",
    prior = null,
    actual = [],
    fallback = [],
    active = false,
    missing = 0,
    modern = false
  for await (const line of createInterface({ input: stream, crlfDelay: Infinity })) {
    let e
    try {
      e = JSON.parse(line)
    } catch {
      stats.badLines++
      continue
    }
    if (!e || typeof e !== "object" || typeof e.type !== "string") {
      stats.badLines++
      continue
    }
    const p = e.payload || {},
      t = Date.parse(e.timestamp),
      inside = t >= start && t < end
    if (e.type === "session_meta" && !id) {
      id = typeof p.id === "string" ? p.id : undefined
      parent = typeof p.forked_from_id === "string" ? p.forked_from_id : undefined
      roots.set(id, parent)
    }
    if (inside) active = true
    if (e.type === "event_msg" && p.type === "task_started") {
      turn = p.turn_id
      op = "start"
      prevOp = "start"
    }
    if (e.type === "response_item" && ["function_call", "custom_tool_call"].includes(p.type))
      op = classify(p)
    if (e.type === "token_usage_record") {
      // A fork can replay both a parent response and its legacy counter.
      // Choose the record format before filtering out inherited responses.
      if (inside) modern = true
      if (p.thread_id && p.thread_id !== id) {
        if (inside) stats.inherited++
        continue
      }
      if (inside) {
        actual.push({
          u: p.usage,
          key: p.response_id || [id, e.timestamp, p.thread_token_usage?.total_tokens].join("_"),
          turn: p.turn_id || turn,
          op,
          prevOp,
        })
      }
      prevOp = op
      op = "reply"
    }
    if (e.type === "compacted" && actual.length && inside) actual.at(-1).op = "compact"
    if (!modern && p.type === "token_count" && p.info?.total_token_usage) {
      const v = p.info.total_token_usage
      if (inside && v.total_tokens !== prior?.total_tokens) {
        const u =
          prior && v.total_tokens > prior.total_tokens
            ? Object.fromEntries(Object.keys(v).map((k) => [k, v[k] - (prior[k] ?? 0)]))
            : p.info.last_token_usage
        if (u)
          fallback.push({
            u,
            key: id + "_" + e.timestamp + "_" + v.total_tokens,
            turn,
            op: "legacy",
          })
        else missing++
      }
      prior = v
    }
  }
  if (!active) return
  stats.files++
  if (!modern) stats.missing += missing
  if (!modern && fallback.length) stats.legacyFiles++
  if (!modern && !fallback.length) stats.unmeasured++
  for (const { key, u, turn, op, prevOp } of modern ? actual : fallback) {
    if (
      !id ||
      !u ||
      ![u.total_tokens, u.input_tokens, u.cached_input_tokens, u.output_tokens].every(
        (v) => Number.isSafeInteger(v) && v >= 0,
      ) ||
      (u.reasoning_output_tokens !== undefined &&
        (!Number.isSafeInteger(u.reasoning_output_tokens) ||
          u.reasoning_output_tokens < 0 ||
          u.reasoning_output_tokens > u.output_tokens)) ||
      u.input_tokens < u.cached_input_tokens ||
      u.total_tokens !== u.input_tokens + u.output_tokens
    ) {
      stats.invalid++
      continue
    }
    if (seen.has(key)) {
      stats.duplicates++
      continue
    }
    seen.add(key)
    add(totals, u)
    group(afterOperation, prevOp || "legacy", u)
    group(byOperation, op, u)
    group(byThread, id, u)
    group(byTurn, id + "/" + (turn || "unknown"), u)
  }
}
for (const dir of ["sessions", "archived_sessions"]) {
  const root = path.join(home, dir)
  let entries
  try {
    if (!fs.lstatSync(root).isDirectory()) {
      stats.unreadable++
      continue
    }
    entries = fs.readdirSync(root, { recursive: true, withFileTypes: true })
  } catch (error) {
    if (error.code !== "ENOENT") stats.unreadable++
    continue
  }
  for (const entry of entries) {
    if (!entry.isFile() || !/\.jsonl(\.zst)?$/.test(entry.name)) continue
    const f = path.join(entry.parentPath ?? entry.path, entry.name)
    try {
      if (fs.statSync(f).mtimeMs >= start) await scan(f)
    } catch {
      stats.unreadable++
    }
  }
}
const sorted = (o) => Object.entries(o).sort((a, b) => b[1].total - a[1].total)
const threads = sorted(byThread).map(([key, v]) => ({
  id: key.slice(0, 13),
  parent: roots.get(key)?.slice(0, 13),
  ...v,
}))
console.log(
  JSON.stringify(
    {
      from: new Date(start),
      until: new Date(end),
      stats,
      totals,
      byOperation,
      afterOperation,
      threads,
      topTurns: sorted(byTurn)
        .slice(0, 10)
        .map(([key, v]) => ({
          id: key
            .split("/")
            .map((s) => s.slice(0, 13))
            .join("/"),
          ...v,
        })),
    },
    null,
    2,
  ),
)
if (stats.unreadable || stats.badLines || stats.invalid || stats.missing || !totals.requests)
  process.exitCode = 2
