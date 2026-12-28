# Super Nature · 虚构设定文献库

虚构设定文献库。第三版按照 2026-12-13 新版设计稿重做，前台 20 页 + 管理后台 11 页 + 评审索引，共 32 个页面；已接入真实 Node 后端与 SQLite 数据库。

## 在线访问

**正式站点：** https://www.supernaturelib.com/

- 首页：https://www.supernaturelib.com/
- 评审索引：https://www.supernaturelib.com/review.html
- 管理后台：https://www.supernaturelib.com/admin/ （独立登录入口）
- 阅读页三种状态：
  - 默认：未登录时显示访客预览，登录后显示完整读者视图
  - 访客（强制）：`/article.html?id=a1&guest=1`
  - 作者（撤回 / 修改，需登录）：`/article.html?id=a1&owner=1`

前台默认以未登录访客身份打开；演示登录账号为 `用户10086 / 123456`。退出登录状态会持久保存，可正常测试游客视图。

后台登录账号：`u10086`（超级管理员）。生产环境的管理员密码在首次建库时单独设置，不写入仓库；本地演示默认密码为 `123456`。后台每次新会话访问 `/admin/` 都需要登录，登录与审核操作都会写入登录记录与审计日志。

**GitHub Pages 镜像：** https://shadowbling.github.io/super-nature-design/review.html （无 Node API，自动退回本地演示数据）

GitHub 仓库：https://github.com/shadowbling/super-nature-design


> 正式站点部署在腾讯云轻量应用服务器，域名 `www.supernaturelib.com`（根域名 301 到 www），HTTPS 使用 Let's Encrypt 免费证书；GitHub Pages 作为镜像保留。

## 生产部署

- 前台目录：`/www/wwwroot/supernaturelib`（宝塔 HTML 项目 `www.supernaturelib.com`），只放网站静态文件，不混入工具、截图或旧项目。
- 后端目录：`/www/wwwroot/supernaturelib-api`（宝塔 Node 项目 `supernaturelib-api`，Node v22.21.1，启动命令 `node index.js`，端口 3002，运行用户 www，不对外放行端口）。
- 数据库与上传：`/www/wwwroot/supernaturelib-api/var/supernature.db` 与 `var/uploads/`；首次建库使用 `server/seed.js`，管理员密码通过 `SN_SEED_ADMIN_PASSWORD` 单独设置并保存在服务器的 `/root/supernature-admin-password.txt`（仅 root 可读）。
- Nginx：`/api/` 由 `/www/server/panel/vhost/nginx/supernaturelib-api.inc` 代理到 `127.0.0.1:3002`，并 include 进 HTML 项目站点配置和 `supernaturelib.conf`；调用方式仍为同源 `https://www.supernaturelib.com/api/*`。
- 已有 Node 项目 `shadow_bling`、`server` 未改动；端口 3000/3001 仍由原项目使用。
- 域名解析：`supernaturelib.com` 与 `www.supernaturelib.com` 的 A 记录指向服务器公网 IP；根域名统一跳转到 www。
- HTTPS：Let's Encrypt 证书，路径 `/etc/letsencrypt/live/www.supernaturelib.com/`，同时覆盖根域名与 www；HTTPS 下 Cookie 已启用 Secure / HttpOnly。
- 自动续期：`/etc/cron.d/supernaturelib-certbot` 每天 03:15 执行 `certbot renew`；续期部署钩子 `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh` 会重载 Nginx。
- 站点访问验证：首页、前台登录、文章页、评审索引、`/admin/` 与公网 `/api/health` 均已通过 HTTPS 验证；生产文件上传通过 40MB 的 Nginx 代理并写入 SQLite。

静态资源链接带 `?v=` 版本查询参数，避免浏览器长期缓存导致后台仍运行旧版脚本；发布新的 JS/CSS 后应更新页面上的版本号。

生产维护说明见 [DEPLOYMENT.md](DEPLOYMENT.md)。

## 页面清单

- 前台：首页、检索结果、文献库、文章阅读、投稿、频道、帖子详情、论战大厅、季刊主页、季刊详情、个人主页、身份主页、身份管理、关注与观众、私信、收藏夹、浏览历史、消息中心、设置、关于。
- 后台：仪表盘、审核队列、文章管理、用户与身份、举报与申诉、季刊管理、评分与规则、消息公告、审计日志、管理员与权限、管理员详情。
- 索引：`review.html` 汇总全部页面与三种阅读状态。

## 历史反馈记录

> 以下是设计阶段保留的反馈与修改记录；其中提到“本地数据层 / 前端模拟”的条目代表当时的静态原型状态，正式站点已改用真实 API 与数据库。

### 上一轮反馈修改

