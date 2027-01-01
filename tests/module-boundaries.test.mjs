import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const skill = fileURLToPath(new URL("../skills/module-boundaries/", import.meta.url))
const script = join(skill, "scripts/audit-boundaries.mjs")

function project(t) {
  const cwd = mkdtempSync(join(tmpdir(), "boundaries-"))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const put = (name, data) => {
    const path = join(cwd, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, typeof data === "string" ? data : JSON.stringify(data))
  }
  const config = options => put(".agents/module-boundaries/boundaries.config.json", { version: 1, ...options })
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" })
  const check = (status = 0) => {
    const r = run("--json", "--check")
    assert.equal(r.status, status, r.stderr || r.stdout)
    return JSON.parse(r.stdout)
  }
  return { cwd, put, config, run, check }
}

test("short decision guide routes adjacent work and includes independent review", () => {
  const guide = readFileSync(join(skill, "SKILL.md"), "utf8").replaceAll("\r\n", "\n")
  const count = guide.trimEnd().split("\n").length
  assert.ok(count >= 40 && count <= 55, String(count))
  assert.ok(Buffer.byteLength(guide) <= 4500, String(Buffer.byteLength(guide)))
  const desc = JSON.parse(guide.match(/^description: (".+")$/m)[1])
  for (const name of ["domain-modeling", "typescript-design", "repo-guardrails", "review-delta", "code-quality-review"])
    assert.ok(desc.includes(name), name)
  assert.match(guide, /中等|medium/)
})

test("reports value and mixed SCCs separately, even when they share nodes", t => {
  const { put, check, config, run } = project(t)
  put("src/a.ts", 'import { b, type B } from "./b.js"\nexport type { C } from "./c"')
  put("src/b.tsx", 'export * from "./a.js"')
  put("src/c.ts", 'import type {\n  A\n} from "./a"')
  const original = check(1)
  assert.deepEqual(original.cycles.value, [["src/a.ts", "src/b.tsx"]])
  assert.deepEqual(original.cycles.all, [["src/a.ts", "src/b.tsx", "src/c.ts"]])
  assert.equal(original.findings.filter(f => f.rule === "cycle-value").length, 2)
  assert.equal(original.findings.filter(f => f.rule === "cycle-type").length, 2)
  config({ baseline: "debt.json" })
  const entries = original.findings.map(({rule, path, target, kind}) => ({rule, path, target, kind, reason: "old graph"}))
  put("debt.json", { version: 1, entries })
  assert.equal(check().known.length, 4)
  put("src/b.tsx", 'export * from "./a.js"\nimport type { C } from "./c"')
  assert.equal(check(1).findings[0].path, "src/b.tsx")
  put("src/c.ts", 'import "./a"')
  put("src/a.ts", 'import "./b"\nimport "./c"')
  const upgraded = check(1)
  assert.equal(upgraded.cycles.value[0].length, 3)
  assert.ok(upgraded.stale.length >= 2)
  assert.equal(run().status, 0)
})

test("uses the closest owner and only checks configured public boundaries", t => {
  const { put, config, check } = project(t)
  config({
    layers: { src: "app", "src/feature": "core", "src/feature/host": "adapter" },
    allow: { app: ["core"], core: [], adapter: ["core"] },
    entries: { "src/feature": ["index.ts"] },
  })
  put("src/main.ts", 'import "./feature"\nimport type { T } from "./feature/detail"')
  put("src/feature/index.ts", 'export * from "./detail.js"')
  put("src/feature/detail.ts", 'export { x } from "./host/connect"')
  put("src/feature/host/connect.ts", 'import "../detail"')
  assert.deepEqual(check(1).findings.filter(f => !f.rule.startsWith("cycle")).map(f => f.rule).sort(), ["deep", "layer"])
  put("src/main.ts", 'import "./feature"')
  put("src/feature/detail.ts", 'export const x = 1')
  assert.deepEqual(check().findings, [])
})

test("counts tests separately, skips generated files and observes threshold boundaries", t => {
  const { put, config, check } = project(t)
  const lines = n => "let n\n".repeat(n)
  for (let i = 0; i < 10; i++) put("src/a" + i + ".ts", lines(1))
  for (let i = 0; i < 20; i++) put("src/b" + i + ".test.ts", lines(1))
  put("src/generated/g.ts", lines(1200))
  put("src/a0.ts", lines(500))
  assert.deepEqual(check().findings, [])
  put("src/test.spec.tsx", lines(501))
  put("src/extra.mts", lines(1001))
  put("src/a1.ts", "// --- Part ---\n".repeat(3))
  const over = check(1)
  assert.deepEqual(over.findings.map(f => f.rule).sort(), ["hard-lines", "lines", "production-files", "sections", "test-files"])
  config({ thresholds: { productionFiles: 11, testFiles: 21, sections: 4, softLines: 600 }, exclude: ["src/extra.mts"] })
  assert.deepEqual(check().findings, [])
})

