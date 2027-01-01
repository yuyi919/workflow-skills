# Workflow Skills

这里维护跨项目工作流。维护者用 `npx skills` 将需要的技能与 `skills-lock.json` 一起提交到使用方仓库。其他人检出后直接使用，无需额外克隆上游或在每次拉取时重装。

## 选择技能

| 场景 | 技能 | 适用范围 |
| --- | --- | --- |
| 还在探索方向 | [brainstorming](skills/brainstorming/SKILL.md) | 从场景出发比较方案，明确取舍和验收条件 |
| 已有方案需要检验 | [grilling](skills/grilling/SKILL.md) | 按决策依赖分轮追问，支持 grill-me 和 grill-with-docs 的使用场景 |
| 团队对同一个词有不同理解 | [domain-modeling](skills/domain-modeling/SKILL.md) | 用反例划分上下文，整理术语、业务规则和决策 |
| 设计模块与治理平铺 | [module-boundaries](skills/module-boundaries/SKILL.md) | 按能力确定目录归属、纯函数分工和依赖方向，结合 TS 粗筛与独立复核，支持仓库级调优 |
| 维护项目技能 | [project-skills-update](skills/project-skills-update/SKILL.md) | 用 npx skills 安装、迁移和更新外部技能，核对项目锁与本地差异 |
| 跟踪实施 | [backlog-workflow](skills/backlog-workflow/SKILL.md) | 在已采用 Backlog.md 的项目中查询或维护任务记录，包括分诊、分派、交接和验收核销 |
| 构建与验证 | [vite-plus-workflow](skills/vite-plus-workflow/SKILL.md) | Vite+、工作区任务、缓存、测试和 CI |
| 使用 Effect | [effect-ts](skills/effect-ts/SKILL.md) | 在项目中接入和使用 Effect v4 |
| 升级 Effect | [effect-v3-to-v4](skills/effect-v3-to-v4/SKILL.md) | 将已有 v3 项目迁移至 v4 |
| 构建类型安全 API | [orpc](skills/orpc/SKILL.md) | oRPC v2、服务端过程、客户端与 Effect v4 集成 |
| 契约先行 | [orpc-contract](skills/orpc-contract/SKILL.md) | 独立定义契约并让实现和客户端共享类型 |
| 提供 REST API | [orpc-openapi](skills/orpc-openapi/SKILL.md) | HTTP 路由、OpenAPI 文档和验证 |
| 理解代码与追溯决策 | [codebase-exploration](skills/codebase-exploration/SKILL.md) | 只读梳理子系统机制（How/Where）与历史设计理由（Why） |
| 设计复杂 TS 类型 | [typescript-design](skills/typescript-design/SKILL.md) | 判别联合、构造性建模、按场景选择 Effect Schema 或 Zod、消除类型逃逸 |
| 评估改动影响面 | [change-impact](skills/change-impact/SKILL.md) | 找出静态搜索看不到的回归风险，并按授权范围验证关键安全前提 |
| 复现并修复缺陷 | [regression-testing](skills/regression-testing/SKILL.md) | 构造最小失败反例、定位根因与行为回归验证 |
| 验证独立使用体验 | [user-validation](skills/user-validation/SKILL.md) | 首次使用、入口发现、错误恢复与独立复验，按验收目标选用 |
| 审查代码质量 | [code-quality-review](skills/code-quality-review/SKILL.md) | 单次改动或 PR diff 的只读审查与授权整改 |
| 治理重复失误与规则文档 | [repo-guardrails](skills/repo-guardrails/SKILL.md) | 将反复出现的工程失误升级为架构/类型/Lint/测试门禁，精简冗余指令文档 |
| 核查性能测试数据 | [benchmark-checklist](skills/benchmark-checklist/SKILL.md) | 核查性能实验与加速比，区分观测、归因和决策 |

