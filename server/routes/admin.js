'use strict';

const { db, nowIso, randomId, transaction } = require('../db');
const { AppError, sendJson, readJsonBody, optionalString, requireString } = require('../http');
const { requireAdmin, requirePermission, adminPermissions } = require('../auth');
const { buildSnapshot, currentRule, qualityFor, fmtDate, fmtDateTime, relativeTime, parseJson, articleUiStatus } = require('../domain');
const { adminJson } = require('./auth');

function addAudit(admin, action, targetType, targetId, targetLabel, before, after, basis, req) {
  db.prepare(`INSERT INTO audit_logs(actor_type, actor_id, actor_name, actor_role, action, target_type, target_id, target_label,
      before_json, after_json, basis, ip, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    'admin', admin.id, admin.display_name, admin.role_name, action, targetType, targetId, targetLabel,
    before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after), basis || null,
    req?.ip || null, nowIso()
  );
}
function notify(userId, kind, title, body, link) {
  if (!userId) return;
  db.prepare(`INSERT INTO notifications(id, user_id, kind, title, body, link, from_label, severity, created_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(randomId('n_', 8), userId, kind, title, body, link || null, '编辑部', 'info', nowIso());
}
function adminBootstrap(admin) {
  const queueRows = db.prepare(`SELECT a.*, i.name AS author_name, i.kind AS author_kind, u.id AS author_user_id
    FROM articles a JOIN identities i ON i.id=a.author_identity_id LEFT JOIN users u ON u.id=i.owner_id
    WHERE a.status='pending' AND a.deleted_at IS NULL ORDER BY a.created_at ASC`).all();
  const queue = queueRows.map((a) => {
    const tags = db.prepare('SELECT t.name FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=? ORDER BY at.position').all(a.id).map((x) => x.name);
    return {
      id: a.id, no: a.article_no, title: a.title, zone: a.zone, author: a.author_name || '佚名',
      authorUserId: a.author_user_id, kind: a.author_kind === 'virtual' ? '虚拟' : '本尊',
      time: relativeTime(a.created_at), createdAt: a.created_at, words: a.word_count, tags,
      abstract: a.abstract, status: '待审核'
    };
  });
  const users = db.prepare(`SELECT u.*, (SELECT COUNT(*) FROM identities i WHERE i.owner_id=u.id AND i.deleted_at IS NULL) AS identity_count
    FROM users u WHERE u.deleted_at IS NULL ORDER BY u.joined_at ASC`).all().map((u) => ({
      id: u.id, name: u.nickname, handle: u.handle, role: u.role_label || '作者', identities: u.identity_count,
      works: Number(u.works_base || 0) + db.prepare(`SELECT COUNT(*) AS n FROM article_authors aa JOIN identities i ON i.id=aa.identity_id JOIN articles a ON a.id=aa.article_id AND a.deleted_at IS NULL WHERE i.owner_id=? AND aa.status='accepted'`).get(u.id).n,
      status: u.status === 'muted' ? '限流' : u.status === 'banned' ? '封禁' : '正常',
      joined: fmtDate(u.joined_at), last: u.last_login_at ? fmtDateTime(u.last_login_at) : '—', email: u.email, phone: u.phone
    }));
  const reports = db.prepare('SELECT * FROM reports ORDER BY created_at DESC').all().map((r) => ({
    id: r.id, target: r.target_label_snapshot || r.target_id, targetId: r.target_id, targetType: r.target_type,
    type: r.reason_code, reporter: r.reporter_label_snapshot || '用户', reason: r.reason_text || '',
    time: fmtDateTime(r.created_at).slice(5, 16), status: r.status === 'open' ? '待处理' : r.status === 'assigned' ? '处理中' : r.status === 'resolved' ? '已处理' : '已关闭',
    priority: r.priority || '中', assignee: r.assignee_admin_id
  }));
  const appeals = db.prepare(`SELECT ap.*, u.nickname AS user_name FROM appeals ap LEFT JOIN users u ON u.id=ap.user_id ORDER BY ap.created_at DESC`).all().map((a) => ({
    id: a.id, user: a.user_name || '用户', target: a.target_label_snapshot || a.target_id, targetId: a.target_id,
    reason: a.reason, time: fmtDateTime(a.created_at).slice(5, 16),
    status: a.status === 'open' ? '待复核' : a.status === 'reviewing' ? '处理中' : a.status === 'accepted' ? '已通过' : '已维持'
  }));
  const audit = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200').all().map((l) => ({
    id: 'L-' + l.id, time: fmtDateTime(l.created_at).slice(5, 16), actor: l.actor_name || l.actor_id || '系统',
    action: l.action, target: l.target_label || l.target_id || '', detail: l.basis || l.after_json || '',
    type: /拒绝|封禁|删除|失败|异常/.test(l.action) ? 'danger' : /审核通过|通过|恢复/.test(l.action) ? 'ok' : /预警|锁定|申诉/.test(l.action) ? 'warn' : 'default'
  }));
  const messages = db.prepare('SELECT * FROM announcements ORDER BY created_at DESC').all().map((m) => ({
    id: m.id, type: '公告', title: m.title, status: m.status === 'draft' ? '草稿' : m.status === 'withdrawn' ? '已撤回' : '已发布',
    date: fmtDateTime(m.published_at || m.created_at), reach: '—', author: m.sender_label || '编辑部',
    body: String(m.body || '').split(/\n{2,}/).filter(Boolean)
  }));
  const roles = db.prepare(`SELECT r.*, (SELECT COUNT(*) FROM admins a WHERE a.role_id=r.id) AS members FROM admin_roles r ORDER BY r.level`).all().map((r, i) => ({
    name: r.name, desc: r.description, members: r.members, color: ['accent','pine','indigo','gold','violet','ink'][i % 6]
  }));
  const admins = db.prepare(`SELECT a.*, r.name AS role_name, r.level AS role_level FROM admins a JOIN admin_roles r ON r.id=a.role_id ORDER BY r.level, a.display_name`).all().map((a) => ({
    id: a.id, name: a.display_name, role: a.role_name, level: a.role_level,
    status: a.status === 'active' ? '正常' : '禁用', email: a.email,
    since: fmtDate(a.created_at), lastLogin: a.last_login_at ? fmtDateTime(a.last_login_at) : '—'
  }));
  admins.push({ id: 'system', name: '系统', role: '审核模块', level: 0, status: '运行中', special: true, email: 'system@supernature.internal' });
  const loginRecords = db.prepare(`SELECT al.*, a.display_name FROM admin_login_records al LEFT JOIN admins a ON a.id=al.admin_id ORDER BY al.created_at DESC LIMIT 100`).all().map((l) => ({
    adminId: l.admin_id, name: l.display_name || l.username, time: fmtDateTime(l.created_at),
    ip: l.ip || '—', device: l.user_agent || '—', result: l.success ? '成功' : '失败'
  }));
  const pendingCount = db.prepare("SELECT COUNT(*) AS n FROM articles WHERE status='pending' AND deleted_at IS NULL").get().n;
  const today = new Date(); today.setUTCHours(today.getUTCHours() - 8); const day = today.toISOString().slice(0, 10);
  const todayCount = db.prepare("SELECT COUNT(*) AS n FROM articles WHERE created_at >= ? AND deleted_at IS NULL").get(day + 'T00:00:00.000Z').n;
  const openReports = db.prepare("SELECT COUNT(*) AS n FROM reports WHERE status IN ('open','assigned')").get().n;
  const activeUsers = db.prepare("SELECT COUNT(*) AS n FROM users WHERE status='active' AND deleted_at IS NULL").get().n;
  const allArticles = db.prepare(`SELECT a.*, i.name AS author_name, i.kind AS author_kind, i.avatar AS author_avatar,
      i.color AS author_color, i.owner_id AS author_owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id
      WHERE a.deleted_at IS NULL ORDER BY COALESCE(a.published_at,a.created_at) DESC`).all().map((a) => {
    const isSelf = a.author_kind === 'self';
    return {
      id: a.id, no: a.article_no, zone: a.zone, title: a.title, subtitle: a.subtitle, abstract: a.abstract,
      author: { id: isSelf ? a.author_owner_id : a.id, identityId: a.author_identity_id, name: a.author_name, kind: isSelf ? 'self' : 'virtual', avatar: a.author_avatar, color: a.author_color },
      up: Number(a.up_count) || 0, down: Number(a.down_count) || 0, views: Number(a.views) || 0,
      comments: Number(a.comment_count) || 0, date: fmtDate(a.published_at || a.created_at),
      status: articleUiStatus(a), statusKey: a.status, qualityState: a.quality_state, tags: [],
      dateAdded: a.created_at
    };
  });
  return {
    articles: allArticles,
    admins, roles, loginRecords, queue, reports, appeals, usersAdmin: users, audit, messages,
    metrics: { pending: pendingCount, today: todayCount, reports: openReports, active: activeUsers, pendingDelta: '—', todayDelta: '—', reportsDelta: '—', activeDelta: '—' },
    systemInfo: {
      uptime: '—', version: 'v4-api', status: '运行正常',
      lastUpdate: fmtDateTime(nowIso()), nextJob: '自动评分判定：每小时',
      modules: '审核队列 / 审计日志 / 评分判定 / 消息触达 / 季刊收稿'
    },
    systemUpdates: [
      { time: fmtDateTime(nowIso()), text: '后端 API 与 SQLite 数据库上线' }
    ],
    login: adminJson(admin),
    permissions: adminPermissions(admin)
  };
}

