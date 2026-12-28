---
name: scoped-read
description: "在大文件、多文件中按字面量或行号限量读取片段、合并重复区间或续读（scoped read）。仅用于明确的定位或输出预算需求，普通读文件、系统机制解释、强制通读无需触发。"
license: MIT
---

# 按范围读取文本

只读取明确允许的文本路径。输出预算限制回传字符，脚本仍会把每个文件完整读入内存。大文件、路径不明确或环境缺少 Node 时用项目搜索和编辑器行号定向查看，不整库加载。

在目标仓库运行 Node 18.20.4 或更新版本。把下例的 `<skill>` 换成本技能目录。先用 `rg -l` 或 `git diff --name-only` 缩到少量文本文件，避开凭据、依赖目录和生成物。仓库强制通读的文档按原要求读。

```
node "<skill>/scripts/read.mjs" --find "resolveTarget" --context 4 --budget 4000 -- src/a.ts src/b.ts
node "<skill>/scripts/read.mjs" --lines 35-76 --lines 70-95 -- src/a.ts
```

`--find` 区分大小写、按字面匹配，可重复。行号从 1 起且含两端。重叠只返回一次。`complete` 和 `partial` 均退出 0。后者有省略，按行或分文件补齐相关分支，超长单行优先展示第一个匹配词附近的内容，无法覆盖的其他命中另行核实。`empty` 退出 1。引用以文件和行号为准。

仅当上次 complete 片段仍在当前上下文，在原命令的 `--` 前加 `--seen` 和上次的 `fingerprint`，保留文件顺序与预算。相同内容只回 unchanged。没有跨会话缓存。多人审查时共享定位清单，分别指定文件和验收点，最后只汇总新增证据。

[MIT 许可](LICENSE)
