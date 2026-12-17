# Super Nature · 设计原型 v3

虚构设定文献库。第三版按照 2026-12-13 新版设计稿重做，前台 20 页 + 管理后台 10 页 + 评审索引，共 31 个页面。

## 在线评审

**主地址（GitHub Pages，稳定）：** https://shadowbling.github.io/super-nature-design/review.html

- 首页：https://shadowbling.github.io/super-nature-design/
- 管理后台：https://shadowbling.github.io/super-nature-design/admin/index.html
- 阅读页三种状态：
  - 读者（默认）：`/article.html?id=a1`
  - 访客（摘要 + 登录门）：`/article.html?id=a1&guest=1`
  - 作者（撤回 / 修改）：`/article.html?id=a1&owner=1`

GitHub 仓库（公开静态镜像）：https://github.com/shadowbling/super-nature-design

**临时备用地址：** https://9bddf2af8b5ffb.app.lhr.life/review.html

> 主地址由 GitHub Pages 提供，只要仓库和 Pages 不关闭就长期有效；临时备用地址由 localhost.run 提供，可能在隧道重连后变化。若主地址暂时打不开，可先用备用地址，或按文末“本地运行”启动。

## 页面清单

- 前台：首页、检索结果、文献库、文章阅读、投稿、频道、帖子详情、论战大厅、季刊主页、季刊详情、个人主页、身份主页、身份管理、关注与观众、私信、收藏夹、浏览历史、消息中心、设置、关于。
- 后台：仪表盘、审核队列、文章管理、用户与身份、举报与申诉、季刊管理、评分与规则、消息公告、审计日志、管理员与权限。
- 索引：`review.html` 汇总全部页面与三种阅读状态。

## 本轮反馈修改

1. **身份作品页**：个人主页的身份“查看作品”、身份卡、文章作者、文章行作者均跳转到 `identity.html?id=…`，汇总该身份的全部文章，而不是直接进某一篇文章。
2. **侧栏可点击**：个人主页右侧身份卡、最近动态均改为可点击链接。
3. **题材聚合**：文献库“题材”改为动态聚合（标题、摘要或 Tag 含该关键词即命中），支持 URL 带 `?tag=…`；文献库与检索页的分区、时间、身份、评分、收录筛选全部可点击生效。题材来自作者 Tag 与编辑推荐，不自动由搜索词生成。
4. **主页装饰**：个人主页新增封面主题 / 纹理与装饰按钮，支持松墨、朱砂、靛青、赭金、紫檀五套主题及档案格线、山形、星图三种纹理；个人主页增加徽章。
5. **关注、观众与私信**：新增 `connections.html`（关注者 / 观众、我的关注、关注/私信）与 `chat.html`（会话列表、消息气泡、发送消息）；文章页新增“谁赞过 / 谁踩过”用户列表，个人主页“累计获赞”可查看点赞用户。

## 设计系统

- **版式**：1240px 容器、28px 边距、12 栏桌面栅格；1024px / 720px 两个断点。
- **间距**：4px 基准的 8 级刻度（4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96），卡片、表格、表单复用同一套。
- **字体**：标题宋体体系、界面无衬线、编号与数据等宽；正文行高 1.72，阅读页 2.02，避免中文密集段落拥挤。
- **颜色**：纸张底色 `#f6f4ee`、墨色 `#191d1a`、朱红 `#b23a2b`，五个分区各有低饱和色；后台为浅灰工作台 + 深墨侧栏。
- **组件**：按钮、标签、状态、文章行、季刊封面、数据表、抽屉、弹窗、Toast 均在同一套 tokens 上扩展。

设计 token 见 `assets/css/tokens.css`；基础版式、组件、前台页面、后台页分别位于 `base.css` / `components.css` / `pages.css` / `admin.css`，跨页修正与反馈新增样式在 `polish.css` / `feedback.css`。

## 本地运行

无需安装依赖，Node.js 22.5+：

```bash
node server.js
```

访问 http://127.0.0.1:8890。端口可用 `PORT` 环境变量覆盖。

## 原型范围

- 所有文章、作者、身份、季刊、通知、后台工单均为虚构示例，集中在 `assets/js/data.js`。
- 登录、投稿、审核、点赞、收藏、举报等交互为前端模拟；刷新后重置。
- 当前版本用于设计评审，不连接后端；字段与页面结构已按新版设计稿预留，后续可接 API。

## 项目结构

```
index.html / search.html / library.html / article.html / publish.html
channel.html / channel-post.html / debate.html
journals.html / journal.html
profile.html / identities.html / favorites.html / history.html / mailbox.html / settings.html / about.html
admin/            管理后台 10 页
review.html       评审索引
assets/css/       tokens / base / layout / components / pages / admin / polish
assets/js/        data / ui / app / pages/* / admin
server.js         零依赖静态服务器
shots/            本轮设计验收截图
_old_20261213/    旧版归档（可删除）
```

## 旧版

上一版已归档到 `_old_20261213/`，未删除；确认不再需要后可直接删除该目录。
