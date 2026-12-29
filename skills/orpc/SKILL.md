---
name: orpc
description: "开发或排查 oRPC v2 类型安全 API（procedures, middleware, RPCHandler, RPCLink, typed errors），包括 Effect v4 集成。仅适用于 v2，独立契约和 REST 文档按需深入。"
license: MIT
---

# oRPC v2 端到端类型安全

## 先选调用方式

默认按 oRPC v2 设计和实现。仅当版本差异实际影响接口、安装或部署时说明具体影响。

核对服务端、共享包和消费端的依赖声明及锁文件，沿用项目已有的包管理器与适配器。按任务查阅[官方文档索引](https://orpc.dev/llms.txt)和[官方源码](https://github.com/middleapi/orpc)。具体签名以项目所用版本为准。

- **过程优先**。在同一工作区用 `@orpc/server` 的 `os` 构建过程，按类型导出路由，供浏览器推断客户端类型。详见 [v2 构建器、服务端和客户端](references/v2.md)。
- **契约优先**。独立发布客户端或先评审 API 时，用 `@orpc/contract` 的 `oc` 声明共享契约，再用 `implement` 实现。参考 [Contract](https://orpc.dev/docs/contract/procedure) 或 `orpc-contract`。
- **公开 HTTP 接口**。使用 `.meta(openapi(...))` 提供路由元数据，按需用 `OpenAPIHandler` 接入。参考 [OpenAPI](https://orpc.dev/docs/openapi/handler) 或 `orpc-openapi`。

## 服务端与客户端

1. 用 Standard Schema 在运行时校验输入。用 `.output(...)` 约束对外结果，用 `.errors(...)` 声明可公开的业务失败。通过中间件构建按请求隔离的上下文，检查身份和目标资源权限。
2. 用普通对象组织路由。对照[适配器示例](references/v2.md)，按宿主选择 `@orpc/server/node` 或 `@orpc/server/fetch` 等入口。由 `RPCHandler` 匹配前缀和过程，未命中时交还宿主。服务端内部调用可用 `call` 或 `createRouterClient` 并传入等价上下文。
3. 浏览器用 `@orpc/client/fetch` 的 `RPCLink`，分别设置 `origin` 和与服务端前缀匹配的路径 `url`。用 `createORPCClient` 创建客户端，以 `RouterClient<typeof router>` 标注类型。只按类型导入服务端路由，检查浏览器产物未打入服务端实现。

原生 [Node HTTP](https://orpc.dev/docs/adapters/node-http) 可直接调用 `const { matched } = await handler.handle(req, res, { prefix, context })`。命中后立即返回，包括 oRPC 已响应的校验错误。未命中时按宿主约定处理健康检查、API 404 和静态资源。已有框架的统一鉴权等前置处理应保留。另加路由层前，先指出直接接入缺少的能力。

## 使用 Effect v4

`@orpc/effect` 负责在过程和中间件中执行 Effect，不要求使用 Effect HTTP 路由。先读 [oRPC 官方 Effect 集成](https://orpc.dev/docs/integrations/effect)，再按需参照 [Effect v4 全栈示例](references/effect-v4.md)。

- 用 `@orpc/effect` 的 `handlerGen` 和 `middlewareGen` 在生成器中组合 Effect。引入 `@orpc/effect/extensions/effect` 后也可使用 `.effect(...)`。将可预期失败映射到已声明的错误。
- 用 `WithEffectContext` 约束服务，在请求上下文的 `'effect/context'` 中提供实际服务。避免在 `'effect/wrap'` 里提供 Layer，否则每次运行中间件和处理器都可能重复构建。
- 用 `Schema.toStandardSchemaV1` 把 Effect Schema 适配到 Standard Schema。也可在初始化时加载 `@orpc/effect/extensions/schema`。客户端通过 `createEffectClient` 将调用接入 Effect 流程。

## 验证调用链

分别运行服务端、共享包和消费端的类型检查。验证合法请求、无效输入、权限失败和类型化业务错误。至少用真实客户端经过处理器验证一次路径、请求头和序列化行为。使用 Effect 时，另测请求取消以及服务生命周期。

Adapted from [middleapi/orpc at 79f3ed7](https://github.com/middleapi/orpc/blob/79f3ed7a22da11af8f0c4457142270c5fae6c3a0/skills/orpc/SKILL.md) under the [MIT license](LICENSE).
