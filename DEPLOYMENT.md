# Super Nature 生产部署

> 服务器：腾讯云轻量应用服务器 `lhins-rc86ielo`（124.221.86.154）
> 域名：`https://www.supernaturelib.com/`
> 当前架构：Nuxt 3（Vue 3 SSR）+ MySQL 8.4.13，单进程监听 `127.0.0.1:3003`

旧版静态站（`/www/wwwroot/supernaturelib`）、独立 Node API（`/www/wwwroot/supernaturelib-api`，端口 3002）和 SQLite 已于 2027-01-01 从生产移除，备份保存在 `/root`。

## 生产布局

| 部分 | 位置 |
| --- | --- |
| 应用源码与构建 | `/www/wwwroot/supernature`（属主 `www:www`） |
| 服务进程 | systemd `supernature.service`，用户 `www`，监听 `127.0.0.1:3003` |
| 运行时环境变量 | `/www/supernature-data/app.env`（`root:www`，640，含数据库密码） |
| MySQL 8.4 | systemd `mysqld.service`，`127.0.0.1:3306`；库 `supernature`，用户 `sn_prod` |
| 上传文件 | `/www/supernature-data/uploads`（持久化，位于应用目录之外） |
| SES 配置 | `/www/supernature-data/email-config.json`（`www:www`，600） |
| ACME 验证目录 | `/www/supernature-data/acme`（certbot webroot） |
| Nginx 站点配置 | `/www/server/panel/vhost/nginx/supernaturelib.conf` |
| 访问日志 | `/www/wwwlogs/supernaturelib.log`、`/www/wwwlogs/supernaturelib.error.log` |
| Node | `/www/server/nodejs/v22.21.1/bin/node`（v22.21.1） |
| MySQL 调优配置 | `/etc/my.cnf.d/99-supernature.cnf`（缓冲池 128M、关闭 performance_schema、仅本机监听） |
| 完整备份 | `/root/supernature-vue-backup-20270101-205209`（仅 root 可读） |

Nginx 将 80 端口的 HTTP 请求 301 到 HTTPS；443 端口将全部请求（页面、`/_nuxt/` 静态资源、`/api/`）反向代理到 `127.0.0.1:3003`，并保留 Let's Encrypt 证书与 HTTP/2。`client_max_body_size` 为 30MB。

旧版 `html_www.supernaturelib.com.conf`、`supernaturelib-api.inc` 已从 Nginx 活动配置目录移除；宝塔面板 `site.db` 中旧站点与旧 Node 项目记录已清理。证书续期使用 webroot `/www/supernature-data/acme`，已通过 `certbot renew --dry-run`。

同一台服务器上的其它 Node 项目（端口 3000 的 `server`、端口 3001 的 `shadow_bling`）未改动。

## 账号与凭据

- 后台超级管理员账号：`u10086`，口令仍为旧站口令，读取 `/root/supernature-admin-password.txt`（600，仅 root）；不写入仓库。
- 前台测试账号句柄：`user10086`（用户 ID `u10086`，昵称“用户10086”），口令在 `/root/supernature-user10086-password.txt`（600，仅 root）。
- 密码哈希沿用旧站 scrypt 哈希，旧密码可直接登录；前台 Cookie `sn_sid`、后台 Cookie `sn_admin_sid` 均为 HttpOnly、Secure、SameSite=Lax。
- SES 凭据位于 `/www/supernature-data/email-config.json`，沿用旧站密钥与模板；不要将任何凭据提交到 Git。

## 常规更新

服务器上不保留 Git 工作区，直接从 GitHub 拉取 `main` 分支源码并构建。更新前先备份 MySQL 与上传目录。

```bash
set -euo pipefail
# 1) 备份
TS=$(date +%Y%m%d-%H%M%S)
mysqldump --single-transaction --quick --routines --triggers --default-character-set=utf8mb4 \
  supernature | gzip > /root/supernature-db-$TS.sql.gz
tar czf /root/supernature-uploads-$TS.tar.gz -C /www/supernature-data uploads

# 2) 拉取并部署
cd /tmp
rm -rf /tmp/sn-vue-src /tmp/sn-vue.tar.gz
curl -fsSL --retry 3 --max-time 180 \
  https://codeload.github.com/shadowbling/super-nature-design/tar.gz/refs/heads/main \
  -o /tmp/sn-vue.tar.gz
mkdir -p /tmp/sn-vue-src
tar xzf /tmp/sn-vue.tar.gz -C /tmp/sn-vue-src --strip-components=1
rsync -a --delete --exclude node_modules --exclude .output --exclude .nuxt \
  /tmp/sn-vue-src/ /www/wwwroot/supernature/

# 3) 安装、构建、重启
cd /www/wwwroot/supernature
export PATH=/www/server/nodejs/v22.21.1/bin:$PATH
npm ci --no-audit --no-fund
NODE_OPTIONS=--max-old-space-size=1024 npm run build
chown -R www:www /www/wwwroot/supernature
systemctl restart supernature
sleep 3
systemctl is-active supernature
curl -fsS http://127.0.0.1:3003/api/health
```

注意事项：

