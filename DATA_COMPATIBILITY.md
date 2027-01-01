# 数据兼容说明

本版本用 MySQL 替换旧站 SQLite，数据库结构与旧站 `server/schema.sql` 保持一一对应，所有旧数据原样迁移。

## 表结构

- 共 47 张表：旧站 46 张业务表 + 新表 `upload_sessions`（分片上传会话）。
- 主键、ID 前缀、唯一约束、外键约束与旧结构一致；字符集统一为 `utf8mb4`。
- 旧库以 TEXT/VARCHAR 保存的 ISO 时间字符串继续用字符串保存，不做时区换算，读写行为与旧站一致。
- JSON 字段（如 `articles.body_json`、审计前后快照等）保存为 LONGTEXT 文本，由应用序列化/反序列化。
- 枚举值仍为旧站使用的字符串（如 `published`、`pending`、`rejected`、`withdrawn`）。

## 迁移

`scripts/migrate-legacy.mjs` 从旧 SQLite 只读复制到 MySQL：

1. 读取旧库所有表的列与行，按列名写入同名 MySQL 表；
2. 批量插入（每批 100 行）；
3. 复制旧上传目录（`--old-uploads`）到 `SN_UPLOAD_DIR`；
4. 逐表比对源库与目标库行数，不一致即报错退出。

迁移不会改写旧 SQLite 文件。旧库与旧上传目录应保留到上线验证完成之后。

## 兼容内容

- 用户、管理员密码哈希（scrypt）直接沿用，旧账号无需重置密码；
- 现有会话表结构沿用，但上线后建议让用户重新登录；
- 文章编号、身份、评论、点赞、收藏、关注、举报、申诉、评分规则版本等数据均保留；
- 旧文件记录中的 `stored_path` 与迁移后的上传目录结构一致，原文件可继续通过 `/api/files/:id/raw` 读取。

## 行为差异

- 上传改为浏览器分片上传（4 MiB/片，上限 25 MiB），最终仍写入 `files` 与对应的年/月目录，`files` 表结构未变。
- 旧站部分功能不提供新界面或新 API：私信会话（`conversations`、`conversation_members`、`messages`）、关注/拉黑（`follows`、`blocks`）、旧身份主页、旧管理后台的角色管理、站内信、季刊编辑。相关历史表数据仍在库中，未被删除。
- 文章正文块类型沿用旧格式：`p`、`h2`、`quote`、`image`、`pdf`、`fig`，新版渲染器全部支持。
- 原静态站 `.html` 链接由服务端 301 跳转到对应新路由，外部链接与搜索引擎旧收录不会直接 404。

## 管理后台

管理员账号沿用旧 `admins`/`admin_roles` 表。后台登录 Cookie 为 `sn_admin_sid`，与前台 `sn_sid` 分离。生产管理员口令沿用旧站保存的口令文件，不写入代码仓库。

## 本次生产迁移记录（2027-01-01）

- 旧 SQLite 停写后用 `.backup` 生成一致性快照，`PRAGMA integrity_check` 结果为 `ok`。
- 迁移 613 行、46 张旧表；目标库包含 `upload_sessions` 共 47 张表。迁移脚本逐表比对行数通过（`MIGRATION_OK`）。
- 迁移时文章 23 篇、用户 16 个；旧上传目录为空，`files` 表 0 行。上线后以完整分片上传链路做了临时文件写入并已清理，生产 `files` 表恢复为 0 行。
- 迁移后已删除生产上的旧静态站、旧 Node API、旧 SQLite 文件、旧 Nginx include 与宝塔旧站点/Node 项目记录；其余两个无关 Node 项目未改动。
- 旧库、旧上传目录、旧代码、旧配置及迁移后的 MySQL 备份均保存在 `/root/supernature-vue-backup-20270101-205209`。
