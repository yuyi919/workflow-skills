---
name: typescript-design
description: "设计复杂 TypeScript 类型模型、判别联合、状态机、Brand、公开库/SDK 类型签名，或集中治理类型逃逸（discriminated unions, branded types, boundary schema decoding, eliminate as/any）。日常小改动（如新增布尔 prop、修复单处类型报错）跳过；纯 Effect 运行时与 Layer 编排用 effect-ts。"
license: MIT
---

# TypeScript 类型与边界设计

用类型表达业务不变量，让非法状态在编译期不可构造，同时避免为了类型复杂度而牺牲可读性。常见代码模式见[类型模式与反例](references/patterns.md)。

## Schema 库按场景选型

外部输入（HTTP/RPC 载荷、`JSON.parse`、环境变量、文件、数据库、IPC/消息通道）一律先视为 `unknown`，在入口用单一 Schema 解码并推导 TypeScript 类型，禁止手工维护容易漂移的“Schema + 同构接口 + 手写守卫”三份副本：

1. **优先使用 Effect `Schema`**：项目已采用 Effect，或需要双向编解码（区分传输格式、领域值与持久化格式）、Brand 约束和类型化错误时，优先用 Effect v4 `Schema`；对接 Standard Schema 生态（如 oRPC）时用 `Schema.toStandardSchemaV1` 或 `@orpc/effect/extensions/schema`。
2. **特定场景优先使用 Zod**：当目标生态/插件仅支持 Zod 或对 Zod 支持最好（如部分 OpenAPI 代码生成器、表单/AI SDK 插件、或非 Effect 独立包与存量 Zod 仓库）时，优先使用 Zod，不要为了统一强行引入 Effect。
3. **单一边界原则**：不在同一边界混用两套 Schema 库；通用库边界优先接受 Standard Schema（`StandardSchemaV1`），避免绑定单一实现。

## 核心规则表

| 规则 | 约束 |
| --- | --- |
| 判别联合 | 用单一字面量判别字段（如 `_tag` 或 `kind`，同模块保持一致）表达互斥状态，消灭相互依赖的布尔与可选字段袋。 |
| 构造性建模 | 直接构造无法产生非法值的形状：非空用 `[T, ...T[]]`、成对用 `[T, T][]`、时间段用 `start` + `durationMs`，而非靠注释维持不变量。 |
| 最简全函数类型（停止规则） | **不要盲目收紧一切类型。** 当所有操作在 `T[]` 上都是全函数时（如 `sum`），保持 `T[]`；只有宽松类型迫使调用方写 `!`、`as` 或“理论上不会发生”的抛错时，才收紧为 `NonEmpty<T>` 或放宽返回值为 `T \| undefined`。 |
| Branded types | 仅在同为原始类型但容易混用（如 `UserId` vs `SessionId`）时加 Brand；在边界一次性校验生成，禁止用 `as` 伪造。 |
| 窄化优先级 | 判别联合 `switch`/`if` > `in` > `typeof`/`instanceof` > 类型守卫 > 校验后的 `as`。 |
| 禁止撒谎的类型守卫 | 自定义 `isX`/`hasX` 必须完整校验所声明的类型，禁止只检查单个字段就断言整对象；能用 Schema 或判别字段时不手写守卫。 |
| 穷尽检查 | 在 `switch` 的 `default` 分支用 `const _exhaustive: never = x` 让编译器拦截漏处理的新增变体。 |
| `satisfies` 优于 `as` | 需要校验对象形状且保留字面量推理时用 `satisfies`，避免用 `as` 掩盖错误。 |
| 类型推导优先 | 优先从 Schema、契约及 `Pick`/`Omit`/`ReturnType`/`Parameters`/`typeof` 推导类型，减少重复声明。 |
| 具名对象参数 | 多参数公开函数优先用对象参数提升可读性；热路径（逐帧渲染、词法/语法解析）可保留位置参数。 |

## 审查与收敛

- 消除现有 `as` 前，先查明编译器无法推导的根因：缺判别字段、源类型过宽（如 `Record<string, unknown>`）、未在边界解码，还是确实需要 `satisfies`/Brand。
- 完成后运行受影响包的类型检查与测试；对公开契约或复杂泛型，必要时用 `@ts-expect-error` 验证非法调用确实被编译期拒绝。

Adapted from [backnotprop/pstack at b504150](https://github.com/backnotprop/pstack/blob/b5041504c48fc9b357237d79e1fb6ebcbfe277ce/skills/typescript-best-practices/SKILL.md) (`typescript-best-practices`, `principle-type-system-discipline`, `principle-boundary-discipline`, `principle-model-the-domain`) under the [MIT license](LICENSE).