1. **身份作品页**：个人主页的身份“查看作品”、身份卡、文章作者、文章行作者均跳转到 `identity.html?id=…`，汇总该身份的全部文章，而不是直接进某一篇文章。
2. **侧栏可点击**：个人主页右侧身份卡、最近动态均改为可点击链接。
3. **题材聚合**：文献库“题材”改为动态聚合（标题、摘要或 Tag 含该关键词即命中），支持 URL 带 `?tag=…`；文献库与检索页的分区、时间、身份、评分、收录筛选全部可点击生效。题材来自作者 Tag 与编辑推荐，不自动由搜索词生成。
4. **主页装饰**：个人主页新增封面主题 / 纹理与装饰按钮，支持松墨、朱砂、靛青、赭金、紫檀五套主题及档案格线、山形、星图三种纹理；个人主页增加徽章。
5. **关注、观众与私信**：新增 `connections.html`（关注者 / 观众、我的关注、关注/私信）与 `chat.html`（会话列表、消息气泡、发送消息）；文章页新增“谁赞过 / 谁踩过”用户列表，个人主页“累计获赞”可查看点赞用户。

## 数据层说明

真实数据已迁移到 `server/` 的 SQLite 数据库；浏览器的 `assets/js/store.js` 现在负责 API 模式下的状态同步，并在无法连接 API 的静态镜像中作为 `localStorage` 回退。字段来源、迁移约束和本地回退层说明见 [数据兼容与迁移说明](DATA_COMPATIBILITY.md)。

### 本轮原型反馈修改（2026-12-28，历史记录）

1. 季刊页删除下方重复的“应征”深色入口，只保留主视觉区一个应征按钮。
2. 点击“应征本期季刊”打开稿件选择弹窗：可选择往期稿件应征，或点击“写一篇新稿”进入投稿页；应征结果写入本地数据层。
3. 频道评论区与文章评论区的赞、踩、回复、举报全部可点击：回复即时发布并做 AI 敏感词检测提示，评论数据写入本地数据层。
4. 点赞/点踩计数、收藏、订阅、关注现在统一经过 `assets/js/store.js` 持久化：文章阅读页收藏会进入收藏夹，取消收藏会在收藏夹消失；订阅作者会进入关注列表；关注/取关刷新后保持；关注列表只显示真正关注的人。
5. 文章阅读页浏览器标签标题改为文章标题（`文章标题 · Super Nature`）。
6. 阅读页关键词从右侧栏移到摘要下方，按“摘要 → 关键词 → 正文”的文献结构排列。
7. 评论/回复不再显示“等待管理员审核”，改为发布后即时展示；真实 AI 审核与人工复核边界仍待接入（当前为前端敏感词提示）。
8. 投稿页当时只做到提交确认；**现已接入真实文件上传、数据库入库与后台审核**。
9. 身份编辑、身份删除、身份新建和文章署名变化已接入真实 API；注册用户的身份与资料刷新后保持。
10. 保留 [数据兼容与迁移说明](DATA_COMPATIBILITY.md)，最新架构以后端说明为准。

### 上一轮反馈修改（2026-12-20，历史记录）

### 前台
1. 登录状态持久化：退出后跨页保持访客；默认访客访问，页头显示“登录”，账号相关页面显示登录门；文章页未登录显示访客预览。
2. 季刊页当期改为征稿中的 2027 春季刊，不再显示文章篇数与页数，改为“已接收 186 篇稿件审核中”；封面标注“征稿中 / 未出刊”。
3. 当期季刊截稿日期放在“本期主编”之后，使用高亮块显示。
4. 文献库新增知网式多条件高级检索：标题/关键词、作者、编号、分区、题材、时间、身份、评分、收录可同时生效。
5. 身份管理：编辑按钮打开预填的编辑弹窗；每条虚拟身份有可见的删除按钮（本尊不可删除）。
6. 投稿身份仅列出当前账号自己的身份，不再出现其他账号的本尊或虚拟身份。
7. 关注与观众列表：互关用户显示“已互关”。
8. 他人主页增加拉黑；私信页增加举报骚扰与拉黑。
9. 私信、系统消息、频道回复合并到同一个消息中心（`mailbox.html`），左侧一级菜单可展开二级菜单；`chat.html` 作为旧链接重定向保留。
10. 文章阅读页、用户主页、身份页、季刊详情、频道帖子等详情链接改为新标签打开；首页导航、季刊主页、论战大厅等主要页面保持当前页。

