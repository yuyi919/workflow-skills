---
name: effect-v3-to-v4
description: "将 Effect v3 项目升级到 v4（migration, breaking changes），核对 effect 和 @effect/* 的包合并与 API 替换。普通 v4 开发无需迁移。"
license: MIT
---

# Effect v3 迁移到 v4

## 确认基线与上游版本

记录各消费包的实际版本、目标版本和现有检查结果。先查找已核实来源和版本的 [Effect 源码](https://github.com/Effect-TS/effect)。`MIGRATION.md` 和生成的映射表位于上游仓库，业务项目和 npm 包不一定包含这些文件。

已有对应检出时，将 `EFFECT_REPO` 指向其根目录。否则可在临时目录浅克隆。以下为 POSIX shell 示例，先将版本换为目标版本，并确认标签存在。

```sh
version=4.2.1
scratch=$(mktemp -d) && EFFECT_REPO="$scratch/effect" &&
git clone --depth 1 --branch "effect@$version" https://github.com/Effect-TS/effect.git "$EFFECT_REPO"
```

先读该版本的迁移索引，再按需搜索映射表，避免整份加载。若标签或文件不可用，可在线查看对应提交或最接近的迁移指南，用目标包的实际声明和源码复核，注明缺口。

```sh
guide="$EFFECT_REPO/migration/v3-to-v4.md"
rg -n 'AnthropicTokenizer\.layer' "$guide"
rg -n '^@effect/platform/FileSystem ' "$guide"
rg -n -A 12 '^### `@effect/platform/FileSystem`' "$guide"
rg -n '^### `@effect/cluster/' "$guide"
```

PowerShell 下可用 `$EFFECT_REPO = Join-Path $env:TEMP ([guid]::NewGuid().ToString())` 作为临时克隆目标，设置 `$version` 后单独运行上面的 `git clone`。用 `$guide = Join-Path $EFFECT_REPO 'migration/v3-to-v4.md'` 定位指南，搜索示例为 `Select-String -LiteralPath $guide -Pattern 'AnthropicTokenizer\.layer' -CaseSensitive -Context 0,12`。

查不到导入时继续查 `Removed Modules`、`No Counterpart Imports` 和具体 API 条目。遇到 `none` 时阅读替代方案。涉及结构变化（例如 `Context.Tag` 到 `Context.Service`）时，从迁移索引进入专题指南，必要时对照原 v3 实现。

## 按依赖顺序迁移

1. 按映射表处理包合并。`@effect/platform`、`@effect/rpc`、`@effect/cluster` 等已合入 `effect`。核对所有调用方后移除已合并的直接依赖。平台、驱动和框架适配包如 `@effect/platform-node`、`@effect/sql-pg`、`@effect/vitest` 仍单独发布，按官方版本表与目标 `effect` 对齐。
2. 按模块和符号归类类型错误，逐组修改并复查。若还混有早期 v4 路径，核对导出后将 `effect/unstable/http` 等迁至 `effect/http`。模块路径变化不代表稳定性变化，关注 JSDoc 的 `@stability` 标记。
3. 不猜替换 API，不用 `any`、断言或模拟旧接口的兼容层隐藏类型错误。保留尚未解决的行为差异清单。
4. 对消费包执行类型检查、测试和构建。覆盖资源回收、类型化失败与跨端序列化。与迁移前结果对照，报告版本、关键替换、实测结果和未验证项。

Adapted from [Effect-TS/skills at 155c50c](https://github.com/Effect-TS/skills/blob/155c50c911f9c99c294ef8a4461981c5bbe6453e/skills/effect-v3-to-v4/SKILL.md) under the [MIT license](LICENSE).
