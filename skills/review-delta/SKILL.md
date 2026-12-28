---
name: review-delta
description: "按 Git 基线缩小增量复审范围、接续上次已审 SHA、比较暂存与工作区（incremental review）。只定位变化，不评定代码质量或决定合并。普通全文审查无需额外运行。"
license: MIT
---

# 定位需要复审的增量

先确定是已提交分支差异还是当前工作区。两者都要时分别运行。若没有可用脚本，分开查看 `git diff`、`git diff --cached`、`git status --short` 和共同祖先至目标提交的差异。

在仓库根目录使用 Node 18.20.4 或更新版本 和 Git。先明确审查目标、上次已审 SHA 和验收点。把 `<skill>` 换成本技能路径。

```
node "<skill>/scripts/delta.mjs" --base HEAD~1
node "<skill>/scripts/delta.mjs" --limit 8
```

--base 用本地引用的 merge-base 到 HEAD，仅含已提交改动。未指定则分列暂存、未暂存和未跟踪路径。首次提交前 HEAD 显示 unborn，只用工作区模式。索引有未解决冲突时工作区模式报错退出，先按 `git status` 和 `git ls-files -u` 核实冲突路径，不复用指纹。`--base` 仍可检查已提交范围。脚本不拉取、不修改工作区。若用户要求最新远端，按授权先同步并确认 SHA。跨轮次请将相对引用换为上次实际审过的完整 SHA。若上次审查点已分叉，说明基线，不声称覆盖被移除的提交。

复查时保留相同参数（包括 `--limit`），增加 `--seen` 和上次的 `fingerprint`，例如 `node "<skill>/scripts/delta.mjs" --limit 8 --seen "上次指纹"`。提交和工作区的指纹分开使用。只复用当前上下文仍可见且工作区稳定的结论。未跟踪文件、子模块内部和忽略项不受指纹保证。重命名按删加显示。列表按行数排序，不代表风险。用相同范围的 `git diff --name-only` 和 `git ls-files --others --exclude-standard` 补齐清单，按文件查看关键 hunk，不能仅凭摘要完成审查。

交接只写基线与当前 SHA、已验证项、剩余风险和下一条命令。多个审查者先划互斥范围，共享同一份基线，按文件、行号和根因去重。

[MIT 许可](LICENSE)
