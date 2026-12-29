'use strict';

const { db, nowIso, randomId, transaction } = require('../db');
const { AppError, requireString, optionalString, sendJson, readJsonBody } = require('../http');
const { requireUser, requireWriter, currentUser } = require('../auth');
const { buildSnapshot, fmtDateTime, fmtShortDate, parseJson } = require('../domain');

function register(router) {
  router.add('GET', '/api/notifications', async (ctx) => {
    const user = requireUser(ctx.req);
    const snap = buildSnapshot(user);
    return sendJson(ctx.res, 200, { items: snap.notifications });
  });

  router.add('POST', '/api/notifications/:id/read', async (ctx) => {
    const user = requireUser(ctx.req);
    const row = db.prepare('SELECT * FROM notifications WHERE id=? AND user_id=?').get(ctx.params.id, user.id);
    if (!row) throw new AppError(404, 'notification_not_found', '消息不存在');
    db.prepare('UPDATE notifications SET read_at=? WHERE id=?').run(nowIso(), row.id);
    return sendJson(ctx.res, 200, { ok: true });
  });

  router.add('POST', '/api/notifications/read-all', async (ctx) => {
    const user = requireUser(ctx.req);
    db.prepare('UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL').run(nowIso(), user.id);
    return sendJson(ctx.res, 200, { ok: true });
  });

  router.add('GET', '/api/announcements', async (ctx) => {
    const rows = db.prepare("SELECT * FROM announcements WHERE status='published' ORDER BY published_at DESC").all();
    return sendJson(ctx.res, 200, {
      items: rows.map((r) => ({
        id: r.id, title: r.title, body: r.body, sender: r.sender_label, publishedAt: r.published_at
      }))
    });
  });

  router.add('GET', '/api/conversations', async (ctx) => {
    const user = requireUser(ctx.req);
    const snap = buildSnapshot(user);
    return sendJson(ctx.res, 200, { items: snap.conversations });
  });

  router.add('POST', '/api/conversations/:userId/messages', async (ctx) => {
    const user = requireWriter(ctx.req);
    const body = await readJsonBody(ctx.req);
    const recipientId = ctx.params.userId;
    if (recipientId === user.id) throw new AppError(422, 'cannot_message_self', '不能给自己发送私信');
    const recipient = db.prepare("SELECT id, privacy_json FROM users WHERE id=? AND deleted_at IS NULL AND status NOT IN ('banned','deleted')").get(recipientId);
    if (!recipient) throw new AppError(404, 'user_not_found', '用户不存在');
    if (parseJson(recipient.privacy_json, {}).allow_dm === false) throw new AppError(403, 'dm_disabled', '对方已关闭私信接收');
    const blocked = db.prepare('SELECT 1 FROM blocks WHERE user_id=? AND blocked_user_id=?').get(recipientId, user.id);
    if (blocked) throw new AppError(403, 'blocked', '对方已设置不能接收你的私信');
    const senderBlocked = db.prepare('SELECT 1 FROM blocks WHERE user_id=? AND blocked_user_id=?').get(user.id, recipientId);
    if (senderBlocked) throw new AppError(403, 'blocked', '你已拉黑对方，无法发送私信');
    const text = requireString(body.body ?? body.text, '私信内容', 1, 5000);
    const now = nowIso();
    const result = transaction(() => {
      let conv = db.prepare(`SELECT c.* FROM conversations c
        JOIN conversation_members a ON a.conversation_id=c.id AND a.user_id=?
        JOIN conversation_members b ON b.conversation_id=c.id AND b.user_id=?
        WHERE c.kind='dm' LIMIT 1`).get(user.id, recipientId);
      if (!conv) {
        const cid = randomId('conv_', 8);
        db.prepare('INSERT INTO conversations(id, kind, created_at, updated_at) VALUES(?,?,?,?)').run(cid, 'dm', now, now);
        db.prepare('INSERT INTO conversation_members(conversation_id,user_id,last_read_at,created_at) VALUES(?,?,?,?)').run(cid, user.id, now, now);
        db.prepare('INSERT INTO conversation_members(conversation_id,user_id,last_read_at,created_at) VALUES(?,?,?,?)').run(cid, recipientId, null, now);
        conv = db.prepare('SELECT * FROM conversations WHERE id=?').get(cid);
      }
      const mid = randomId('m_', 8);
      db.prepare('INSERT INTO messages(id, conversation_id, sender_id, body, created_at, status) VALUES(?,?,?,?,?,?)').run(mid, conv.id, user.id, text, now, 'sent');
      db.prepare('UPDATE conversations SET updated_at=? WHERE id=?').run(now, conv.id);
      db.prepare('UPDATE conversation_members SET last_read_at=? WHERE conversation_id=? AND user_id=?').run(now, conv.id, user.id);
      return db.prepare('SELECT * FROM messages WHERE id=?').get(mid);
    });
    return sendJson(ctx.res, 201, { message: { id: result.id, conversationId: result.conversation_id, senderId: result.sender_id, body: result.body, createdAt: result.created_at } });
  });

  router.add('POST', '/api/conversations/:id/read', async (ctx) => {
    const user = requireUser(ctx.req);
    const member = db.prepare('SELECT * FROM conversation_members WHERE conversation_id=? AND user_id=?').get(ctx.params.id, user.id);
    if (!member) throw new AppError(404, 'conversation_not_found', '会话不存在');
    db.prepare('UPDATE conversation_members SET last_read_at=? WHERE conversation_id=? AND user_id=?').run(nowIso(), ctx.params.id, user.id);
    return sendJson(ctx.res, 200, { ok: true });
  });

  router.add('POST', '/api/reports', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const targetType = String(body.targetType || '').trim();
    if (!['article','comment','post','user','message','identity','journal'].includes(targetType)) throw new AppError(422, 'validation_error', '举报对象类型不合法');
    const targetId = requireString(body.targetId, '举报对象', 1, 200);
    const reason = optionalString(body.reasonCode || body.reason, '举报理由', 80) || '其他';
    const detail = optionalString(body.reasonText || body.detail, '补充说明', 1000);
    let label = targetId;
    if (targetType === 'article') {
      const row = db.prepare('SELECT title FROM articles WHERE id=?').get(targetId);
      if (!row) throw new AppError(404, 'target_not_found', '举报的文章不存在');
      label = row.title;
    } else if (targetType === 'comment') {
      const row = db.prepare('SELECT content FROM comments WHERE id=?').get(targetId);
      if (!row) throw new AppError(404, 'target_not_found', '举报的评论不存在');
      label = row.content.slice(0, 80);
    } else if (targetType === 'post') {
      const row = db.prepare('SELECT title FROM posts WHERE id=?').get(targetId);
      if (!row) throw new AppError(404, 'target_not_found', '举报的帖子不存在');
      label = row.title;
    } else if (targetType === 'user') {
      const row = db.prepare('SELECT nickname FROM users WHERE id=?').get(targetId);
      if (!row) throw new AppError(404, 'target_not_found', '举报的用户不存在');
      label = row.nickname;
    } else if (targetType === 'message') {
      const row = db.prepare('SELECT body FROM messages WHERE id=?').get(targetId);
      if (!row) throw new AppError(404, 'target_not_found', '举报的私信不存在');
      label = row.body.slice(0, 80);
    }
    const now = nowIso();
    const id = randomId('R-', 8).toUpperCase();
    db.prepare(`INSERT INTO reports(id, target_type, target_id, target_label_snapshot, reporter_user_id, reporter_label_snapshot,
        reason_code, reason_text, evidence_url, status, priority, snapshot_json, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      id, targetType, targetId, label, user.id, user.nickname, reason, detail, optionalString(body.evidenceUrl, '证据链接', 1000) || null,
      'open', '中', JSON.stringify({ label }), now, now
    );
    return sendJson(ctx.res, 201, { reportId: id });
  });

  router.add('POST', '/api/appeals', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const targetType = String(body.targetType || 'user').trim();
    if (!['article','comment','post','message','identity','user'].includes(targetType)) throw new AppError(422, 'validation_error', '申诉对象类型不合法');
    const targetId = requireString(body.targetId || user.id, '申诉对象', 1, 200);
    const reason = requireString(body.reason, '申诉理由', 8, 2000);
    let sanctionId = optionalString(body.sanctionId, '处罚编号', 120) || null;
    if (sanctionId) {
      const sanction = db.prepare('SELECT id FROM sanctions WHERE id=? AND user_id=?').get(sanctionId, user.id);
      if (!sanction) throw new AppError(422, 'invalid_sanction', '处罚记录不存在或不属于当前账号');
    } else if (targetType === 'user' && targetId === user.id) {
      const active = db.prepare(`SELECT id FROM sanctions WHERE user_id=? AND status='active'
          AND type IN ('mute','ban','freeze_identity','warn') AND (permanent=1 OR end_at IS NULL OR end_at > ?)
          ORDER BY created_at DESC LIMIT 1`).get(user.id, nowIso());
      sanctionId = active ? active.id : null;
    }
    let label = targetId;
    try {
      if (targetType === 'article') label = db.prepare('SELECT title FROM articles WHERE id=?').get(targetId)?.title || label;
      else if (targetType === 'comment') label = (db.prepare('SELECT content FROM comments WHERE id=?').get(targetId)?.content || label).slice(0, 80);
      else if (targetType === 'post') label = db.prepare('SELECT title FROM posts WHERE id=?').get(targetId)?.title || label;
      else if (targetType === 'user') label = db.prepare('SELECT nickname FROM users WHERE id=?').get(targetId)?.nickname || label;
      else if (targetType === 'message') label = (db.prepare('SELECT body FROM messages WHERE id=?').get(targetId)?.body || label).slice(0, 80);
      else if (targetType === 'identity') label = db.prepare('SELECT name FROM identities WHERE id=?').get(targetId)?.name || label;
    } catch (error) { /* fall back to raw target id */ }
    const now = nowIso();
    const id = randomId('AP-', 6).toUpperCase();
    db.prepare(`INSERT INTO appeals(id, user_id, sanction_id, target_type, target_id, target_label_snapshot, reason, evidence_url,
        status, rule_version, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      id, user.id, sanctionId, targetType, targetId, label, reason,
      optionalString(body.evidenceUrl, '证据链接', 1000) || null, 'open', null, now, now
    );
    return sendJson(ctx.res, 201, { appealId: id });
  });
}

module.exports = { register };
