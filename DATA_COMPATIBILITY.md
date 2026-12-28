# 数据兼容与后续数据库迁移说明

> 给后续接手的前端 / AI / 后端：当前仓库仍是设计原型，**没有真实服务器数据库**。为了让原型行为可刷新持久化，我们新增了一层本地数据层 `assets/js/store.js`。接入真实数据库时，请先读这份说明，避免把原型字段直接复制成不可维护的表结构。

## 当前本地数据层

- 存储键：`sn_super_nature_state_v1`
- 入口：`window.SN.store`
- 版本字段：`schemaVersion`（当前为 `1`）
- 导出当前状态：`SN.store.exportState()`（调试 / 迁移测试用）
- 主要集合：
  - `favorites`：文章 ID 数组
  - `follows`：用户 ID 数组
  - `blocks`：用户 ID 数组
  - `reactions`：`{ [articleId]: { me: 'up' | 'down' | null, up, down } }`
  - `comments`：`{ 'article:a1': [...], 'channel:p1': [...] }`
  - `callSubmissions`：已应征的文章 ID 数组
  - `identities`：当前身份完整快照（修改 / 新增 / 删除后写入）
  - `articleAuthors`：`{ [articleId]: 作者显示名 }`（身份改名后的文章署名覆盖）
  - `articleAuthors` 和 `identities` 是原型为了方便做的快照，**不是最终数据库形态**。

## 接入真实数据库时的目标结构

| 原型集合 | 建议表 / 集合 | 关键约束 |
| --- | --- | --- |
| `reactions` | `article_reactions` | 唯一约束 `(user_id, article_id)`，一行表示一个用户的赞/踩；`up/down` 计数由这张表汇总，不要直接信任缓存数字 |
| `favorites` | `favorites` | 唯一约束 `(user_id, article_id)`；收藏时间单独存 |
| `follows` | `follows` | 唯一约束 `(follower_id, followee_id)`；互关由双向查询或关系表得到 |
| `blocks` | `blocks` | 唯一约束 `(user_id, blocked_user_id)` |
| `comments` | `comments` | 字段：`id`、`scope_type`、`scope_id`、`parent_id`、`author_id`、`content`、`created_at`、`ai_checked_at`；评论点赞单独建表 |
| `callSubmissions` | `quarterly_submissions` | 唯一约束 `(issue_id, article_id)`；记录提交时间、状态 |
| `identities` | `identities` | `id`、`owner_id`、`kind`、`name`、`desc`、`created_at`；文章通过 `author_identity_id` 关联，不要复制作者名字到文章行 |
| `articleAuthors` | **废弃** | 迁移时把改名结果写回 `identities.name`，文章只保留 `author_identity_id`，显示名实时 join |
| 登录状态 | 独立 auth/session 表 | 前台登录和后台管理员登录分开；不要和业务数据混在一个 key |

## 后续 AI 修改时要注意

1. **先加版本迁移，再改字段。** 修改 `store.js` 的 `schemaVersion` 时，在 `normalize` / `SN.store.migrate` 中写迁移逻辑；不要让旧版本 localStorage 静默变成空数据。
2. **不要把 UI 状态写进本地数据。** 展开菜单、当前 tab、弹窗状态等只属于页面；`store.js` 只存跨页面需要的业务状态。
3. **不要在真实后端继续使用 `up/down` 缓存字段作为源数据。** 点赞数是派生值；用 `article_reactions` 唯一约束 + 聚合查询，迁移时根据明细重算。
4. **ID 必须稳定。** 身份、文章、用户 ID 迁移时不要复用或重排；当前原型使用 `u10086`、`i6`、`a5` 这类字符串 ID，后端应保留同样的稳定映射。
5. **删除优先软删除。** 身份删除后，历史文章 / 引用仍可能引用旧 ID；真实后端建议 `deleted_at`，不要物理删除到文章引用失效。
6. **时间、用户、内容字段分开。** 当前原型里的 `time: '刚刚'`、`author.name` 等展示字段要替换为时间戳和用户/身份外键。
7. **迁移测试要覆盖：** 空 localStorage、旧版 v0、身份改名后文章署名、收藏/关注取消后刷新、评论回复与 AI 审核字段、后台管理员登录记录。
8. **前台与后台隔离。** 后台管理员账号/登录记录目前也有自己的本地原型存储（`sn_admin_admins` / `sn_admin_logins`）与 `sessionStorage`；接入后端时请独立建管理员表、角色表、登录审计表，不要并入普通用户表。
9. **当前原型限制：** 点赞、收藏、关注、订阅、评论、身份修改/删除、应征季刊、频道回复已做浏览器本地持久化；投稿表单目前只到发布确认弹窗，尚未写入真实文章库。接入数据库时请优先把发布流程改为服务端提交。

## 快速验证

浏览器控制台：

```js
SN.store.exportState()
SN.store.getFavorites()
SN.store.getFollows()
SN.store.stats(SN.article('a1'))
```

执行后刷新页面，确认对应按钮和列表仍保持状态。迁移真实数据前，先用导出的 JSON 做一份回归 fixture，再逐版本验证。
