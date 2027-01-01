# Super Nature

虚构设定文献库。当前版本已重构为 **Nuxt 3（Vue 3 SSR）+ MySQL** 的模块化单体应用，不再使用静态 HTML 站点、独立 Node API 进程或 SQLite。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 页面 | Nuxt 3.21 / Vue 3.5 / Vue Router，服务端渲染（SSR），沿用原设计系统的 CSS |
| 服务端 | Nitro 服务端路由（`server/api/**`），TypeScript |
| 数据库 | MySQL（`mysql2` 连接池），`utf8mb4`，47 张表 |
| 认证 | 数据库会话令牌 + HttpOnly Cookie（前台 `sn_sid`、后台 `sn_admin_sid`），兼容旧站 scrypt 密码哈希 |
| 上传 | 分片上传（4 MiB/片，上限 25 MiB），服务端落盘并由 `files` 表鉴权读取 |
| 邮件 | 腾讯云 SES（TC3-HMAC-SHA256 签名），环境变量或 `email-config.json` 配置 |

## 目录结构

```
app.vue / layouts / pages       Vue 页面：前台、用户中心、管理后台
components / composables        UI 组件、登录态与提示
assets/css                      原设计系统样式 + app.css
server/api                      REST API（认证、文章、上传、通知、后台等）
server/utils                    MySQL、认证、领域逻辑、邮件、上传解析
server/middleware               安全响应头/来源校验、旧 .html 地址 301 跳转
server/database/schema.sql      MySQL 表结构
scripts                         表结构初始化、旧 SQLite 数据迁移
shared/site.ts                  分区与站点常量
utils/                          图标、链接映射、日期格式化
```

## 本地开发

要求 Node.js ≥ 22.12、MySQL 5.7 / 8.0 / 8.4（使用 MySQL 8 默认认证时，应用通过本机连接取回 RSA 公钥；远程数据库请自行启用 TLS）。

```bash
npm install
cp .env.example .env      # 修改数据库连接等配置
npm run db:schema         # 空库建表
npm run dev               # http://127.0.0.1:3100
```

已有旧站 SQLite 数据时，不需要先建表：

```bash
node scripts/migrate-legacy.mjs --sqlite /path/to/supernature.db --old-uploads /path/to/old/uploads
```

迁移只接受空库；脚本会建表、逐表复制、复制上传文件，并逐表比对行数，最后输出 `MIGRATION_OK`。`--reset` 会清空目标库，仅限本地开发使用。

生产构建与启动：

```bash
npm run build
node --env-file=.env .output/server/index.mjs     # 默认监听 3000，可用 PORT 指定
```

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `SN_MYSQL_HOST` | `127.0.0.1` | MySQL 地址 |
| `SN_MYSQL_PORT` | `3306` | MySQL 端口 |
| `SN_MYSQL_DATABASE` | `supernature` | 数据库名 |
| `SN_MYSQL_USER` | `sn_dev` | 数据库用户 |
| `SN_MYSQL_PASSWORD` | （空） | 数据库密码 |
| `SN_MYSQL_POOL` | `12` | 连接池大小 |
| `SN_UPLOAD_DIR` | `.data/uploads` | 上传文件持久化目录，建议放在应用构建目录之外 |
| `SN_COOKIE_SECURE` | （未开启） | 生产 HTTPS 站点设为 `true` |
| `SN_EMAIL_CONFIG` | `.data/email-config.json` | SES 配置文件路径 |
| `SN_SES_SECRET_ID` / `SN_SES_SECRET_KEY` | （空） | 也可直接通过环境变量提供 SES 凭据 |
| `SN_SES_REGION` | `ap-hongkong` | SES 区域 |
| `SN_EMAIL_FROM` / `SN_EMAIL_FROM_NAME` | （空）/ `Super Nature` | 发件地址与名称 |
| `SN_EMAIL_REPLY_TO` | （空） | 回复地址 |
| `SN_EMAIL_TEMPLATE_*` | （空） | 各场景 SES 模板 ID（见 `.env.example`） |
| `SN_MODERATION_EXTRA_WORDS` | （空） | 追加到评论/频道回复敏感词过滤器的自定义词（逗号分隔，内置词库始终生效） |

`.env` 与 `.data/` 已被忽略，不进入版本库或构建产物。

## 功能范围

- 前台：首页、文献库（关键词/作者/编号/分区/精品等筛选与排序）、文章阅读、评分赞踩、收藏、评论与回复、浏览历史、季刊与征稿、频道帖子与回复、作者主页、关于页、检索与分页。
- 投稿：标题/摘要/分区/身份/关键词/原文链接/论战目标/季刊应征，正文可直接填写或上传 PDF、DOCX、图片、TXT、MD；上传后解析预览；本地草稿自动保存与恢复；编辑后重新送审。
- 投稿上传：点击选择或把文件拖到投稿页面任意位置都可触发分片上传；上传中提交会得到明确提示，上传失败可重试。
- 账户：注册（邮箱验证码）、登录、找回密码、修改资料、修改邮箱、修改密码、身份管理（本尊/虚拟身份）、消息通知、收藏夹。
- 评论与频道回复：输入框固定在内容下方；提交时自动拦截不适宜发布的词语；作者可删除自己的评论/回复（删除主评论时会连同其回复一并移除）。
- 审核与通知：投稿、修改重投、举报提交后立即收到站内受理回执；审核/处理完成后再次收到结果通知。举报不处罚的结论表述为“暂不处罚，持续监控中”。站内消息始终发送，邮件提醒不是必需条件。
- 管理后台：仪表盘、审核队列（通过/退回/A 区降区）、文章管理（正文修改、分区、状态、质量、置顶、下载开关、论战开关、修订历史）、举报与申诉（目标内容预览与处置）、用户与身份、评分规则与版本历史、审计日志。
- 旧站 `.html` 地址（如 `/article.html?id=...`、`/admin/review.html`）由服务端中间件 301 到新路由。

旧站部分社交类页面（私信会话、关注/拉黑、旧身份主页）与部分管理页（旧角色管理、站内信、季刊编辑）在新界面中不再单独提供；其历史数据仍完整保留在 MySQL 对应表中，见 [数据兼容说明](DATA_COMPATIBILITY.md)。

## 数据与备份

数据库与上传目录是全部生产数据。升级或迁移前应同时备份 MySQL（含 `upload_sessions`）和 `SN_UPLOAD_DIR`。表结构与迁移说明见 [数据兼容说明](DATA_COMPATIBILITY.md)，生产部署见 [生产部署](DEPLOYMENT.md)。
