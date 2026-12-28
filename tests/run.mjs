import { spawnSync } from "node:child_process"
import { readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"

const cwd = fileURLToPath(new URL("../", import.meta.url))
const files = readdirSync(new URL("./", import.meta.url))
  .filter(name => name.endsWith(".test.mjs"))
  .sort()
  .map(name => "./tests/" + name)
if (!files.length) throw new Error("No test files found")

const command = process.versions.bun ? "test" : "--test"
const result = spawnSync(process.execPath, [command, ...files], { cwd, stdio: "inherit" })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
