import { spawn } from "node:child_process"
import { createInterface } from "node:readline"
import { stripVTControlCharacters } from "node:util"
const args = process.argv.slice(2)
const stdin = args[0] === "--stdin"
if (stdin ? args.length !== 1 : args.shift() !== "--" || !args.length)
  throw Error(process.versions.bun
    ? "bun digest.mjs -- -- program arg ... | bun digest.mjs --stdin"
    : "node digest.mjs -- program arg ... | node digest.mjs --stdin")
const child = stdin
  ? null
  : spawn(args.shift(), args, {
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    })
let count = 0,
  chars = 0,
  clipped = 0,
  dup = 0,
  context = 0,
  previous = "",
  errors = [],
  changes = [],
  inDiff = false,
  totals = [],
  tail = []
const seen = new Set()
function line(raw) {
  count++
  chars += raw.length + 1
  let s = stripVTControlCharacters(raw).trim()
  if (!s) return
  if (s.length > 280) {
    s = s.slice(0, 200) + " … " + s.slice(-70)
    clipped++
  }
  // Vitest prints unchanged context between the assertion header and changed fields.
  if (/^[-+]\s+(Expected|Received)\b/.test(s)) inDiff = true
  else if (inDiff && /^[-+]\s/.test(s) && changes.length < 8) changes.push(s)
  else if (/^(❯|FAIL|Tests? |Test Files )/.test(s)) inDiff = false
  // Strip common clean summaries before looking for failure words on the same line.
  const signalText = s
    .replace(/\b(?:no|0) (?:warnings?,? )?(?:lint )?errors?(?:,? or type errors?)?\b/gi, "")
    .replace(/\b(?:error|failure) paths? OK\b/gi, "")
  const err =
    /\b(error\w*|fail(?:ed|ure|ures|ing)?|fatal|panic|exception|expected|assert\w*|ERR_[A-Z_]+|TS\d{4})\b|失败|错误|✗|×|❯|✖/i.test(
      signalText,
    )
  const summary =
    /\b(passed|skipped|tests?|suites?|duration|warnings?|done in|success(?:ful)?|built in|time:)\b|通过|耗时|警告/i.test(
      s,
    )
  if (err) {
    if (errors.length < 16 && previous && !seen.has(previous)) {
      errors.push(previous)
      seen.add(previous)
    }
    context = 3
  }
  if (err || context > 0) {
    if (seen.has(s)) dup++
    else if (errors.length < 16) {
      errors.push(s)
      seen.add(s)
    }
    context--
  }
  if (summary) {
    totals.push(s)
    if (totals.length > 6) totals.shift()
  }
  tail.push(s)
  if (tail.length > 5) tail.shift()
  previous = s
}
const streams = stdin ? [process.stdin] : [child.stdout, child.stderr]
const readers = streams.map(input => createInterface({ input, crlfDelay: Infinity }).on("line", line))
function finish(code) {
  const result = [],
    used = new Set()
  let left = 3100
  for (const [label, lines, cap] of [
    ["signals", errors, 1300],
    ["diff", changes, 600],
    ["summary", totals, 700],
    ["tail", tail.slice().reverse(), 500],
  ]) {
    let n = 0,
      part = []
    for (const s of lines) {
      if (used.has(s) || n + s.length + 1 > cap || s.length > left) continue
      used.add(s)
      n += s.length + 1
      left -= s.length + 1
      part.push(s)
    }
    if (part.length) result.push("[" + label + "]", ...(label === "tail" ? part.reverse() : part))
  }
  console.log(
    "[excerpt exit=" +
      (code ?? "unknown") +
      " lines=" +
      count +
      " chars≈" +
      chars +
      " omitted=" +
      (count - used.size) +
      " clipped=" +
      clipped +
      " repeatedSignals=" +
      dup +
      "]",
  )
  if (result.length) console.log(result.join("\n"))
  process.exitCode = code ?? 0
}
if (stdin) readers[0].once("close", () => finish(null))
else {
  let failed = false
  child.on("error", (e) => {
    failed = true
    console.error("spawn failed: " + e.code)
  })
  child.on("close", (code, signal) => {
    if (signal) console.error("signal " + signal)
    finish(failed ? 127 : (code ?? 1))
  })
}
