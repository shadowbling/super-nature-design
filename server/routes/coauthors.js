'use strict';

const { db, nowIso, randomId, transaction } = require('../db');
const { AppError, requireString, optionalString, sendJson, readJsonBody } = require('../http');
const { requireUser, requireWriter } = require('../auth');

const INVITE_TTL_DAYS = 7;
const INVITE_TTL_MS = INVITE_TTL_DAYS * 24 * 60 * 60 * 1000;
const MAX_COAUTHORS = 8;

function articleStatusLabel(status) {
  const labels = { published: '已发布', pending: '待审核', rejected: '已退回', withdrawn: '已撤回', hidden: '已隐藏', draft: '草稿', deleted: '已删除' };
  return labels[status] || status || '未知';
}

function inviteExpiresAt(createdAt) {
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) ? new Date(t + INVITE_TTL_MS).toISOString() : null;
}

function notifyUser(userId, { title, body, link }) {
  if (!userId) return;
  db.prepare(`INSERT INTO notifications(id, user_id, kind, title, body, link, from_label, severity, created_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(randomId('n_', 8), userId, '联合', title, body, link || null, '联合投稿', 'info', nowIso());
}

function expireStaleInvitations() {
  const now = new Date();
  const cutoff = new Date(now.getTime() - INVITE_TTL_MS).toISOString();
  const rows = db.prepare(`SELECT aa.article_id, aa.identity_id, aa.created_at, aa.invited_by_user_id, a.title, i.name AS identity_name
    FROM article_authors aa JOIN articles a ON a.id=aa.article_id JOIN identities i ON i.id=aa.identity_id
    WHERE aa.role='coauthor' AND aa.status='invited' AND aa.created_at < ?`).all(cutoff);
  if (!rows.length) return 0;
  const stamp = nowIso();
  transaction(() => {
    for (const row of rows) {
      db.prepare('DELETE FROM article_authors WHERE article_id=? AND identity_id=?').run(row.article_id, row.identity_id);
      if (row.invited_by_user_id) {
        notifyUser(row.invited_by_user_id, {
          title: `联合投稿邀请已过期：《${row.title}》`,
          body: `身份「${row.identity_name}」的联合投稿邀请已超过 ${INVITE_TTL_DAYS} 天未被接受，邀请已自动失效。`,
          link: `article.html?id=${row.article_id}`
        });
      }
    }
  });
  return rows.length;
}

function articleForCoauthors(articleId) {
  return db.prepare(`SELECT a.id, a.title, a.status, a.author_identity_id,
      i.owner_id AS primary_owner_id, i.name AS primary_identity_name
    FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=? AND a.deleted_at IS NULL`).get(articleId) || null;
}

function canManageCoauthors(userId, article) {
  if (!article) return false;
  if (article.primary_owner_id === userId) return true;
  return !!db.prepare(`SELECT 1 FROM article_authors aa JOIN identities i ON i.id=aa.identity_id
    WHERE aa.article_id=? AND aa.status='accepted' AND i.owner_id=?`).get(article.id, userId);
}

function register(router) {
  expireStaleInvitations();

  router.add('POST', '/api/articles/:id/coauthors', async (ctx) => {
    const user = requireWriter(ctx.req);
    const article = articleForCoauthors(ctx.params.id);
    if (!article) throw new AppError(404, 'article_not_found', '文章不存在');
    if (!canManageCoauthors(user.id, article)) throw new AppError(403, 'forbidden', '只有文章作者可以邀请联合投稿身份');
    const body = await readJsonBody(ctx.req);
    const identityId = requireString(body.identityId, '被邀请身份', 1, 100);
    const contribution = optionalString(body.contribution, '贡献说明', 300) || '';
    const identity = db.prepare('SELECT * FROM identities WHERE id=? AND deleted_at IS NULL').get(identityId);
    if (!identity) throw new AppError(422, 'invalid_identity', '被邀请的身份不存在');
    if (identity.id === article.author_identity_id) throw new AppError(422, 'cannot_invite_primary', '不能把主投稿身份再加为联合作者');
    if (identity.frozen_at) throw new AppError(403, 'identity_frozen', '该身份已被冻结，暂不能接受联合投稿');
    if (identity.owner_id !== user.id) {
      const blocked = db.prepare(`SELECT 1 FROM blocks WHERE (user_id=? AND blocked_user_id=?) OR (user_id=? AND blocked_user_id=?)`)
        .get(user.id, identity.owner_id, identity.owner_id, user.id);
      if (blocked) throw new AppError(403, 'blocked', '由于拉黑关系，无法发送联合投稿邀请');
    }
    expireStaleInvitations();
    const existing = db.prepare('SELECT * FROM article_authors WHERE article_id=? AND identity_id=?').get(article.id, identity.id);
    if (existing && existing.status === 'accepted') {
      return sendJson(ctx.res, 200, {
        ok: true, status: 'accepted', already: true,
        invitation: { articleId: article.id, identityId: identity.id, status: 'accepted', contribution: existing.contribution || '', expiresAt: null }
      });
    }
    if (existing && existing.status === 'invited') {
      if (contribution) db.prepare('UPDATE article_authors SET contribution=?, updated_at=? WHERE article_id=? AND identity_id=?').run(contribution, nowIso(), article.id, identity.id);
      return sendJson(ctx.res, 200, {
        ok: true, status: 'invited', already: true,
        invitation: { articleId: article.id, identityId: identity.id, status: 'invited', contribution: contribution || existing.contribution || '', expiresAt: inviteExpiresAt(existing.created_at) }
      });
    }
    const activeCount = db.prepare(`SELECT COUNT(*) AS n FROM article_authors WHERE article_id=? AND role='coauthor' AND status IN ('invited','accepted')`).get(article.id).n;
    if (activeCount >= MAX_COAUTHORS) throw new AppError(422, 'coauthor_limit', `每篇文章最多可以有 ${MAX_COAUTHORS} 位联合作者`);
    const sameOwner = identity.owner_id === user.id;
    const status = sameOwner ? 'accepted' : 'invited';
    const now = nowIso();
    if (existing) {
      db.prepare(`UPDATE article_authors SET role='coauthor', status=?, contribution=?, invited_by_user_id=?, created_at=?, updated_at=?
        WHERE article_id=? AND identity_id=?`).run(status, contribution, user.id, now, now, article.id, identity.id);
    } else {
      db.prepare(`INSERT INTO article_authors(article_id, identity_id, role, status, contribution, invited_by_user_id, created_at, updated_at)
        VALUES(?,?,?,?,?,?,?,?)`).run(article.id, identity.id, 'coauthor', status, contribution, user.id, now, now);
    }
    if (status === 'invited') {
      notifyUser(identity.owner_id, {
        title: `收到联合投稿邀请：《${article.title}》`,
        body: `${user.nickname} 邀请你以身份「${identity.name}」参与联合投稿。请在 ${INVITE_TTL_DAYS} 天内到身份管理页面接受或拒绝。`,
        link: 'identities.html#coauthor-invites'
      });
    }
    return sendJson(ctx.res, 201, {
      ok: true, status, already: false,
      invitation: { articleId: article.id, identityId: identity.id, status, contribution, expiresAt: status === 'invited' ? inviteExpiresAt(now) : null }
    });
  });

  router.add('GET', '/api/me/coauthor-invitations', async (ctx) => {
    const user = requireUser(ctx.req);
    expireStaleInvitations();
    const pending = db.prepare(`SELECT aa.article_id, aa.identity_id, aa.contribution, aa.created_at, aa.invited_by_user_id,
        a.title, a.status AS article_status, i.name AS identity_name, u.nickname AS inviter_name
      FROM article_authors aa JOIN articles a ON a.id=aa.article_id AND a.deleted_at IS NULL
      JOIN identities i ON i.id=aa.identity_id AND i.deleted_at IS NULL
      LEFT JOIN users u ON u.id=aa.invited_by_user_id
      WHERE i.owner_id=? AND aa.role='coauthor' AND aa.status='invited'
      ORDER BY aa.created_at DESC`).all(user.id);
    const acceptedRows = db.prepare(`SELECT aa.article_id, aa.identity_id, aa.contribution, aa.updated_at,
        a.title, a.status AS article_status, i.name AS identity_name
      FROM article_authors aa JOIN articles a ON a.id=aa.article_id AND a.deleted_at IS NULL
      JOIN identities i ON i.id=aa.identity_id
      WHERE i.owner_id=? AND aa.role='coauthor' AND aa.status='accepted'
      ORDER BY aa.updated_at DESC`).all(user.id);
    const accepted = acceptedRows.map((row) => {
      const participants = db.prepare(`SELECT i.name, aa.role, aa.contribution
        FROM article_authors aa JOIN identities i ON i.id=aa.identity_id
        WHERE aa.article_id=? AND aa.status='accepted'
        ORDER BY CASE aa.role WHEN 'primary' THEN 0 ELSE 1 END, aa.created_at`).all(row.article_id);
      return {
        articleId: row.article_id, title: row.title, articleStatus: articleStatusLabel(row.article_status),
        identityId: row.identity_id, identityName: row.identity_name, contribution: row.contribution || '',
        acceptedAt: row.updated_at, participants
      };
    });
    return sendJson(ctx.res, 200, {
      pending: pending.map((row) => ({
        articleId: row.article_id, title: row.title, articleStatus: articleStatusLabel(row.article_status),
        identityId: row.identity_id, identityName: row.identity_name,
        inviterName: row.inviter_name || '文章作者', contribution: row.contribution || '',
        createdAt: row.created_at, expiresAt: inviteExpiresAt(row.created_at)
      })),
      accepted
    });
  });

  router.add('POST', '/api/me/coauthor-invitations/:articleId/:identityId/:action', async (ctx) => {
    const action = String(ctx.params.action || '');
    if (!['accept','decline'].includes(action)) throw new AppError(422, 'validation_error', '邀请操作不合法');
    const user = requireUser(ctx.req);
    expireStaleInvitations();
    const identity = db.prepare('SELECT * FROM identities WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(ctx.params.identityId, user.id);
    if (!identity) throw new AppError(404, 'identity_not_found', '身份不存在');
    const row = db.prepare(`SELECT aa.*, a.title, a.author_identity_id, i.owner_id AS primary_owner_id
      FROM article_authors aa JOIN articles a ON a.id=aa.article_id AND a.deleted_at IS NULL
      JOIN identities i ON i.id=a.author_identity_id
      WHERE aa.article_id=? AND aa.identity_id=? AND aa.role='coauthor' AND aa.status='invited'`).get(ctx.params.articleId, identity.id);
    if (!row) throw new AppError(404, 'invitation_not_found', '联合投稿邀请不存在或已过期');
    const now = nowIso();
    transaction(() => {
      db.prepare('UPDATE article_authors SET status=?, updated_at=? WHERE article_id=? AND identity_id=?').run(action === 'accept' ? 'accepted' : 'declined', now, row.article_id, identity.id);
      const recipients = new Set([row.invited_by_user_id, row.primary_owner_id].filter(Boolean));
      for (const recipient of recipients) {
        if (recipient === user.id) continue;
        notifyUser(recipient, {
          title: `${action === 'accept' ? '联合投稿邀请已接受' : '联合投稿邀请已拒绝'}：《${row.title}》`,
          body: `${identity.name} ${action === 'accept' ? '接受了' : '拒绝了'}联合投稿邀请。`,
          link: `article.html?id=${row.article_id}`
        });
      }
    });
    return sendJson(ctx.res, 200, { ok: true, status: action === 'accept' ? 'accepted' : 'declined', articleId: row.article_id, identityId: identity.id });
  });
}

module.exports = { register, expireStaleInvitations };
