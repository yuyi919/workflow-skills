---
name: verify-digest
description: "用户要求压缩验证输出或预计测试、构建、类型检查产生长日志时，直接包装命令保留退出码，已有日志只提取失败线索（log digest）。不决定跑哪些检查，普通短命令和已有简短结果无需包装。"
license: MIT
---

# 提取验证证据

先按项目和任务选定检查。脚本只包装已确定的命令或已有日志，不改变验收范围。不能执行脚本时直接跑原命令，单独记退出码、测试数、跳过项和首个可定位错误。

使用 Node 18.20.4 或更新版本。把 `<skill>` 换为本技能目录，沿用项目规定的验证命令和工作目录。只执行已授权的非交互命令，摘要不会自动脱敏，先确认日志可在当前环境展示。

```
node "<skill>/scripts/digest.mjs" -- node --test
node "<skill>/scripts/digest.mjs" -- pnpm run verify
```

用 Bun 1.5.0 直接启动脚本时，Bun 会移除脚本路径后的首个 `--`。包装命令时写两个 `--`，让脚本收到一个。仅下游命令使用 Bun 时，Node 启动方式仍只写一个。`--stdin` 直接使用，无需分隔符。

```sh
bun "<skill>/scripts/digest.mjs" -- -- bun test
node "<skill>/scripts/digest.mjs" -- bun test
bun "<skill>/scripts/digest.mjs" --stdin < test.log
```

Windows 的 pnpm.cmd 用 PowerShell 固定命令，避免拼接外部文本。

```powershell
node "<skill>/scripts/digest.mjs" -- pwsh -NoProfile -NonInteractive -Command 'pnpm run verify; exit $LASTEXITCODE'
Get-Content ./test.log | node "<skill>/scripts/digest.mjs" --stdin
```

直接执行会保留正常退出码，启动失败返回 127，收到信号时检查 stderr。不要与 `--stdin` 混用。stdin 只做摘要，exit=unknown 时不能判定成功。`omitted` 包括空行、去重和省略的行，`clipped` 只计过长行。即使两者为零，`signals` 和 `diff` 的分类也只是启发式。核对退出码、实际测试数和跳过项。证据缺失时针对失败用例补读或定向重跑，不自动重试副作用命令。不要绕过项目要求的最终验证。

Bash 中需要上游的退出码时，优先直接包装原命令。已有管道时在同一 shell 中紧接着保存 `codes=("${PIPESTATUS[@]}")`，分别检查每段退出码。摘要进程成功只表示读完输入。

长任务沿用同一进程句柄，无独立工作时先等 30–60 秒或按工具上限等，仍在运行则拉长间隔。不要每秒主动询问进度或重复启动命令。

[MIT 许可](LICENSE)
