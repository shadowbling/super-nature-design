# Super Nature API（真实后端）

这是 Super Nature 的服务端实现。使用 Node.js 内置 HTTP 与 `node:sqlite`（SQLite + WAL），**没有第三方 npm 依赖**，便于在腾讯云轻量服务器上以独立 Node 项目运行。

## 启动

要求 Node.js ≥ 22.5（需要 `node:sqlite`；服务器 Node 22.21.1 可用）。

```bash
# 进入仓库根目录后
node server/index.js
```

可选环境变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `SN_PORT` | `3002` | API 监听端口（生产由 Nginx 反向代理 `/api/`） |
| `SN_HOST` | `127.0.0.1` | 监听地址 |
| `SN_DB_PATH` | `<repo>/var/supernature.db` | SQLite 数据库文件 |
| `SN_UPLOAD_DIR` | `<repo>/var/uploads` | 投稿文件目录 |
| `SN_COOKIE_SECURE` | 自动判断 `X-Forwarded-Proto` | 生产 HTTPS 下设为 `1` 可强制 Secure Cookie |
| `SN_ALLOWED_ORIGINS` | 空 | 需要跨域时填逗号分隔的前端 origin |
| `SN_SKIP_SEED` | 空 | 设为 `1` 跳过首次启动自动导入 |
| `SN_EMAIL_CONFIG` | `<root>/var/email-config.json` | SES 发信配置；也支持 `SN_SES_SECRET_ID`、`SN_SES_SECRET_KEY`、`SN_SES_REGION`、`SN_EMAIL_FROM` 等环境变量 |
| `SN_SEED_USER_PASSWORD` | `123456` | 首次 seed 时普通演示账号的密码（仅首次建库生效） |
| `SN_SEED_ADMIN_PASSWORD` | 同普通密码或 `123456` | 首次 seed 时管理员账号的密码（仅首次建库生效） |

首次启动时若数据库为空，会自动从 `seed-data.json` 导入原设计原型的用户、身份、文章、季刊、频道与通知数据。已有用户时不会覆盖。

## 邮件服务配置

真实邮件通过腾讯云 SES API 发送（个人新账号已停用 SES SMTP 发信权限，故项目未使用 SMTP）。配置文件位于 `var/email-config.json`，至少包含：

- `secretId` / `secretKey`：腾讯云专用 CAM 子账号（仅授予 SES 权限）的密钥；
- `region`：SES 地域，当前为 `ap-hongkong`；
- `fromEmail` / `fromName` / `replyTo`：已验证发信域名下的发件地址与显示名；
- `templates`：已审核通过的场景模板 ID，包含 `verification`（验证码）、`security`（账号安全）、`review`（文章审核）、`report`（举报处理）、`appeal`（申诉复核）、`moderation`（社区管理）、`journal`（季刊评审）。也支持对应的 `SN_EMAIL_TEMPLATE_*` 环境变量。

发信配置由服务器本地文件提供，不随仓库发布；生产文件权限应为 `600`、属主 `www:www`。验证码表 `email_verification_codes` 保存哈希后的验证码、用途、目标邮箱、重试次数与过期时间；通过验证或失效时会清空载荷。

### 关键通知邮件

`server/notify-email.js` 统一发送关键业务通知：

- 只发送到当前账号已完成验证的安全邮箱；未验证或未绑定邮箱的账号自动跳过；
- 发送前对模板变量做 HTML 转义；换绑邮箱时，原已验证邮箱会收到安全提醒；
- 发送失败只记录 API 日志，不回滚或阻塞审核、举报、申诉、处罚、季刊或账号安全操作；
- 触发场景：文章审核结果、举报与申诉最终结果、社区警告 / 限流 / 封禁 / 身份冻结 / 内容隐藏或删除 / 处罚撤销、季刊收录或退稿 / 手动加入或移除、密码修改或重置、邮箱绑定或更换、管理员强制下线 / 修改绑定信息 / 异常标记 / 账号合并。
- 评论与回复、联合投稿邀请、评分预警、公告与每周摘要不发送邮件，仍仅保留站内通知。
- SES 对同一地址短时间高频发送有限流；通知采用尽力而为发送，失败时在日志中记录 `key notification email failed:`。

