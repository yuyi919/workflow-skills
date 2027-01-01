import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const script = join(root, "skills", "module-boundaries", "scripts", "audit-boundaries.mjs")

function makeRepo(files) {
  const dir = mkdtempSync(join(tmpdir(), "module-boundaries-"))
  for (const [rel, content] of Object.entries(files)) {
    const full = join(dir, rel)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, content, "utf8")
  }
  return dir
}

function runAudit(cwd, args = []) {
  return spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" })
}

test("module-boundaries distinguishes value cycles from type cycles and enforces layer/entry rules", () => {
  const dir = makeRepo({
    "boundaries.config.json": JSON.stringify({
      version: 1,
      roots: ["src"],
      layers: {
        src: "app",
        "src/core": "core",
        "src/feature": "feature",
      },
      allow: {
        app: ["core", "feature"],
        feature: ["core"],
        core: [],
      },
      entries: {
        "src/feature": ["index.ts"],
      },
    }),
    "src/core/a.ts": 'import { b } from "./b.js"\nexport const a = b + 1\n',
    "src/core/b.ts": 'import { a } from "./a.js"\nexport const b = a + 1\n',
    "src/core/bad.ts": 'import { secret } from "../feature/internal.js"\nexport const bad = secret\n',
    "src/feature/index.ts": 'export { secret } from "./internal.js"\n',
    "src/feature/internal.ts": "export const secret = 42\n",
    "src/app.ts": 'import { secret } from "./feature/internal.js"\nexport const app = secret\n',
  })
  try {
    const res = runAudit(dir, ["--config", "boundaries.config.json", "--json", "--check"])
    assert.equal(res.status, 1)
    const report = JSON.parse(res.stdout)
    assert.equal(report.cycles.value.length, 1)
    assert.ok(report.findings.some((f) => f.rule === "cycle-value"))
    assert.ok(report.findings.some((f) => f.rule === "layer" && f.from === "core" && f.to === "feature"))
    assert.ok(report.findings.some((f) => f.rule === "deep" && f.path === "src/app.ts"))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("module-boundaries respects baseline known entries and flags stale ones under --check", () => {
  const dir = makeRepo({
    "boundaries.config.json": JSON.stringify({
      version: 1,
      roots: ["src"],
      layers: { src: "app", "src/core": "core" },
      allow: { app: ["core"], core: [] },
      baseline: "baseline.json",
    }),
    "baseline.json": JSON.stringify({
      version: 1,
      entries: [
        {
          rule: "layer",
          from: "core",
          to: "app",
          kind: "type",
          path: "src/core/a.ts",
          target: "src/app.ts",
          reason: "temporary type borrow",
        },
        {
          rule: "lines",
          path: "src/app.ts",
          max: 520,
          reason: "already shrunk below threshold",
        },
      ],
    }),
    "src/core/a.ts": 'import type { App } from "../app.js"\nexport type Core = App\n',
    "src/app.ts": "export type App = { ok: true }\n",
  })
  try {
    const res = runAudit(dir, ["--config", "boundaries.config.json", "--json", "--check"])
    assert.equal(res.status, 1)
    const report = JSON.parse(res.stdout)
    assert.equal(report.findings.length, 0)
    assert.equal(report.known.length, 1)
    assert.equal(report.stale.length, 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
