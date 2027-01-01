# Super Nature 生产部署与维护

> 服务器：腾讯云轻量应用服务器 `lhins-rc86ielo`（124.221.86.154）
> 域名：`https://www.supernaturelib.com/`
> 面板：宝塔面板 11.0 专业版

## 拓扑

| 部分 | 位置 | 说明 |
| --- | --- | --- |
| 前台静态站点 | `/www/wwwroot/supernaturelib` | 宝塔 **网站 → HTML项目** `www.supernaturelib.com` |
| 后端 API | `/www/wwwroot/supernaturelib-api` | 宝塔 **网站 → Node项目** `supernaturelib-api`，端口 `3002`，运行用户 `www`，启动命令 `node index.js` |
| Node 版本 | `/www/server/nodejs/v22.21.1/bin/node` | `node:sqlite` 可用（会打印 experimental warning，属于正常） |
| 数据库 | `/www/wwwroot/supernaturelib-api/var/supernature.db` | SQLite WAL；结构由 `server/schema.sql` 自动建表 |
| 上传文件 | `/www/wwwroot/supernaturelib-api/var/uploads/` | 通过 `/api/files/:id/raw` 鉴权读取 |
| API 反代 | `/www/server/panel/vhost/nginx/supernaturelib-api.inc` | 由同域名 `/api/` 转发到 `127.0.0.1:3002`，上限 40MB |
| API 日志 | `/www/wwwlogs/supernature-api.log`、宝塔 Node 项目日志 | |
| 现有旧项目 | `shadow_bling`、`server` | 未修改，继续占用 3000 / 3001 |
| 邮件推送 | 腾讯云 SES（`ap-hongkong`） | 发信域名 `mail.supernaturelib.com`，发件地址 `Super Nature <no-reply@mail.supernaturelib.com>`；凭据位于 `/www/wwwroot/supernaturelib-api/var/email-config.json` |

Nginx 的 `supernaturelib-api.inc` 被 include 到：

- `/www/server/panel/vhost/nginx/supernaturelib.conf`（站点 HTTPS 配置）
- `/www/server/panel/vhost/nginx/html_www.supernaturelib.com.conf`（宝塔 HTML 项目 HTTP 配置）

**不要在宝塔里重新生成或覆盖这两个站点配置**，否则 `/api/` include 可能丢失；重新保存后检查 `nginx -t` 和站点的 API 健康检查。

## 管理员密码

- 管理员账号：`u10086`（超级管理员），其余 seed 管理员账号也可用同一初始管理员密码。
- 首次建库时通过环境变量 `SN_SEED_ADMIN_PASSWORD` 写入，生产值保存在 `/root/supernature-admin-password.txt`（600 权限，仅 root 可读），不在 Git 仓库中。
- 2026-12-29 已将前台测试账号（ID `u10086`，昵称 `用户10086`）的密码改为随机值并清除旧会话；新密码保存在 `/root/supernature-user10086-password.txt`（600，仅 root 可读），旧的默认密码已失效。
- 修改密码（在后台代码目录执行）：

```bash
node admin-password.js u10086 '新的强密码'
```

- 前台页面与静态脚本不再展示演示账号凭据。如需保留测试账号，请使用独立强密码并完成邮箱验证；上线后可在 **设置 → 安全 → 更新密码** 修改个人密码（修改后其他设备会话失效）。
- 管理员登录使用独立 Cookie `sn_admin_sid`，与前台登录隔离。

## 更新与重启

1. 本地修改后 `git push origin main`。
2. 在服务器拉取新版本代码；如果只更新后端文件，替换 `/www/wwwroot/supernaturelib-api` 内对应文件，保留 `var/` 数据目录（不要用空目录覆盖）。不要把 `README.md`、`DEPLOYMENT.md`、`DATA_COMPATIBILITY.md`、`tools/` 或 `server/` 复制到前台 HTML 根目录；如果生产根目录里已有这些文档，应删除（尤其不要让部署文档可被公网访问）。
3. 在宝塔 **Node项目 → supernaturelib-api → 设置/重启** 重启服务。
4. 检查：

```bash
curl -fsS http://127.0.0.1:3002/api/health
curl -fsSK https://www.supernaturelib.com/api/health
/www/server/nginx/sbin/nginx -t
```

如只更新前台静态文件，把新页面与 `assets/`、`admin/` 复制到 `/www/wwwroot/supernaturelib`，保留 `.well-known`，并确认文件属主为 `www:www`。页面引用静态资源时带有 `?v=20270101r21` 版本查询参数；更新 JS/CSS 后请同步更新这些版本号，避免用户浏览器使用旧缓存。

后端启动时会执行幂等结构迁移：为 `articles` 增加 `manual_quality_state`，为 `article_references` 增加 `target_version_no`；旧引用会按目标文章当时的最高修订号补齐。升级前仍应备份 `var/`，并确认新版本重启后的 `/api/health` 与数据库表结构。

## 邮件服务（腾讯云 SES）

