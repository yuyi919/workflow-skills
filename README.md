# Workflow Skills

在这里维护跨项目工作流。每个开发环境全局安装一次，业务仓库只保留项目规则和专属技能。

## 使用

安装前请确保环境中有 Node.js、npx 和 Git。

```sh
# 查看技能
npx skills add yuyi919/workflow-skills --list

# 全局安装到 Codex
npx skills add yuyi919/workflow-skills -g -a codex --skill '*' -y

# 只更新从此仓库安装的全局技能
npx skills update -g --source yuyi919/workflow-skills -y
```

全局锁文件由 CLI 在用户目录维护。更新按需执行。新增技能用 add 安装。只安装一个技能时，将 `'*'` 换成技能名。临时云环境可在环境初始化时执行安装命令。

## 技能与迁移

[backlog-workflow](skills/backlog-workflow/SKILL.md) 适用于已采用 Backlog.md 的仓库，覆盖查重、计划、依赖、执行、验收和归档。命令示例基于 1.57.4。

[vite-plus-workflow](skills/vite-plus-workflow/SKILL.md) 覆盖 Vite+ 的配置、升级、任务编排、缓存验证、测试、构建和 CI。按项目锁定的版本核对命令。

### 迁移已有技能

1. 迁移前对照项目内同名技能，将项目专有规则保留在现有项目文档中，例如仓库根目录的 `AGENTS.md`（如有）。
2. 将指向本地 SKILL.md 的固定路径替换为按名称引用。确认团队和云环境均能加载全局技能，再移除项目中的同名副本，避免覆盖全局版本。
3. 保留无关的第三方技能和锁文件条目。无需为本技能新建项目级 skills-lock.json。

## 新增与验证

在 `skills/<name>/SKILL.md` 的 YAML 文件头填写与目录一致的 name 和说明触发条件的 description。技能自带的资料放在技能目录的 `references/` 下，使用相对链接。

引用使用方的文档时，说明用途和查找范围，例如“若仓库根目录有 `AGENTS.md`，请阅读其中的验收约定”。不要从技能安装目录推算项目路径。文档缺失时，说明如何通过脚本、配置或 CI 核实做法。任务前缀、目录和命令以使用方的实际配置为准。

提交前从本仓库根目录运行以下命令，核对发现的技能及描述。

```sh
npx skills add . --list
```
