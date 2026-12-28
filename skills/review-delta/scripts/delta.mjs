import { spawnSync, spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { parseArgs } from "node:util"
const {
  values: { base, seen, limit = "12" },
} = parseArgs({
  options: { base: { type: "string" }, seen: { type: "string" }, limit: { type: "string" } },
})
if (!/^\d+$/.test(limit) || +limit < 1 || +limit > 50 || base === "")
  throw Error("Use --limit 1..50 and a valid local --base ref")
const common = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "color.ui=false"]
const git = (...args) => {
  const r = spawnSync("git", [...common, ...args], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true,
  })
  if (r.status !== 0) throw Error(r.stderr || r.error?.message || "git failed")
  return r.stdout
}
const resolve = (ref) => git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}").trim()
if (git("rev-parse", "--show-prefix").trim()) throw Error("Run from the repository root")
// Combined diffs can omit changes that select one side of a conflict.
if (!base && git("ls-files", "--unmerged", "-z"))
  throw Error(
    "Unmerged index: inspect git status and git ls-files -u before reviewing the worktree",
  )
const head = git("rev-parse", "--revs-only", "HEAD").trim()
if (!head && base) throw Error("--base requires a committed HEAD")
const target = base ? resolve(base) : null
const start = target ? git("merge-base", target, head).trim() : null
/** @type {Array<[string, string[]]>} */
const sets = start
  ? [["branch", [start, head]]]
  : [
      ["staged", head ? ["--cached", head] : ["--cached"]],
      ["unstaged", []],
    ]
const digest = createHash("sha256").update(JSON.stringify([head, target, sets, limit]))
const details = []
for (const [mode, refs] of sets) {
  const flags = ["--no-ext-diff", "--no-textconv", "--no-renames", "--ignore-submodules=none"]
  const data = git("diff", ...flags, "--numstat", "-z", ...refs, "--")
  const rows = data
    .split("\0")
    .filter(Boolean)
    .map((r) => {
      const [a, d, ...p] = r.split("\t")
      return { a, d, path: p.join("\t"), size: (+a || 0) + (+d || 0) }
    })
  digest.update(mode).update(data)
  if (!start && rows.length) {
    const child = spawn("git", [...common, "diff", ...flags, "--binary", ...refs, "--"], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "inherit"],
    })
    child.stdout.on("data", (b) => digest.update(b))
    await new Promise((ok, fail) => {
      child.on("error", fail)
      child.on("close", (c) => (c === 0 ? ok() : fail(Error("diff failed"))))
    })
  }
  details.push(
    mode +
      " files=" +
      rows.length +
      " +" +
      rows.reduce((n, r) => n + (+r.a || 0), 0) +
      " -" +
      rows.reduce((n, r) => n + (+r.d || 0), 0) +
      " binary=" +
      rows.filter((r) => r.a === "-").length,
  )
  for (const r of rows.sort((a, b) => b.size - a.size).slice(0, +limit))
    details.push("+" + r.a + " -" + r.d + " " + JSON.stringify(r.path).slice(0, 155))
  if (rows.length > +limit) details.push("… " + (rows.length - limit) + " more")
}
const key = digest.digest("hex").slice(0, 16)
const extra = start
  ? []
  : git("ls-files", "--others", "--exclude-standard", "-z", "--").split("\0").filter(Boolean)
console.log(
  "HEAD=" +
    (head ? head.slice(0, 12) : "unborn") +
    (start
      ? " base=" +
        target.slice(0, 12) +
        " merge-base=" +
        start.slice(0, 12) +
        (start === target ? "" : " (base is not an ancestor)") +
        " committed only"
      : " worktree") +
    " fingerprint=" +
    key,
)
if (seen === key) console.log("tracked diff unchanged")
else console.log(details.join("\n"))
if (!start) {
  console.log("untracked=" + extra.length + " (names only, excluded from fingerprint)")
  for (const f of extra.slice(0, +limit)) console.log("? " + JSON.stringify(f).slice(0, 155))
}
