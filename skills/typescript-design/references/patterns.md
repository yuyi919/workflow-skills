# TypeScript 类型模式与反例

配合 `SKILL.md` 使用。所有 Schema 示例按“Effect `Schema` 优先、特定生态优先 Zod”分场景给出；实际项目以锁定版本和既有依赖为准。

## 1. 判别联合替代布尔/可选字段袋

```ts
// 避免：loading: true 且 error 有值等矛盾状态可通过编译
interface RequestState {
  loading: boolean
  data?: User
  error?: string
}

// 推荐：每个状态只携带合法字段（Effect 项目常用 _tag，普通 TS 项目可用 kind）
type RequestState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Loading" }
  | { readonly _tag: "Success"; readonly data: User }
  | { readonly _tag: "Failure"; readonly error: RequestError }
```

## 2. 构造性建模与最简全函数类型

```ts
type NonEmpty<T> = readonly [T, ...T[]]

// 保持简单：空数组合法且结果明确，无需强行要求 NonEmpty
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

// 必须收紧：用 T[] 会迫使调用方写 sessions.at(0)!
function newestSession(sessions: NonEmpty<Session>): Session {
  return sessions[0]
}

// 构造合法时间范围：避免靠注释维持 start <= end
type TimeRange = { readonly start: Date; readonly durationMs: number }
```

## 3. 边界解码：Effect `Schema` 优先，特定生态用 Zod

### 场景 A：Effect 项目 / 共享领域模型（优先 Effect v4 `Schema`）

```ts
import { Schema } from "effect"

const UserId = Schema.String.check(Schema.isMinLength(1)).pipe(Schema.brand("UserId"))
const UserSchema = Schema.Struct({
  id: UserId,
  role: Schema.Literals(["admin", "member"]),
})

type User = typeof UserSchema.Type
const decodeUser = Schema.decodeUnknownEffect(UserSchema)
// 对接 Standard Schema 消费方（如 oRPC）时：Schema.toStandardSchemaV1(UserSchema)
```

### 场景 B：Zod 专属生态或非 Effect 独立包（优先 Zod）

```ts
import * as z from "zod"

const UserSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["admin", "member"]),
})

type User = z.infer<typeof UserSchema>
// 预期失败属于正常分支时用 UserSchema.safeParse(input)
```

当外部类型已先定义时，用类型注解锚定 Schema，防止校验漏字段：

```ts
type User = { id: string; name: string }
const userSchema: z.ZodType<User> = z.object({ id: z.string(), name: z.string() })
```

## 4. 禁止撒谎的类型守卫与穷尽检查

```ts
// 严禁：只检查了 id 就欺骗编译器它是完整的 User
function isUser(data: unknown): data is User {
  return typeof data === "object" && data !== null && "id" in data
}

// 穷尽检查：新增变体时编译器会直接报错
function describe(state: RequestState): string {
  switch (state._tag) {
    case "Idle":
      return "idle"
    case "Loading":
      return "loading"
    case "Success":
      return state.data.name
    case "Failure":
      return state.error.message
    default: {
      const _exhaustive: never = state
      return _exhaustive
    }
  }
}
```
