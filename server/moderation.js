'use strict';

// Shared moderation helpers: sanctions, content removal/restoration and user status.
const { db, nowIso, randomId } = require('./db');

const SANCTION_TYPES = ['mute', 'ban', 'freeze_identity', 'warn'];

function getUser(userId) {
  return db.prepare('SELECT * FROM users WHERE id=? AND deleted_at IS NULL').get(userId) || null;
}

function getTargetUserId(targetType, targetId) {
  try {
    if (!targetId) return null;
    if (targetType === 'user') {
      const u = db.prepare('SELECT id FROM users WHERE id=? AND deleted_at IS NULL').get(targetId);
      return u ? u.id : null;
    }
    if (targetType === 'article') {
      const row = db.prepare(`SELECT i.owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=?`).get(targetId);
      return row ? row.owner_id : null;
    }
    if (targetType === 'comment') {
      const row = db.prepare('SELECT author_user_id, author_identity_id FROM comments WHERE id=?').get(targetId);
      if (!row) return null;
      if (row.author_user_id) return row.author_user_id;
      const ident = row.author_identity_id ? db.prepare('SELECT owner_id FROM identities WHERE id=?').get(row.author_identity_id) : null;
      return ident ? ident.owner_id : null;
    }
    if (targetType === 'post') {
      const row = db.prepare('SELECT author_user_id FROM posts WHERE id=?').get(targetId);
      return row ? row.author_user_id : null;
    }
    if (targetType === 'message') {
      const row = db.prepare('SELECT sender_id FROM messages WHERE id=?').get(targetId);
      return row ? row.sender_id : null;
    }
    if (targetType === 'identity') {
      const row = db.prepare('SELECT owner_id FROM identities WHERE id=?').get(targetId);
      return row ? row.owner_id : null;
    }
    if (targetType === 'journal') return null;
  } catch (error) { console.error('getTargetUserId failed', error.message); }
  return null;
}

function contentOwnerFor(targetType, targetId) {
  if (targetType === 'article') {
    return db.prepare(`SELECT i.owner_id, a.title AS label FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=?`).get(targetId) || null;
  }
  if (targetType === 'comment') {
    return db.prepare('SELECT author_user_id AS owner_id, content AS label FROM comments WHERE id=?').get(targetId) || null;
  }
  if (targetType === 'post') {
    return db.prepare('SELECT author_user_id AS owner_id, title AS label FROM posts WHERE id=?').get(targetId) || null;
  }
  if (targetType === 'message') {
    return db.prepare('SELECT sender_id AS owner_id, body AS label FROM messages WHERE id=?').get(targetId) || null;
  }
  return null;
}