- 腾讯云 SES 已激活，发信域名 `mail.supernaturelib.com` 已验证；DNS 记录位于 DNSPod 的 `supernaturelib.com` 区域，包括 `mail` 的 MX / SPF、`_dmarc.mail` 的 DMARC 与 `qcloudhk2048._domainkey.mail` 的 DKIM。
- 全部场景邮件模板已审核通过并写入生产配置；应用通过 SES API（TC3-HMAC-SHA256 签名）发送，不依赖第三方 npm 包。该腾讯云账号为个人新账号，SES SMTP 权限不可用，因此项目不使用 SMTP。
- 当前已审核模板：验证码 `247334`、账号安全 `247338`、文章审核 `247339`、举报处理 `247340`、申诉复核 `247341`、社区管理 `247342`、季刊评审 `247343`。早期通用通知模板 `247335` 因场景和变量过宽被驳回，不再使用。
- 关键通知邮件覆盖账号安全、文章审核、举报与申诉、社区处置、季刊评审；仅向验证过的安全邮箱发送，换绑邮箱时同时通知原邮箱，发送失败不回滚业务。评论 / 回复、联合投稿邀请、评分预警、公告和每周摘要不发邮件。SES 对同一地址存在频率限制，通知为尽力而为发送，失败日志前缀为 `key notification email failed:`。
- API 凭据使用单独的 CAM 子账号 `supernature-ses`（仅 SES 权限）；凭据只写入 `var/email-config.json`，权限 `600`、属主 `www:www`，不得提交到 Git。
- 部署后检查：用真实邮箱走一次注册验证码、找回密码，以及一次账号安全或文章审核通知；若发信失败，查看 API 日志中的 `verification email failed` / `key notification email failed:` 与 SES 模板审核状态。

## 数据备份

数据库和上传文件都在 `/www/wwwroot/supernaturelib-api/var/`。生产有用户数据后，更新代码前先停 Node 项目或先备份。SQLite 使用 WAL，建议停止写入后整体复制：

先在宝塔 **Node项目** 中停止 `supernaturelib-api`，再执行备份：

```bash
cd /www/wwwroot/supernaturelib-api
cp -a var /root/supernature-backup-$(date +%Y%m%d-%H%M%S)
```

之后在宝塔里启动 Node 项目。恢复时把备份的 `var/` 放回原目录并重启 Node 项目。

## 种子数据与重新初始化

`server/seed.js` 只在空库时自动导入。**在已有用户数据后运行 seed 前请确认这是否是你要的**；不要在生产直接删除 `var/supernature.db`，除非确定需要重新初始化。重新初始化时必须先设置新的 `SN_SEED_ADMIN_PASSWORD`。

## 已知边界

- 目前文章、用户、身份、评论、点赞、收藏、关注、季刊应征/期目与审稿、私信、通知、举报与申诉、用户处罚（警告 / 限流 / 封禁 / 身份冻结）、公告群发、评分规则版本与管理员审核（通过 / 打回 / A 区降区）已写入 SQLite。
- 关注名单、主页隐私 / 拉黑访问保护、公开收藏夹与分组、管理员角色权限矩阵、自定义角色与管理员改密/重置、拉黑后首页/搜索过滤、季刊折叠或提示配置、拉黑互动拦截与后台拉黑关系管理、联合投稿邀请与接受流程、审计日志检索与超级管理员 CSV / JSON 导出、后台用户强制下线 / 绑定信息修改 / 异常账号标记、主页装饰跨设备同步、账号数据导出与注销、重复账号合并均已接入；邮箱验证、邮箱找回密码与关键业务通知邮件已接入。
- 设计稿中的手机 / 短信验证、AI 审核与源文件水印等尚未实现；相关表结构和 API 预留位后续继续补齐。源文件下载已按作者的下载开关在阅读页提供。
- 评分锁定文章对普通读者隐藏，作者仍可查看和修改后重新送审；锁定不再保留原文“72 小时自动窗口”的文案承诺。
- 部分历史导入文章目前缺少正文（`body_json` 为空），阅读页会显示摘要与“尚未提供正文内容”提示，后台审核也会显示同样提示；不再用通用模板正文填充。后续如从旧库补录正文，需按内容确认后再入库。
- 设置页已接入邮件通知开关（审核 / 季刊 / 社区）、正文字号与衬线偏好、浏览历史记录开关与私信接收开关。
- 禁止/限流状态：封禁会立即清除用户会话；限流期间仍可登录、阅读、收藏、举报，但不能投稿、评论、发帖、发私信或应征季刊。身份冻结由 `sanctions.type=freeze_identity` 支持。
- 管理员密码可通过 `admin-password.js` 修改；前台用户可在设置页修改自己的密码。

## 本地开发

```bash
node server/index.js   # 3002
node server.js         # 8890，代理 /api
```

本地数据库在仓库 `var/`，已被 `.gitignore` 忽略；生产数据不在仓库中。`server/README.md` 有完整 API 与数据表说明。