test("tiny tools skip physical layering only, coverage gaps are visible", t => {
  const { put, config, check, run } = project(t)
  config({ thresholds: { productionFiles: 1 } })
  put("a.ts", 'import "./b"\nimport "./generated/code.js"\nimport("./late")')
  put("b.cts", 'export const a = 1')
  put("b.ts", 'import "./a"')
  const report = check(1)
  assert.ok(report.tiny)
  assert.equal(report.findings.length, 2)
  assert.ok(report.skipped.length >= 2)
  assert.match(run().stdout, /a\.ts/)
})

test("a reviewed size limit cannot grow or survive retirement quietly", t => {
  const { put, config, check, run } = project(t)
  config({ baseline: "limits.json" })
  put("large.ts", "x\n".repeat(501))
  assert.equal(run("--check").status, 2)
  put("limits.json", {version: 1, entries: [{rule: "lines", path: "large.ts", max: 501, reason: "fixture"}]})
  assert.equal(check().known.length, 1)
  put("large.ts", "x\n".repeat(502))
  assert.equal(check(1).findings[0].count, 502)
  put("large.ts", "x")
  assert.equal(check(1).stale.length, 1)
  config({ thresholds: { unknown: 1 } })
  assert.equal(run("--json").status, 2)
  assert.equal(run("--config", "absent.json").status, 2)
})

test("root fallback respects one-letter owners, and an explicit config cannot disappear", t => {
  const { put, config, check, run } = project(t)
  put("main.ts", 'import "./x/core"')
  put("x/core.ts", 'export const value = 1')
  config({ layers: { ".": "app", x: "core" }, allow: { app: [], core: [] } })
  const r = check(1)
  assert.equal(r.findings[0].rule, "layer")
  assert.equal(r.config.path, ".agents/module-boundaries/boundaries.config.json")
  assert.equal(run("--config=").status, 2)
  config({ entries: { "no-such-package": ["index.ts"] } })
  assert.equal(run("--check").status, 2)
})

test("relative module paths keep explicit extensions and resolve directory indexes", t => {
  const { put, check } = project(t)
  put("index.ts", 'import "./x/"')
  put("x/index.ts", 'import ".."')
  for (const ext of ["c", "m"]) {
    put("a." + ext + "ts", 'import "./b.' + ext + 'js"')
    put("b." + ext + "ts", 'import "./a.' + ext + 'js"')
  }
  put("b.ts", "export {}")
  const r = check(1)
  assert.equal(r.cycles.value.length, 3)
  assert.deepEqual(r.skipped, [])
})

test("historical imports belong to their original layers", t => {
  const { put, config, check } = project(t)
  put("main.ts", 'import "./model"')
  put("model.ts", "export {}")
  const options = { baseline: "debt.json", allow: { core: [], host: [] } }
  const entries = [{
    rule: "layer", path: "main.ts", target: "model.ts", kind: "value",
    from: "core", to: "host", reason: "legacy edge",
  }]
  put("debt.json", { version: 1, entries })
  config({ ...options, layers: { ".": "host", "main.ts": "core" } })
  assert.equal(check().known.length, 1)
  config({ ...options, layers: { ".": "core", "main.ts": "host" } })
  const r = check(1)
  assert.equal(r.stale.length, 1)
  assert.equal(r.findings[0].from, "host")
})

test("file and component order are stable across host locale settings", t => {
  const { cwd, put, check } = project(t)
  for (const path of ["src/z.ts", "src/ä.ts"]) put(path, 'import "./z"\nimport "./ä"')
  const r = check(1)
  assert.deepEqual(r.cycles.value, [["src/ä.ts", "src/z.ts"]])
  const otherLocale = spawnSync(process.execPath, [script, "--json"], {
    cwd, encoding: "utf8", env: { ...process.env, LANG: "sv_SE.UTF-8", LC_ALL: "sv_SE.UTF-8" },
  })
  assert.equal(otherLocale.status, 0, otherLocale.stderr)
  assert.deepEqual(JSON.parse(otherLocale.stdout), r)
})