// Returns { affected, targetUserId, label } and never throws for missing prototype seed targets.
function applyContentAction(targetType, targetId, action, meta) {
  const now = nowIso();
  const note = (meta && meta.note) || null;
  if (!targetId) return { affected: false, targetUserId: null };
  if (targetType === 'article') {
    const row = db.prepare(`SELECT a.id, a.title, i.owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=?`).get(targetId);
    if (!row) return { affected: false, targetUserId: null };
    if (action === 'delete') {
      db.prepare(`UPDATE articles SET status='deleted', deleted_at=?, updated_at=?, review_note=COALESCE(?, review_note) WHERE id=?`).run(now, now, note, row.id);
    } else if (action === 'hide') {
      db.prepare(`UPDATE articles SET status='hidden', updated_at=?, review_note=COALESCE(?, review_note) WHERE id=?`).run(now, note, row.id);
    }
    return { affected: true, targetUserId: row.owner_id, label: row.title };
  }
  if (targetType === 'comment') {
    const row = db.prepare('SELECT id, content, author_user_id, author_identity_id FROM comments WHERE id=?').get(targetId);
    if (!row) return { affected: false, targetUserId: null };
    if (action === 'delete') {
      db.prepare(`UPDATE comments SET status='deleted', deleted_at=?, updated_at=? WHERE id=?`).run(now, now, row.id);
    } else {
      db.prepare(`UPDATE comments SET status='folded', updated_at=? WHERE id=?`).run(now, row.id);
    }
    let owner = row.author_user_id;
    if (!owner && row.author_identity_id) {
      const ident = db.prepare('SELECT owner_id FROM identities WHERE id=?').get(row.author_identity_id);
      owner = ident ? ident.owner_id : null;
    }
    return { affected: true, targetUserId: owner, label: row.content.slice(0, 120) };
  }
  if (targetType === 'post') {
    const row = db.prepare('SELECT id, title, author_user_id FROM posts WHERE id=?').get(targetId);
    if (!row) return { affected: false, targetUserId: null };
    if (action === 'delete') {
      db.prepare(`UPDATE posts SET status='deleted', deleted_at=?, updated_at=? WHERE id=?`).run(now, now, row.id);
    } else {
      db.prepare(`UPDATE posts SET status='hidden', updated_at=? WHERE id=?`).run(now, row.id);
    }
    return { affected: true, targetUserId: row.author_user_id, label: row.title };
  }
  if (targetType === 'message') {
    const row = db.prepare('SELECT id, sender_id, body FROM messages WHERE id=?').get(targetId);
    if (!row) return { affected: false, targetUserId: null };
    db.prepare(`UPDATE messages SET status='deleted', deleted_at=? WHERE id=?`).run(now, row.id);
    return { affected: true, targetUserId: row.sender_id, label: row.body.slice(0, 120) };
  }
  if (targetType === 'identity') {
    const row = db.prepare('SELECT id, owner_id, name FROM identities WHERE id=?').get(targetId);
    if (!row) return { affected: false, targetUserId: null };
    if (action === 'delete') db.prepare('UPDATE identities SET deleted_at=?, updated_at=? WHERE id=?').run(now, now, row.id);
    else db.prepare('UPDATE identities SET frozen_at=?, updated_at=? WHERE id=?').run(now, now, row.id);
    return { affected: true, targetUserId: row.owner_id, label: row.name };
  }
  return { affected: false, targetUserId: null };
}

function restoreContent(targetType, targetId) {
  const now = nowIso();
  if (!targetId) return false;
  if (targetType === 'article') {
    const row = db.prepare('SELECT id, status FROM articles WHERE id=?').get(targetId);
    if (!row) return false;
    db.prepare(`UPDATE articles SET status='published', deleted_at=NULL, published_at=COALESCE(published_at, ?), updated_at=? WHERE id=?`).run(now, now, row.id);
    return true;
  }
  if (targetType === 'comment') {
    const row = db.prepare('SELECT id FROM comments WHERE id=?').get(targetId);
    if (!row) return false;
    db.prepare(`UPDATE comments SET status='visible', deleted_at=NULL, updated_at=? WHERE id=?`).run(now, row.id);
    return true;
  }
  if (targetType === 'post') {
    const row = db.prepare('SELECT id FROM posts WHERE id=?').get(targetId);
    if (!row) return false;
    db.prepare(`UPDATE posts SET status='published', deleted_at=NULL, updated_at=? WHERE id=?`).run(now, row.id);
    return true;
  }
  if (targetType === 'message') {
    const row = db.prepare('SELECT id FROM messages WHERE id=?').get(targetId);
    if (!row) return false;
    db.prepare(`UPDATE messages SET status='sent', deleted_at=NULL WHERE id=?`).run(row.id);
    return true;
  }
  if (targetType === 'identity') {
    const row = db.prepare('SELECT id FROM identities WHERE id=?').get(targetId);
    if (!row) return false;
    db.prepare('UPDATE identities SET frozen_at=NULL, updated_at=? WHERE id=?').run(now, row.id);
    return true;
  }
  return false;
}

function recomputeUserStatus(userId) {
  const user = db.prepare('SELECT id, status, deleted_at FROM users WHERE id=?').get(userId);
  if (!user || user.deleted_at) return user ? user.status : null;
  const now = nowIso();
  const active = db.prepare(`SELECT type FROM sanctions WHERE user_id=? AND status='active'
      AND type IN ('ban','mute') AND (permanent=1 OR end_at IS NULL OR end_at > ?)`).all(userId, now);
  const next = active.some((s) => s.type === 'ban') ? 'banned' : active.some((s) => s.type === 'mute') ? 'muted' : 'active';
  if (next !== user.status) db.prepare('UPDATE users SET status=?, updated_at=? WHERE id=?').run(next, now, userId);
  return next;
}

