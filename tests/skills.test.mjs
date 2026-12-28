import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { dirname, join, resolve, sep } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const read = (file) => readFileSync(file, "utf8").replaceAll("\r\n", "\n")
const names = readdirSync(join(root, "skills")).sort()

test("README catalog lists each installable skill exactly once", () => {
  const catalog = [
    ...read(join(root, "README.md")).matchAll(/\[([\w-]+)\]\(skills\/\1\/SKILL\.md\)/g),
  ]
  assert.deepEqual(catalog.map((m) => m[1]).sort(), names)
})

for (const name of names) {
  test(`${name} ships its metadata, license and local references`, () => {
    const dir = join(root, "skills", name)
    const entries = readdirSync(dir, { recursive: true, withFileTypes: true })
    const files = entries.filter((f) => f.isFile()).map((f) => join(f.parentPath ?? f.path, f.name))
    assert.ok(!entries.some((entry) => entry.isSymbolicLink()), "copy must work without symlinks")
    assert.match(name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    const body = read(join(dir, "SKILL.md"))
    // This repository uses single-line double-quoted descriptions.
    const header = body.match(/^---\n([\s\S]+?)\n---\n/)?.[1]
    assert.ok(header, "missing frontmatter")
    assert.ok(header.split("\n").includes("name: " + name))
    assert.match(header, /^license: MIT$/m)
    const description = JSON.parse(header.match(/^description: (".+")$/m)?.[1] ?? "null")
    assert.ok(description?.trim() && description.length <= 1024)
    assert.match(read(join(dir, "LICENSE")), /Permission is hereby granted/i)
    for (const file of files.filter((f) => f.endsWith(".md"))) {
      const prose = read(file).replace(/^```[^\n]*\n[\s\S]*?^```/gm, "")
      for (const [, link] of prose.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(?:https?:|#)/.test(link)) continue
        const target = resolve(dirname(file), decodeURIComponent(link.split("#")[0]))
        assert.ok(target.startsWith(dir + sep) && files.includes(target), `${file} -> ${link}`)
      }
    }
    for (const file of files.filter((f) => f.endsWith(".mjs"))) {
      assert.ok(
        body.includes(
          file
            .slice(dir.length + 1)
            .split(sep)
            .join("/"),
        ),
        file,
      )
    }
  })
}