## 已实现的核心 API

- `GET /api/health` 健康检查
- `GET /api/bootstrap` 前台启动数据（访客只返回已发布文章；登录后返回自己的待审核稿件；访客文章正文只返回前两段）
- `POST /api/auth/register/request-code`（注册资料校验并发送邮箱验证码）/ `POST /api/auth/register`（邮箱 + 验证码完成注册，邮箱记为已验证）
- `POST /api/auth/login` / `POST /api/auth/logout` / `GET /api/auth/me`
- `POST /api/auth/email/request-code`（需当前密码；验证当前邮箱或更换邮箱）/ `POST /api/auth/email/verify`
- `POST /api/auth/password-reset/request` / `POST /api/auth/password-reset/confirm`（邮箱验证码重置密码，清除全部旧会话）
- `POST /api/auth/password` 修改自己的密码并退出其他设备会话
- `PATCH /api/me` 修改昵称、简介、展示称号、隐私设置与主页装饰（`appearance.theme` / `appearance.pattern`），并同步本尊身份
- 收藏夹：`GET /api/me/favorites`、`POST /api/me/favorite-folders`、`PATCH /api/me/favorite-folders/:id`、`DELETE /api/me/favorite-folders/:id`、`PATCH /api/me/favorites/:articleId`（自建分组、重命名、移动或取消分组）；`GET /api/users/:id/favorites` 公开收藏夹仍受隐私与拉黑保护
- `POST /api/me/identities`、`PATCH /api/identities/:id`、`DELETE /api/identities/:id`
- `POST /api/users/:id/follow` / `DELETE`、`POST /api/users/:id/block` / `DELETE`
- `GET /api/users/:id/followers` / `GET /api/users/:id/following`：真实关注名单；主页隐私、关注列表隐私和拉黑关系会在服务端拦截未授权访问
- `GET /api/users/:id/favorites`：公开收藏夹；`show_favorites=false` 时仅本人可读，隐藏主页或拉黑关系同样拦截
- `GET /api/users/:id`（含真实动态 `activity`：投稿、通过发表、退回、评论、季刊应征）、`GET /api/identities/:id`、跟随/关注列表
- `GET /api/history` / `DELETE /api/history` 浏览历史读取与清空（文章详情页会记录视图）
- `GET /api/articles`（关键词、分区、题材、作者、编号、身份类型、评分、季刊、时间、排序、分页）
- `GET /api/articles/:idOrNo`（阅读量、个人浏览记录、评论）；`GET /api/articles/:idOrNo/revisions`（当前可见文章的修订记录与变更说明）
- `POST /api/articles` 投稿（自动生成 `SN-分区-日期-NNNN` 编号；文件上传后抽取 DOCX 文本；投稿入库同时发送「投稿已受理」审核通知）；`PATCH /api/articles/:id` 重新送审（可替换源文件、回写原文/下载设置，并校验正文文件或正文块至少一项）；`DELETE /api/articles/:id` 作者撤回
- 联合投稿：`POST /api/articles/:id/coauthors`（文章作者邀请身份；自己的其他身份自动接受，其他用户收到站内邀请）；`GET /api/me/coauthor-invitations`（待处理邀请与已接受的联合投稿）；`POST /api/me/coauthor-invitations/:articleId/:identityId/accept|decline`；邀请 7 天过期后自动清理并通知邀请人
- 拉黑关系：管理员 bootstrap 返回 `blockRelations`、异常标记与 `blockJournalEffect`；`PATCH /api/admin/settings/block-journal-effect` 可切换 `fold`（折叠）与 `notice`（仅提示）；前台拉黑后会在评论、关注、私信、论战和联合投稿接口上执行双向拦截
- 审计日志：`GET /api/admin/audit`（筛选 / 分类 / 级别 / 日期 / 分页）；`GET /api/admin/audit/export?format=csv|json`（仅超级管理员；可带同样的筛选条件，导出 CSV / JSON 并写入审计日志）
- 用户管理：`POST /api/admin/users/:id/force-logout`（删除用户会话与关联管理员会话）、`PATCH /api/admin/users/:id/contact`（修改安全邮箱 / 手机并记录原因）、`POST /api/admin/users/:id/abnormal`（标记 / 取消异常账号）；均需要 `users.read` 与 `community.write` 权限并写入审计日志
- `POST /api/articles/:id/react` 点赞/点踩（一人一票，切换计票，按公式重算评分与阈值通知）
- `POST /api/articles/:id/favorite` 收藏切换
- 评论：`GET/POST /api/articles/:id/comments`、`POST /api/posts/:id/comments`、`POST /api/comments/:id/react`、`POST /api/comments/:id/report`
- 频道：`GET/POST /api/posts`、`GET /api/posts/:id`、`POST /api/posts/:id/like`
- 季刊：`GET /api/journals`、`GET /api/journals/current`、`GET /api/journals/:id`、`POST /api/journals/:id/submissions`；投稿时勾选的季刊应征先记为 `pending`，文章通过常规审核后才转为 `submitted` 进入季刊评审
- 消息：`GET /api/notifications`、`POST /api/notifications/:id/read`、`POST /api/notifications/read-all`、`GET /api/conversations`、`POST /api/conversations/:userId/messages`、`POST /api/conversations/:id/read`
- 举报与申诉：`POST /api/reports`、`POST /api/appeals`（账号申诉自动关联最近生效处罚）
- 文件：`POST /api/files`（Base64 JSON，≤25 MB，支持 PDF/DOCX/JPG/PNG/TXT/MD）；`GET /api/files/:id/raw`
- 管理员登录与引导：`POST /api/admin/auth/login`、`POST /api/admin/auth/logout`、`GET /api/admin/auth/me`、`GET /api/admin/bootstrap`
- 管理员内容：`POST /api/admin/articles/:id/review`（通过 / 打回 / A 区降区；缺正文文件且缺正文块时禁止通过）；`GET /api/admin/articles/:id`（含正文块、修订记录、人工质量状态）；`PATCH /api/admin/articles/:id`（编辑标题 / 副标题 / 摘要 / 关键词 / 正文块，手工加精 / 正常 / 预警 / 锁定 / 恢复自动，下架 / 恢复发布，置顶，调整分区；人工状态与分区、上下架必须填写操作说明，全部写入审计日志，内容修改会生成修订版本）
- 管理员社区上下文：`GET /api/admin/community/:kind/:id/context`（`kind=report|appeal`，返回举报 / 申诉记录、目标内容、证据链接与申诉原处罚信息）
- 管理员社区处置：`POST /api/admin/reports/:id/resolve`（关闭 / 删除 / 隐藏 / 警告 / 禁言 / 转交）、`POST /api/admin/appeals/:id/resolve`（维持 / 撤销处罚并恢复内容 / 转交）、`POST /api/admin/users/:id/sanctions`、`POST /api/admin/sanctions/:id/revoke`
- 管理员评分与权限：`POST /api/admin/rules`（发布新规则版本并立即重算文章状态）、`POST /api/admin/admins`（新建或调整管理员角色，新账号返回随机初始密码）
- 管理员消息：`POST /api/admin/announcements`、`PATCH /api/admin/announcements/:id`、`POST /api/admin/announcements/:id/withdraw`、`POST /api/admin/announcements/:id/publish`（发布时投递到全部活跃用户的消息中心）
- 管理员季刊：`POST /api/admin/journals`（新建期目）、`PATCH /api/admin/journals/:id`（修改简介 / 征稿要求 / 状态 / 卷首语等，发布时通知收录作者和订阅者）、`POST /api/admin/journals/:id/submissions/:submissionId/review`（收录 / 不收录，自动拦截一稿多录并通知作者）、`POST /api/admin/journals/:id/articles`（手动加入已发布文章）、`DELETE /api/admin/journals/:id/articles/:articleId`（从目录移除）、`POST /api/admin/journals/:id/articles/reorder`（调整目录顺序）
- 管理员账号状态：`POST /api/admin/admins/:id/status`（启用 / 停用，停用会立即清除会话；不能停用自己或最后一个可用的超级管理员）
- 管理员角色权限：`PATCH /api/admin/roles/:id`（仅超级管理员；校验权限目录；超级管理员与系统模块角色不可改）、`POST /api/admin/roles`（新建自定义角色）、`DELETE /api/admin/roles/:id`（预置角色和仍有成员的角色不可删除）。`/api/admin/bootstrap` 会按 `read` 权限过滤模块数据，前端导航和页面也会按权限隐藏 / 拒绝访问
- 管理员密码：`POST /api/admin/auth/password`（本人改密，新密码至少 8 位，保留当前会话并注销其他会话）、`POST /api/admin/admins/:id/password`（超级管理员重置其他管理员密码，清空对方全部会话）