function register(router) {
  router.add('GET', '/api/admin/bootstrap', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    return sendJson(ctx.res, 200, { admin: adminJson(admin), data: adminBootstrap(admin) });
  });

  router.add('POST', '/api/admin/articles/:id/review', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    const body = await readJsonBody(ctx.req);
    const action = String(body.action || '');
    if (!['approve','reject','downgrade'].includes(action)) throw new AppError(422, 'validation_error', '审核动作不合法');
    requirePermission(admin, 'review.write');
    const row = db.prepare('SELECT * FROM articles WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!row) throw new AppError(404, 'article_not_found', '文章不存在');
    if (row.status !== 'pending') throw new AppError(422, 'invalid_status', '该文章当前不在待审核队列');
    const reason = optionalString(body.reason || body.note, '审核说明', 1000);
    const now = nowIso();
    const before = { status: row.status, zone: row.zone, quality: row.quality_state };
    let nextStatus = row.status, nextZone = row.zone, nextQuality = row.quality_state;
    let title, message;
    if (action === 'approve') {
      nextStatus = 'published';
      const q = qualityFor(row.up_count, row.down_count, currentRule(), row.featured_override);
      nextQuality = q.state;
      title = `你的文章《${row.title}》已通过审核`;
      message = `文章已在 ${row.zone} 区发布，现在可以被检索、阅读和引用。`;
    } else if (action === 'reject') {
      if (!reason) throw new AppError(422, 'reason_required', '打回文章必须填写原因');
      nextStatus = 'rejected';
      title = `你的文章《${row.title}》需要修改`;
      message = '审核未通过：' + reason + '。你可以在个人主页查看并在修改后重新投稿。';
    } else {
      if (row.zone !== 'A') throw new AppError(422, 'downgrade_only_a', '只有 A 区文章可以建议降区至 B 区');
      nextStatus = 'pending'; nextZone = 'B';
      title = `《${row.title}》建议降区至 B 区`;
      message = (reason ? reason + ' ' : '') + '编辑建议将文章改投 B 区；请修改说明后重新送审。';
    }
    transaction(() => {
      db.prepare(`UPDATE articles SET status=?, zone=?, quality_state=?, published_at=CASE WHEN ?='published' THEN COALESCE(published_at, ?) ELSE published_at END,
        last_reviewed_at=?, last_reviewed_by=?, review_note=?, updated_at=? WHERE id=?`).run(
        nextStatus, nextZone, nextQuality, nextStatus, now, now, admin.id, reason || null, now, row.id
      );
      const owner = db.prepare('SELECT i.owner_id FROM identities i WHERE i.id=?').get(row.author_identity_id);
      notify(owner?.owner_id, '审核', title, message, `article.html?id=${row.id}`);
      addAudit(admin, action === 'approve' ? '审核通过' : action === 'reject' ? '审核打回' : '建议降区', 'article', row.id, row.title, before,
        { status: nextStatus, zone: nextZone, quality: nextQuality, reason }, reason, ctx.req);
    });
    return sendJson(ctx.res, 200, { ok: true, articleId: row.id, status: nextStatus, zone: nextZone, quality: nextQuality });
  });
}

module.exports = { register, adminBootstrap };
