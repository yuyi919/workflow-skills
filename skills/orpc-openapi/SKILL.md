---
name: orpc-openapi
description: "通过 oRPC v2 提供 REST 接口、生成 OpenAPI 规范或接入 OpenAPIHandler 和 OpenAPILink。仅使用 RPC 传输时跳过。"
license: MIT
---

# oRPC v2 的 REST 与 OpenAPI 接入

## 从 HTTP 行为确定配置

1. 在 `os` 或 `oc` 上用 `.meta(openapi(...))` 约定方法、路径、状态码。路径参数要与输入 Schema 对应。明确挂载前缀和路由前缀，避免重复拼接。
2. 确认路径、查询、请求体如何合并。需要区分来源时使用 detailed 模式。路径与查询参数通常以字符串到达，按 Schema 决定是否需要转换。
3. 用运行环境对应的 `OpenAPIHandler` 挂载实现。与 RPC 共用路由时分开前缀，未命中的请求交回宿主。
4. 使用 `OpenAPILink` 时提供运行时契约，核对日期等非 JSON 值的返回类型。用 `OpenAPIGenerator` 输出规范。如使用 [Effect v4 Schema](https://orpc.dev/docs/integrations/effect#json-schema-converter)，给生成器注册来自 `@orpc/effect` 的 `EffectSchemaToJsonSchemaConverter`。
5. 请求实际端点并检查无效输入和错误状态。对照生成的规范验证方法、路径、状态码与示例响应。若已挂载文档插件，再访问配置的规范地址。

## 按任务查阅

- [路由、处理器、客户端与规范生成示例](references/v2.md)
- [输入输出映射](https://orpc.dev/docs/openapi/input-and-output-mapping.md)和[规范生成](https://orpc.dev/docs/openapi/specification.md)

Adapted from [middleapi/orpc at 79f3ed7](https://github.com/middleapi/orpc/blob/79f3ed7a22da11af8f0c4457142270c5fae6c3a0/skills/orpc-openapi/SKILL.md) under the [MIT license](LICENSE).