## 数据库

结构在 `schema.sql`，重点表：

- 账号与权限：`users`、`user_sessions`、`login_records`、`identities`、`admins`、`admin_roles`、`admin_sessions`、`admin_login_records`
- 文章：`articles`、`article_revisions`、`article_authors`、`article_tags`、`article_references`、`article_reactions`、`read_history`
- 互动：`favorites`、`follows`、`blocks`、`comments`、`comment_reactions`、`posts`、`post_reactions`
- 季刊：`journals`、`journal_articles`、`journal_submissions`
- 消息与治理：`notifications`、`announcements`、`conversations`、`messages`、`reports`、`appeals`、`sanctions`、`audit_logs`
- 评分与运维：`rule_versions`、`quality_events`、`files`、`notification_templates`、`search_logs`、`settings`

关键约束：一人对一篇文章只有一条 reaction；收藏/关注/拉黑复合主键；文章编号唯一；`journal_articles.article_id` 唯一；身份使用 `author_identity_id` 外键而不是复制作者名字；删除采用 `deleted_at` 软删除。

> 当前稿件显示、评分和文章编号以数据库为准。原型阶段导入的浏览/赞踩数字作为历史基数保留。用户处置（警告 / 限流 / 封禁 / 身份冻结）、举报与申诉复核、公告消息投递、评分规则版本、管理员角色调整与权限矩阵、浏览历史、用户申诉、季刊期目编辑与应征稿件审核均已接入；季刊文章顺序调整（上移/下移）、手动加入/移除、真实关注名单与隐私 / 拉黑访问保护、公开收藏夹已实现；自定义角色创建 / 删除、管理员自助改密与超级管理员重置也已接入；收藏夹分组、拉黑后首页/搜索过滤、季刊折叠或提示配置、拉黑互动拦截与后台关系管理、联合投稿邀请流程、审计日志检索与超级管理员导出、主页装饰跨设备同步、账号数据导出与注销已接入；邮箱验证、邮箱找回密码与关键业务通知邮件已接入，手机 / 短信验证等仍在继续接入。

## 管理员账号

首次 seed 会创建管理员账号（密码均为 `123456`）：

- `u10086` 超级管理员
- `palala`、`heimao` 内容编辑
- `jingling` 社区管理员
- `qiao` 季刊编辑
- `moss` 数据观察员
- `airen` 实习审核

生产部署时务必在首次建库前设置 `SN_SEED_ADMIN_PASSWORD`（建议同时设置 `SN_SEED_USER_PASSWORD`），不要把 `123456` 管理员密码直接暴露在公网。后台入口为 `/admin/`，使用独立的 `sn_admin_sid` Cookie，与前台登录隔离。

修改管理员密码：

```bash
node server/admin-password.js u10086 '新的强密码'
```

管理员登录与操作会写入 `admin_login_records` / `audit_logs`。

## 本地前端联调

`server.js` 在 `127.0.0.1:8890` 提供静态站点，并将 `/api/*` 反向代理到 `127.0.0.1:3002`；前端的 `assets/js/api.js` 启动时读取 `/api/bootstrap`，之后通过 API 写入。生产环境由 Nginx 做同样的反向代理。