前三项分别改编自 [Superpowers](https://github.com/obra/superpowers) 和 [Matt Pocock 的技能库](https://github.com/mattpocock/skills)。它们可独立使用，如何安排执行由宿主决定。Effect 和 oRPC 技能基于 [Effect 官方技能](https://github.com/Effect-TS/skills) 和 [oRPC 官方技能](https://github.com/middleapi/orpc/tree/main/skills) 适配；代码探索、TypeScript 类型设计、变更影响分析、回归测试、代码审查、仓库门禁与性能核查技能改编自 [pstack](https://github.com/backnotprop/pstack)（`b504150`，MIT 许可），来源和许可随各技能分发。

oRPC 技能以 v2 为目标。[Effect v4 集成示例](skills/orpc/references/effect-v4.md)使用官方 `@orpc/effect`，演示从服务注入、Schema 校验到客户端按错误码恢复的完整调用。

模块边界技能改编自 [StateClause 的项目技能](https://github.com/yuyi919/stateclause/tree/97b6ff1c446a6d8f025f6d9268cbe13b0b4486f5/.agents/skills/module-boundaries)，沿用 MIT 许可。使用方将调优文件保存在项目根的 `.agents/module-boundaries/`，随上游更新的文件只放在安装目录。首次接入见[校准指南](skills/module-boundaries/references/calibration-guide.md)。

### 上下文与执行效率

前三项推荐给经常处理大文件、反复审查或运行长测试的项目。每项都可单独安装，按当前任务选用。用量审计仅在明确需要时安装。

| 场景 | 技能 | 何时使用 |
| --- | --- | --- |
| 限量读取 | [scoped-read](skills/scoped-read/SKILL.md) | 已定位到大文件或多个文件，需要按命中位置、行号或字符预算读取。要求通读时跳过 |
| 增量复审 | [review-delta](skills/review-delta/SKILL.md) | 有上次已审的 Git 基线，或需区分暂存区与工作区变化。审查结论仍需阅读实际改动 |
| 验证日志摘要 | [verify-digest](skills/verify-digest/SKILL.md) | 测试或构建输出过长时提取失败证据。包装命令时保留退出码，已有日志只提供线索 |
| Codex 用量审计 | [codex-usage-audit](skills/codex-usage-audit/SKILL.md) | 明确要求分析 Codex 用量时，在授权范围内统计。本地 Token 和云端操作量分开报告 |

前三项已在 Node.js 18.20.4 上验证，增量复审还需要 Git。本地用量审计读取压缩归档需要支持 Zstandard 的 Node.js 22.15+（建议 24 或 26），云端操作量统计需要宿主提供兼容的会话接口。

## 框架接入时的可选提示词

当实现或评审涉及新增中间层时，可以把下面这段放进任务说明。已有技能可独立使用，无需在每个项目重复粘贴。

> 先分清硬性要求和技术偏好。按项目锁定版本，找出官方适配器与现有宿主能直接完成的部分。加一层之前，说明去掉它会影响哪项具体要求，并用相同场景比较。测试通过只能说明覆盖到的行为正常。若两种做法都满足要求，优先保留职责更少、维护成本更低的方案。

例如，使用 Effect 编写业务过程时，oRPC 仍可直接接收 Node 请求。已有宿主负责统一鉴权时，直连必须保留这条边界。参见 [oRPC 接入示例](skills/orpc/references/v2.md)和[评审反例](skills/code-quality-review/references/review-checklist.md)。

## 使用

每个技能都可单独安装。文中提到的其他技能是可选分工，缺少时直接用当前技能给出的步骤和项目已有工具，不自动补装。

维护者在使用方仓库根目录运行以下示例。需要 Node.js、npx 和 Git。先用 `npx skills --help` 核对参数，按宿主将 `-a codex` 换成 `-a claude-code` 或 `-a cursor`。已有同名目录时先核对来源和本地差异，`add` 可能覆盖目录。

```sh
# 列出上游提供的技能
npx skills add yuyi919/workflow-skills --list

# 按需保留技能名，例如一起安装三个通用辅助工具
npx skills add yuyi919/workflow-skills -p -a codex --skill scoped-read review-delta verify-digest --copy --no-gitignore -y

# 仅在需要审计 Codex 用量时另装
npx skills add yuyi919/workflow-skills -p -a codex --skill codex-usage-audit --copy --no-gitignore -y

# 单独安装维护技能
npx skills add yuyi919/workflow-skills -p -a codex --skill project-skills-update --copy --no-gitignore -y
```

已采用 Backlog.md 的项目如果希望两项一起安装，可以改用下面这条命令。

```sh
npx skills add yuyi919/workflow-skills -p -a codex --skill project-skills-update backlog-workflow --copy --no-gitignore -y
```

`-p` 选择项目范围。审查实际安装的完整目录和锁记录，再一起提交。锁只记录已安装的版本，后续检查和更新由维护者按需发起。可直接委托“用 `project-skills-update` 只读检查这个项目的技能来源、可用更新和本地差异”。

```sh
# 已有锁记录的单项检查。先确认命中了目标，保留本地改动
npx skills check backlog-workflow -p --source yuyi919/workflow-skills --json
```

空结果不能证明已是最新。核对来源、名称、锁中的跟踪分支和本地差异，确认需要更新后再执行。

```sh
npx skills update backlog-workflow -p --source yuyi919/workflow-skills -y
```

个人也可用 `-g` 全局安装通用技能。用 `npx skills list -g` 核对同名版本。项目路由和验收以项目副本为准。

```sh
npx skills add yuyi919/workflow-skills -g -a codex --skill effect-ts orpc -y

# 更新该来源的全部全局技能
npx skills update -g --source yuyi919/workflow-skills -y
```

## 何时使用 backlog-workflow

`SKILL.md` 说明技能适合处理哪些任务。`AGENTS.md` 规定本仓库哪些工作必须进入任务管理流程。已采用 Backlog.md 的仓库可按需加入以下约定。

> 查询任务记录，或涉及正式任务的认领、建单、状态变更或验收核销时，使用 `backlog-workflow`。日常查阅、分析与临时讨论无需启动任务流程。

例如，单独跑测试、评审 PR 或请多个 Agent 分析架构时，跳过该技能。需要根据测试结果核销任务的 AC/DoD、按任务分派工作或追溯 Backlog 中的决策时再使用。若仓库要求正式开发前必须建单，在本仓库的 `AGENTS.md` 中写明适用范围即可。

## 按验收目标组合

- 内部重构、契约兼容或已知缺陷修复，按风险做代码审查、影响分析或回归检查即可。
- 需要证明首次使用者能自行完成任务时，把设计阶段的场景拆成公开任务与私有判据。可选用 `user-validation`，也可由未接触解法的测试者独立操作。没有隔离条件时按实际走查报告，保留独立验证的证据缺口。
- 交接时沿用项目现有格式，传递场景与起点、产物版本、预期与实测、证据及未决问题。独立试用另记隔离程度、协助时点与发现分类，见[五行交接模板](skills/user-validation/references/scenario.md)。确认缺陷后重放失败路径，需求分歧交由维护者判断。仅在项目已有任务系统且获授权时更新记录。

## 迁移已有技能

对照[迁移和恢复步骤](skills/project-skills-update/references/migration.md)区分项目自有技能、手工副本和已跟踪的外部依赖。项目特例放在本地索引或贡献指南，根目录的 `AGENTS.md` 只补必要入口。保留其他来源及其锁记录，验证格式化和提交钩子不会改写上游内容。

## 新增与验证

在 `skills/<name>/SKILL.md` 的 YAML 文件头填写与目录一致的 `name`，用双引号包裹 `description`。写清适用任务、关键术语和容易混淆的边界。主文档保留决策步骤，长示例放在技能目录的 `references/` 下，以相对链接引用。单独安装时也应能找到所需信息。

可选的 `agents/openai.yaml` 用于设置 Codex 界面的显示名和简短说明。技能的触发条件和操作步骤应完整写在 `SKILL.md` 中。

每个技能在自己的根目录附带 `LICENSE`，并在 YAML 文件头声明 `license: MIT`。改编第三方技能时注明来源与版本，保留原许可和版权声明。

引用使用方的文档时，说明用途和查找范围，例如“若仓库根目录有 `AGENTS.md`，请阅读其中的验收约定”。不要从技能安装目录推算项目路径。文档缺失时，说明如何通过脚本、配置或 CI 核实做法。任务前缀、目录和命令以使用方的实际配置为准。

测试需要 Git。建议用 Node.js 24 或 26 运行全套测试。也可用 Node.js 18.20.4 或 Bun（已验证 1.5.0），缺少 Zstandard 支持时仅跳过压缩归档用例。审计测试使用合成记录和模拟接口，无需提供个人会话。提交前从本仓库根目录运行以下命令，核对发现的技能及描述并运行测试。

```sh
npx skills add . --list
node tests/run.mjs
# 使用 Bun 时，改用以下命令
# bun tests/run.mjs
```

## 许可

本项目采用 [MIT 许可](LICENSE)。第三方改编技能的上游版权声明和许可文本随各技能独立分发。
