export async function cloudAudit(api, from, to, hostId = "durable", scope = "all") {
  if (!["all", "named", "untitled"].includes(scope)) throw Error("Invalid scope")
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to)
    throw Error("Use Unix seconds [from,to)")
  if (
    typeof api?.mcp__codex_app__list_threads !== "function" ||
    typeof api?.mcp__codex_app__read_thread !== "function"
  )
    throw Error("Cloud audit requires compatible list_threads and read_thread tools")
  const out = {
    listed: 0,
    read: 0,
    failed: 0,
    partial: 0,
    turns: 0,
    boundary: 0,
    commands: 0,
    unknownSize: 0,
    chars: 0,
    compactions: 0,
    groups: {},
    repeatReads: 0,
    repeatChars: 0,
    longPrompts: 0,
  }
  const threads = new Map()
  async function get(name, args) {
    const r = await api["mcp__codex_app__" + name](args)
    if (r.isError) throw Error("Unavailable")
    return r.structuredContent ?? JSON.parse(r.content[0].text)
  }
  for (const archived of [false, true]) {
    let cursor
    const seen = new Set()
    do {
      if (seen.has(cursor)) throw Error("Repeated list cursor")
      seen.add(cursor)
      const j = await get("list_threads", {
        mode: "history",
        hostId,
        source: "codex",
        limit: 50,
        archived,
        cursor,
      })
      for (const t of j.threads) {
        const named = Boolean(t.title && t.title !== t.id)
        if (scope !== "all" && named !== (scope === "named")) continue
        if (t.updatedAt >= from && t.createdAt < to) threads.set(t.id, t)
      }
      if (j.threads.length && j.threads.every((t) => t.updatedAt < from)) break
      cursor = j.nextCursor
    } while (cursor)
  }
  out.listed = threads.size
  function classify(command) {
    // A shell preamble often declares this function even for unrelated commands.
    const s = command.replace(/\bbacklog_cli\s*\(\)\s*\{[^}]*\}/g, "")
    if (
      /\b(?:backlog_cli|backlog(?:\.md(?:@[\d.]+)?)?)\s+(?:task|instructions|draft|search|board|doctor|milestone|decision|doc|config|init)\b/i.test(
        s,
      )
    )
      return "backlog"
    if (/\bscoped-read[\\/]+scripts[\\/]+read\.mjs\b/i.test(s)) return "read"
    if (/\bverify-digest[\\/]+scripts[\\/]+digest\.mjs\b/i.test(s)) return "verify"
    if (/\breview-delta[\\/]+scripts[\\/]+delta\.mjs\b|\bgit\s+(diff|log|status|show)\b/i.test(s))
      return "git"
    if (
      /\b(test|vitest|lint|build|typecheck|verify)\b/.test(s) &&
      /\b(pnpm|npm|vp|bun|cargo|vitest)\b/.test(s)
    )
      return "verify"
    if (/\b(cat|sed|rg|head|tail|grep|awk|Get-Content|readFile)\b/i.test(s)) return "read"
    return "other"
  }
  function item(i, reads) {
    if (i.type === "contextCompaction") out.compactions++
    if (i.type === "userMessage" && i.content?.some((c) => c.text?.length > 1000)) out.longPrompts++
    if (i.type !== "commandExecution") return
    const n = i.output?.originalChars
    out.commands++
    if (!Number.isSafeInteger(n) || n < 0) {
      out.unknownSize++
      return
    }
    out.chars += n
    const k = classify(i.command || "")
    const b = (out.groups[k] ??= { commands: 0, chars: 0 })
    b.commands++
    b.chars += n
    if (k === "read" && i.exitCode === 0 && !i.commandTruncated && n > 0) {
      if (reads.has(i.command)) {
        out.repeatReads++
        out.repeatChars += n
      }
      reads.add(i.command)
    }
  }
  async function one(threadId) {
    const reads = new Set()
    const seen = new Set(),
      cursors = new Set()
    let cursor,
      opened = false
    const page = (o) =>
      get("read_thread", {
        hostId,
        threadId,
        turnLimit: 10,
        itemLimit: 100,
        includeOutputs: true,
        maxOutputCharsPerItem: 360,
        ...o,
      })
    try {
      do {
        if (cursors.has(cursor)) throw Error()
        cursors.add(cursor)
        const j = await page({ cursor })
        opened = true
        for (const t of j.turns) {
          if (seen.has(t.id)) continue
          seen.add(t.id)
          if (t.startedAt >= to || (t.completedAt && t.completedAt < from)) continue
          if (!t.startedAt || t.startedAt < from || !t.completedAt || t.completedAt > to) {
            out.boundary++
            continue
          }
          out.turns++
          let p = t
          for (;;) {
            p.items.forEach((i) => item(i, reads))
            if (!p.nextItemCursor) break
            if (cursors.has(p.nextItemCursor)) throw Error()
            cursors.add(p.nextItemCursor)
            p = await page({ itemCursor: p.nextItemCursor })
            if (p.turnId !== t.id) throw Error()
          }
        }
        cursor = j.page.nextCursor
      } while (cursor)
      out.read++
    } catch {
      if (opened) out.partial++
      else out.failed++
    }
  }
  const queue = [...threads.keys()]
  async function worker() {
    while (queue.length) await one(queue.pop())
  }
  await Promise.all([worker(), worker()])
  return out
}