### 后台
1. 评分与规则：精品 / 预警 / 锁定阈值与最小票数可直接修改，试算与保存即时生效。
2. 消息公告：分类按钮可筛选；新建消息可保存；编辑已发消息真实生效；已发布公告增加撤回键与重新发送。
3. 管理员权限：新建角色改为人员调整，输入用户 ID 自动识别现有管理员等级；新账号会创建并可用初始密码登录后台。
4. 后台入口从前台页头、页脚、移动导航移除；只能直接访问 `/admin/`，所有后台页面先登录，登录写入记录。
5. 管理员权限页：超级管理员可查看全部管理员列表（含“系统”模块），可按名称 / ID 检索；详情页展示审计日志与登录记录，系统模块展示运行时间、更新记录与现状。
6. 举报与申诉：处理弹窗增加删除内容、隐藏、禁言、撤销处罚、解除限流等实际动作选择。
7. 审核队列：“降区至 B”只对 A 区文章显示。
8. 仪表盘导航链出 404 已修复，侧栏“仪表盘”指向 `admin/index.html`。

## 设计系统

- **版式**：1240px 容器、28px 边距、12 栏桌面栅格；1024px / 720px 两个断点。
- **间距**：4px 基准的 8 级刻度（4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96），卡片、表格、表单复用同一套。
- **字体**：标题宋体体系、界面无衬线、编号与数据等宽；正文行高 1.72，阅读页 2.02，避免中文密集段落拥挤。
- **颜色**：纸张底色 `#f6f4ee`、墨色 `#191d1a`、朱红 `#b23a2b`，五个分区各有低饱和色；后台为浅灰工作台 + 深墨侧栏。
- **组件**：按钮、标签、状态、文章行、季刊封面、数据表、抽屉、弹窗、Toast 均在同一套 tokens 上扩展。

设计 token 见 `assets/css/tokens.css`；基础版式、组件、前台页面、后台页分别位于 `base.css` / `components.css` / `pages.css` / `admin.css`，跨页修正与反馈新增样式在 `polish.css` / `feedback.css`。

## 后端与数据库

真实后端代码在 `server/`，使用 Node.js 内置 `node:sqlite`，无第三方依赖。数据库结构、已实现 API、管理员种子账号和部署注意事项见 [server/README.md](server/README.md)。

已接入的核心链路：注册 / 登录 / 退出 / 修改密码、用户资料与身份、真实投稿（文件上传 + DOCX 文本抽取 + 待审核状态；勾选季刊应征的文章过审后才进入季刊评审）、文章审核（后台真实登录与通过 / 打回 / 降区）、评论与回复、点赞点踩、收藏、关注、拉黑、浏览历史、季刊应征与后台期目/审稿、站内通知、私信、频道发帖与回复（频道页已支持发帖表单）、举报与用户申诉、管理员用户处置（警告 / 限流 / 封禁 / 身份冻结及到期恢复）、评分规则版本与文章状态重算、管理员角色调整、公告与站内信群发、管理员登录与审核审计日志。原型阶段的文章、用户、身份、季刊和通知已导入数据库。后台季刊管理现已支持新建期目、编辑简介/征稿要求/编者序、审核应征稿件（收录/不收录、一稿多录拦截）和发布通知；仍待补季刊文章拖拽排序、从已发布文章手动加入/移除以及部分账号/角色管理。

## 本地运行

无需安装依赖，Node.js 22.5+（需要 `node:sqlite`）。先启动 API，再启动静态站点：

```bash
node server/index.js   # API: http://127.0.0.1:3002
node server.js         # 静态站点: http://127.0.0.1:8890，并代理 /api
```

访问 http://127.0.0.1:8890。端口可用 `PORT` / `SN_PORT` 环境变量覆盖。首次启动 API 会从 `server/seed-data.json` 自动建库并导入初始化数据。

> GitHub Pages 镜像没有 Node API，会自动退回浏览器本地演示模式；`var/` 下的数据库和上传文件不提交到仓库。

## 原型范围

- 初始文章、作者、身份、季刊、通知等为虚构示例，可导入真实数据库；真实注册用户的投稿、评论、身份、收藏与关系数据由后端保存。
- 已接入的交互通过 `/api/*` 写入 SQLite；只有 GitHub Pages / 离线镜像退回 `assets/js/data.js` + localStorage 的演示模式。
- 设计稿中的部分后台子模块（用户处置、举报工单流转、季刊编辑、公告模板、评分参数版本等）已建表，接口与界面仍在继续迁移。

## 项目结构

```
index.html / search.html / library.html / article.html / publish.html
channel.html / channel-post.html / debate.html
journals.html / journal.html
profile.html / identities.html / favorites.html / history.html / mailbox.html / settings.html / about.html
admin/            管理后台 10 页
review.html       评审索引
assets/css/       tokens / base / layout / components / pages / admin / polish
assets/js/        data / api / admin-api / store / ui / app / pages/* / admin
server/           真实 API、SQLite schema、seed 与管理员接口
var/              SQLite 数据库与上传文件（运行时生成，已 gitignore）
server.js         零依赖静态服务器 + /api 开发代理
shots/            本轮设计验收截图
_old_20261213/    旧版归档（可删除）
```

## 旧版

上一版已归档到 `_old_20261213/`，未删除；确认不再需要后可直接删除该目录。

