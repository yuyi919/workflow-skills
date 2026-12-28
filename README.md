# Workflow Skills

在这里维护跨项目工作流。每个开发环境全局安装一次，业务仓库只保留项目规则和专属技能。

## 选择技能

| 场景 | 技能 | 适用范围 |
| --- | --- | --- |
| 还在探索方向 | [brainstorming](skills/brainstorming/SKILL.md) | 从场景出发比较方案，明确取舍和验收条件 |
| 已有方案需要检验 | [grilling](skills/grilling/SKILL.md) | 按决策依赖分轮追问，支持 grill-me 和 grill-with-docs 的使用场景 |
| 团队对同一个词有不同理解 | [domain-modeling](skills/domain-modeling/SKILL.md) | 用反例划分上下文，整理术语、业务规则和决策 |
| 跟踪实施 | [backlog-workflow](skills/backlog-workflow/SKILL.md) | 已采用 Backlog.md 的项目，分诊 Issue、区分 Draft 与 Task、并行分派与交接 |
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

## 使用

每个技能都可单独安装。文中提到的其他技能是可选分工，缺少时直接用当前技能给出的步骤和项目已有工具，不自动补装。

安装前请确保环境中有 Node.js、npx 和 Git。

```sh
# 查看技能
npx skills add yuyi919/workflow-skills --list

# 交互选择技能和宿主，省略 -a 时由 CLI 检测或提示选择
npx skills add yuyi919/workflow-skills -g

# 示例：只为 Codex 安装两个全栈开发技能
npx skills add yuyi919/workflow-skills -g -a codex --skill effect-ts orpc -y

# 或将全部技能全局安装到 Codex
npx skills add yuyi919/workflow-skills -g -a codex --skill '*' -y

# 只更新从此仓库安装的全局技能
npx skills update -g --source yuyi919/workflow-skills -y
```

`-a` 用于指定宿主，可按需换成 `claude-code` 等受支持的名称。先运行 `npx skills --help` 核对当前 CLI 的选项。

如果之前从其他来源安装过同名技能，请先用 `npx skills list -g` 核对，按需选择安装范围，避免覆盖已有版本。

全局锁文件由 CLI 在用户目录维护。更新按需执行。新增技能用 add 安装。只安装一个技能时，将 `'*'` 换成技能名。临时云环境可在环境初始化时执行安装命令。

## 按验收目标组合

- 内部重构、契约兼容或已知缺陷修复，按风险做代码审查、影响分析或回归检查即可。
- 需要证明首次使用者能自行完成任务时，把设计阶段的场景拆成公开任务与私有判据。可选用 `user-validation`，也可由未接触解法的测试者独立操作。没有隔离条件时按实际走查报告，保留独立验证的证据缺口。
- 交接时沿用项目现有格式，传递场景与起点、产物版本、预期与实测、证据及未决问题。独立试用另记隔离程度、协助时点与发现分类，见[五行交接模板](skills/user-validation/references/scenario.md)。确认缺陷后重放失败路径，需求分歧交由维护者判断。仅在项目已有任务系统且获授权时更新记录。

## 迁移已有技能

1. 迁移前对照项目内同名技能，将项目专有规则保留在现有项目文档中，例如仓库根目录的 `AGENTS.md`（如有）。
2. 将指向本地 SKILL.md 的固定路径替换为按名称引用。确认团队和云环境均能加载全局技能，再移除项目中的同名副本，避免覆盖全局版本。
3. 保留无关的第三方技能和锁文件条目。无需为本技能新建项目级 skills-lock.json。

## 新增与验证

在 `skills/<name>/SKILL.md` 的 YAML 文件头填写与目录一致的 `name`，用双引号包裹 `description`。写清适用任务、关键术语和容易混淆的边界。主文档保留决策步骤，长示例放在技能目录的 `references/` 下，以相对链接引用。单独安装时也应能找到所需信息。

每个技能在自己的根目录附带 `LICENSE`，并在 YAML 文件头声明 `license: MIT`。改编第三方技能时注明来源与版本，保留原许可和版权声明。

引用使用方的文档时，说明用途和查找范围，例如“若仓库根目录有 `AGENTS.md`，请阅读其中的验收约定”。不要从技能安装目录推算项目路径。文档缺失时，说明如何通过脚本、配置或 CI 核实做法。任务前缀、目录和命令以使用方的实际配置为准。

提交前从本仓库根目录运行以下命令，核对发现的技能及描述。

```sh
npx skills add . --list
```

## 许可

本项目采用 [MIT 许可](LICENSE)。第三方改编技能的上游版权声明和许可文本随各技能独立分发。
