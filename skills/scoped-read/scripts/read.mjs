import fs from "node:fs"
import { createHash } from "node:crypto"
import { parseArgs } from "node:util"
const { values: v, positionals: files } = parseArgs({
  allowPositionals: true,
  options: {
    find: { type: "string", multiple: true },
    lines: { type: "string", multiple: true },
    context: { type: "string", default: "3" },
    budget: { type: "string", default: "4000" },
    seen: { type: "string" },
  },
})
const limit = Number(v.budget),
  ctx = Number(v.context)
if (
  !files.length ||
  (!v.find && !v.lines) ||
  v.find?.some((s) => !s) ||
  !Number.isSafeInteger(ctx) ||
  ctx < 0 ||
  !Number.isSafeInteger(limit) ||
  limit < 256 ||
  limit > 100000
)
  throw Error(
    "node read.mjs [--find literal] [--lines 10-20] [--context 3] [--budget 4000] [--seen fingerprint] -- file ...",
  )
const spans = (v.lines || []).map((s) => {
  if (!/^[1-9]\d*(-[1-9]\d*)?$/.test(s)) throw Error("Invalid range")
  const [a, b = a] = s.split("-").map(Number)
  if (b < a || !Number.isSafeInteger(b)) throw Error("Invalid range")
  return [a, b]
})
const hash = createHash("sha256").update(JSON.stringify([files, v.find, v.lines, ctx, limit]))
let out = "",
  matched = 0,
  selected = 0,
  printed = 0,
  truncated = false,
  clipped = false
function emit(line) {
  if (truncated) return false
  if (out.length + line.length + 1 > limit - 130) {
    truncated = true
    return false
  }
  out += line + "\n"
  return true
}
for (const file of new Set(files)) {
  const data = fs.readFileSync(file, "utf8")
  if (data.includes("\0")) throw Error("Binary file")
  hash.update(String(data.length) + ":").update(data)
  const lines = data.split(/\r?\n/)
  if (lines.at(-1) === "") lines.pop()
  const ranges = [...spans]
  if (v.find)
    lines.forEach((line, i) => {
      if (v.find.some((term) => line.includes(term))) {
        matched++
        ranges.push([i + 1 - ctx, i + 1 + ctx])
      }
    })
  let end = 0,
    header = false
  for (const [a, b] of ranges.sort((x, y) => x[0] - y[0])) {
    const left = Math.max(1, a, end + 1),
      right = Math.min(b, lines.length)
    if (left > right) continue
    selected += right - left + 1
    // Reserve a heading or separator and its first line as one unit.
    const prefix = !header ? "--- " + file + "\n" : left > end + 1 ? "…\n" : ""
    header = true
    for (let i = left; i <= right && !truncated; i++) {
      const label = i + " | "
      const text = lines[i - 1]
      const width = Math.min(1000, limit - 190) - label.length
      let line = label + text
      if (text.length > width) {
        // If a literal matched late in the line, keep that match rather than a blind prefix.
        let offset = 0
        for (const term of v.find || []) {
          const hit = text.indexOf(term)
          if (hit < 0) continue
          const before = Math.max(0, Math.floor((width - term.length) / 2))
          offset = Math.min(text.length - width, Math.max(0, hit - before))
          break
        }
        line =
          label + (offset ? "… " : "") + text.slice(offset, offset + width) + " …[line clipped]"
        clipped = true
      }
      if (emit((i === left ? prefix : "") + line)) printed++
    }
    end = right
  }
}
const fingerprint = hash.digest("hex").slice(0, 16)
const status = truncated || clipped ? "partial" : selected ? "complete" : "empty"
if (v.seen === fingerprint && status === "complete") console.log("unchanged " + fingerprint)
else
  console.log(
    out +
      "[" +
      status +
      " hits=" +
      matched +
      " lines=" +
      printed +
      "/" +
      selected +
      " fingerprint=" +
      fingerprint +
      "]",
  )
if (!selected) process.exitCode = 1