function expireSanctionsForUser(userId) {
  const now = nowIso();
  const due = db.prepare(`SELECT id FROM sanctions WHERE user_id=? AND status='active' AND permanent=0
      AND end_at IS NOT NULL AND end_at <= ?`).all(userId, now);
  if (!due.length) return false;
  for (const row of due) {
    db.prepare(`UPDATE sanctions SET status='expired', updated_at=? WHERE id=? AND status='active'`).run(now, row.id);
  }
  recomputeUserStatus(userId);
  return true;
}

function issueSanction(adminId, userId, opts) {
  const user = getUser(userId);
  if (!user) {
    const error = new Error('用户不存在');
    error.statusCode = 404;
    throw error;
  }
  const type = String(opts && opts.type || '');
  if (!SANCTION_TYPES.includes(type)) {
    const error = new Error('处罚类型不合法');
    error.statusCode = 422;
    throw error;
  }
  const now = nowIso();
  const permanent = !!(opts && opts.permanent);
  const endAt = permanent ? null : (opts && opts.endAt) || null;
  if (type === 'mute' && !permanent && !endAt) {
    const error = new Error('限时禁言必须填写结束时间');
    error.statusCode = 422;
    throw error;
  }
  if (type === 'freeze_identity' && !opts.targetId) {
    const error = new Error('冻结身份必须指定身份 ID');
    error.statusCode = 422;
    throw error;
  }
  if (type === 'freeze_identity') {
    const identity = db.prepare('SELECT id FROM identities WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(opts.targetId, userId);
    if (!identity) {
      const error = new Error('要冻结的身份不存在');
      error.statusCode = 404;
      throw error;
    }
  }
  const id = randomId('S-', 8).toUpperCase();
  db.prepare(`INSERT INTO sanctions(id, user_id, type, scope, target_id, reason, start_at, end_at, permanent, hide_history,
      issued_by_admin_id, status, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    id, userId, type, opts.scope || (type === 'freeze_identity' ? 'identity' : 'global'), opts.targetId || null,
    opts.reason || '管理员处置', now, endAt, permanent ? 1 : 0, opts.hideHistory ? 1 : 0, adminId, 'active', now, now
  );
  if (type === 'ban') {
    db.prepare('UPDATE users SET status=?, updated_at=? WHERE id=?').run('banned', now, userId);
    db.prepare('DELETE FROM user_sessions WHERE user_id=?').run(userId);
  } else if (type === 'mute') {
    db.prepare(`UPDATE users SET status='muted', updated_at=? WHERE id=? AND status <> 'banned'`).run(now, userId);
  } else if (type === 'freeze_identity') {
    if (!opts.targetId) {
      const error = new Error('冻结身份必须指定身份 ID');
      error.statusCode = 422;
      throw error;
    }
    db.prepare('UPDATE identities SET frozen_at=?, updated_at=? WHERE id=? AND owner_id=?').run(now, now, opts.targetId, userId);
  }
  return db.prepare('SELECT * FROM sanctions WHERE id=?').get(id);
}

function revokeSanction(adminId, sanctionId, reason) {
  const row = db.prepare('SELECT * FROM sanctions WHERE id=?').get(sanctionId);
  if (!row) {
    const error = new Error('处罚记录不存在');
    error.statusCode = 404;
    throw error;
  }
  const now = nowIso();
  if (row.status === 'active') {
    db.prepare(`UPDATE sanctions SET status='revoked', revoked_at=?, revoked_by_admin_id=?, updated_at=? WHERE id=?`).run(now, adminId, now, row.id);
  }
  if (row.type === 'freeze_identity' && row.target_id) {
    db.prepare('UPDATE identities SET frozen_at=NULL, updated_at=? WHERE id=?').run(now, row.target_id);
  }
  recomputeUserStatus(row.user_id);
  return db.prepare('SELECT * FROM sanctions WHERE id=?').get(row.id);
}

function activeSanctions(userId) {
  return db.prepare(`SELECT * FROM sanctions WHERE user_id=? AND status='active' AND (permanent=1 OR end_at IS NULL OR end_at > ?)
      ORDER BY created_at DESC, id DESC`).all(userId, nowIso());
}

module.exports = {
  SANCTION_TYPES,
  getTargetUserId,
  contentOwnerFor,
  applyContentAction,
  restoreContent,
  recomputeUserStatus,
  expireSanctionsForUser,
  issueSanction,
  revokeSanction,
  activeSanctions
};