- `npm run build` 在 2GB 内存的实例上使用 `--max-old-space-size=1024`，当前约 20–30 秒完成，构建期间有短暂性能下降。
- 不要用空的 `.env` 或 `.data/` 覆盖生产；生产环境变量与数据都在 `/www/supernature-data`。
- 修改环境变量后需 `systemctl restart supernature`。
- 请勿在宝塔面板中重新创建旧的 `www.supernaturelib.com` 静态站点或 `supernaturelib-api` Node 项目，否则可能重新生成旧 vhost 并造成冲突。Nginx 站点配置由本文件所述路径直接维护；修改后执行 `nginx -t && nginx -s reload`。
- 若需要无停机更新，可先在临时目录 `npm ci && npm run build`，再替换 `.output` 后重启；本项目的构建产物只依赖 Node 运行环境。

## 运行与排查

```bash
systemctl status supernature --no-pager
journalctl -u supernature -n 100 --no-pager
systemctl status mysqld --no-pager
tail -n 50 /www/wwwlogs/supernaturelib.error.log
mysql -uroot -e "SELECT COUNT(*) FROM supernature.articles;"
nginx -t && nginx -s reload
```

关键检查：

```bash
curl -fsS http://127.0.0.1:3003/api/health
curl -fsS https://www.supernaturelib.com/api/health
curl -sI 'https://www.supernaturelib.com/article.html?id=a1'   # 301 → /articles/a1
```

## 数据备份与恢复

需要备份的两份生产数据：

1. MySQL 数据库 `supernature`（`mysqldump --single-transaction ... supernature | gzip`）
2. `/www/supernature-data/uploads`（上传文件）与 `/www/supernature-data/email-config.json`

本次迁移的完整备份位于 `/root/supernature-vue-backup-20270101-205209`，包含：

- `supernature.db`：停写后的 SQLite 一致性快照（23 篇文章、16 个用户、integrity_check=ok）
- `old-static-and-bak.tar.gz`：旧静态站与旧静态备份
- `old-api-code.tar.gz`：旧 Node API 代码（不含其 var 数据，var 数据单独保存）
- `var-extra/`：旧上传目录、SES 配置与日志
- `mysql-after-cutover.sql.gz`：迁移后的 MySQL 逻辑备份
- `config/`：旧 Nginx 配置、旧 Node 启动脚本、Let's Encrypt renewal 配置快照
- `site.db.before-panel-cleanup`：清理宝塔旧站点记录前的面板数据库

回滚到旧架构时，需要同时恢复旧代码、旧 `var/`、旧 Nginx 配置与旧 Node 启动脚本；这些都在上述备份中。恢复后务必重新检查 `nginx -t` 与旧 API 端口 3002。请勿直接删除 `/root` 下的备份目录。

## 上传与文件

- 上传接口 `POST /api/files/init`、`PUT /api/files/:id/chunk?index=N`、`POST /api/files/:id/complete`；每片 4MiB，上限 25MiB。
- 分片先写入 `SN_UPLOAD_DIR/.tmp/<uploadId>/`，合并后按 `年/月/随机文件名` 写入 `SN_UPLOAD_DIR`，记录写入 `files` 表；`upload_sessions` 为新增表。
- 生产已验证完整链路：用户 `user10086` 登录（旧哈希）→ 分片上传 → MySQL `files` 记录 → 属主读取原文 → 未登录访问返回 403；临时测试记录与文件随后已删除，`files` 表当前为 0 行。
- 上传文件不直接由 Nginx 暴露，统一通过 `/api/files/:id/raw` 鉴权读取。

## 邮件

注册验证码、找回密码与审核通知使用腾讯云 SES；凭据与模板配置已从旧 `var/email-config.json` 复制到 `/www/supernature-data/email-config.json`。生产环境不会返回本地开发用的验证码。若邮件发送异常，请查看 `journalctl -u supernature` 中的 SES 错误并检查策略、模板状态与频率限制。

## 内容审核与通知

- 文章评论与频道回复在服务端统一做敏感词检查（内置常见脏话、侮辱与露骨内容词表，匹配时忽略空格、标点、全半角及零宽字符）；命中后返回 422，不写入数据库。若需追加站点自定义词，在 `/www/supernature-data/app.env` 增加逗号分隔的 `SN_MODERATION_EXTRA_WORDS=...` 并重启 `supernature` 服务。
- 评论/回复作者可在页面直接删除自己的内容；管理员也可通过 `DELETE /api/comments/:id` 删除。主评论被删除时会级联软删除其回复，并同步修正文章或频道的评论计数。
- 举报提交与举报处理结果、投稿与修改重投、审核结果、申诉处理结果均写入 `notifications` 表（站内消息），举报提交与处理通知和对应业务写入处于同一事务。站内消息是必需渠道，邮件通知为可选渠道。
- 管理后台举报处置中的“暂不处罚，持续监控中”在数据库仍记录为 `reports.status='dismissed'`（保留旧数据兼容），页面展示为中文状态，同时写入 `resolution='暂不处罚，持续监控中'` 与审计记录。
- 频道回复输入框位于帖子正文下方的页面内，不使用弹窗；全站 `SnModal` 弹窗只能通过右上角关闭按钮或弹窗内的取消/关闭按钮关闭，点击遮罩与按 Esc 不会关闭。

## 本地回滚验证

本地旧架构工作树与数据位于 `D:\My\AI\知网三幻神`，MySQL 开发实例在新 worktree 的 `.env` 中单独配置；这些都不影响生产。生产上新旧数据已分库：新应用只读写 MySQL，服务器上不再存在 SQLite 文件。
