'use strict';

const crypto = require('node:crypto');
const { db, nowIso, randomId, transaction } = require('../db');
const { AppError, requireString, optionalString, sendJson, readJsonBody } = require('../http');
const {
  requireUser, currentUser, verifyPassword, hashPassword, clearUserSession, sessionToken, USER_COOKIE
} = require('../auth');
const { buildSnapshot, fmtDate, parseJson, currentRule, qualityFor, relativeTime } = require('../domain');

const COLORS = ['c1','c2','c3','c4','c5','c6','c7','c8','c9'];
const PROFILE_THEMES = ['forest','vermilion','indigo','gold','violet'];
const PROFILE_PATTERNS = ['grid','ridge','stars'];

function cleanColor(value, fallback = 'c1') {
  return COLORS.includes(value) ? value : fallback;
}
function userPublicSummary(row) {
  return {
    id: row.id, name: row.nickname, handle: row.handle, avatar: row.avatar || String(row.nickname).slice(0, 1),
    color: row.color || 'c1', role: row.role_label || '读者', bio: row.bio || '', joined: fmtDate(row.joined_at)
  };
}
function uniqueNickname(nickname, exceptId) {
  const row = db.prepare('SELECT id FROM users WHERE lower(nickname)=lower(?) AND id<>?').get(nickname, exceptId || '');
  if (row) throw new AppError(409, 'nickname_taken', '昵称已被使用');
}
function ownIdentity(userId, identityId) {
  const row = db.prepare('SELECT * FROM identities WHERE id=? AND deleted_at IS NULL').get(identityId);
  if (!row) throw new AppError(404, 'identity_not_found', '身份不存在');
  if (row.owner_id !== userId) throw new AppError(403, 'forbidden', '不能操作其他用户的身份');
  return row;
}
function assertProfileAccess(targetId, viewer) {
  const snap = buildSnapshot(viewer);
  const target = snap.users[targetId];
  if (!target) throw new AppError(404, 'user_not_found', '用户不存在');
  const targetRow = db.prepare('SELECT privacy_json FROM users WHERE id=?').get(targetId);
  const privacy = parseJson(targetRow && targetRow.privacy_json, {});
  const self = !!viewer && viewer.id === targetId;
  if (!self) {
    if (viewer) {
      const blockedByTarget = db.prepare('SELECT 1 FROM blocks WHERE user_id=? AND blocked_user_id=?').get(targetId, viewer.id);
      const targetBlocked = db.prepare('SELECT 1 FROM blocks WHERE user_id=? AND blocked_user_id=?').get(viewer.id, targetId);
      if (blockedByTarget || targetBlocked) throw new AppError(403, 'blocked_profile', '因为隐私设置，无法查看该主页');
    }
    if (privacy.hide_profile) throw new AppError(403, 'private_profile', '该主页已设置为私密');
  }
  return { snap, target, privacy, self };
}

function buildUserActivity(targetUser, snap, viewer) {
  const self = !!viewer && viewer.id === targetUser.id;
  const visibleArticles = new Map(snap.articles.map((a) => [a.id, a]));
  const items = [];
  const add = (at, type, text, href) => {
    if (!at) return;
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return;
    items.push({ at, type, text, href, time: relativeTime(at) });
  };
  const articleHref = (article) => {
    if (self && article.statusKey !== 'published') return `manuscripts.html?id=${encodeURIComponent(article.id)}`;
    return `article.html?id=${encodeURIComponent(article.id)}`;
  };
  const owned = snap.articles.filter((a) => a.ownerUserId === targetUser.id);
  for (const article of owned) {
    add(article.createdAt, 'submission', `投稿《${article.title}》`, articleHref(article));
    if (article.statusKey === 'published') {
      add(article.publishedAt || article.updatedAt, 'published', `《${article.title}》通过审核并发表`, articleHref(article));
    } else if (article.statusKey === 'rejected') {
      add(article.reviewedAt || article.updatedAt, 'rejected', `《${article.title}》被退回修改`, articleHref(article));
    } else if (article.statusKey === 'hidden') {
      add(article.updatedAt, 'hidden', `《${article.title}》被下架`, articleHref(article));
    } else if (article.statusKey === 'withdrawn') {
      add(article.updatedAt, 'withdrawn', `撤回了《${article.title}》`, articleHref(article));
    } else if (article.statusKey === 'pending' && article.revision && article.revision.revisionCount > 1) {
      add(article.updatedAt, 'resubmitted', `修改并重新提交《${article.title}》`, articleHref(article));
    }
  }
  const commentRows = db.prepare(`SELECT c.id, c.scope_type, c.scope_id, c.created_at, a.title
      FROM comments c JOIN articles a ON a.id=c.scope_id
      WHERE c.scope_type='article' AND c.author_user_id=? AND c.status IN ('visible','folded')
      ORDER BY c.created_at DESC LIMIT 40`).all(targetUser.id);
  for (const row of commentRows) {
    const article = visibleArticles.get(row.scope_id);
    if (!article) continue;
    add(row.created_at, 'comment', `评论了《${article.title}》`, `article.html?id=${encodeURIComponent(article.id)}`);
  }
  const journalRows = db.prepare(`SELECT js.id, js.created_at, j.season, j.theme, a.id AS article_id
      FROM journal_submissions js JOIN journals j ON j.id=js.journal_id JOIN articles a ON a.id=js.article_id
      WHERE js.submitted_by_user_id=? AND j.deleted_at IS NULL ORDER BY js.created_at DESC LIMIT 30`).all(targetUser.id);
  for (const row of journalRows) {
    if (!visibleArticles.has(row.article_id)) continue;
    add(row.created_at, 'journal', `应征 ${row.season}「${row.theme}」`, 'journals.html');
  }
  return items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 8);
}

function identityJson(row) {
  return {
    id: row.id, name: row.name, kind: row.kind, owner: row.owner_id,
    role: row.kind === 'virtual' ? '虚拟身份' : '本尊', desc: row.bio || '', works: undefined,
    since: fmtDate(row.joined_at), color: row.color || 'c1', avatar: row.avatar || String(row.name).slice(0, 1)
  };
}

function buildAccountExport(userId) {
  const user = db.prepare(`SELECT id, handle, nickname, email, phone, avatar, color, bio, role_label, status,
      email_verified_at, phone_verified_at, privacy_json, settings_json, titles_json, joined_at, last_login_at, last_login_ip,
      created_at, updated_at, deleted_at
    FROM users WHERE id=?`).get(userId);
  if (!user) throw new AppError(404, 'user_not_found', '用户不存在');
  const map = (sql, args = []) => db.prepare(sql).all(...args).map((row) => {
    const out = {};
    for (const [k, v] of Object.entries(row)) {
      const key = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
      out[key] = v;
    }
    return out;
  });
  const articles = map(`SELECT a.id, a.article_no, a.zone, a.title, a.subtitle, a.abstract, a.body_text, a.body_json,
      a.status, a.quality_state, a.score, a.up_count, a.down_count, a.views, a.comment_count, a.published_at, a.created_at, a.updated_at,
      CASE WHEN a.author_identity_id IN (SELECT id FROM identities WHERE owner_id=?) THEN 'primary' ELSE 'coauthor' END AS my_role
    FROM articles a WHERE a.deleted_at IS NULL AND (
      a.author_identity_id IN (SELECT id FROM identities WHERE owner_id=?)
      OR EXISTS (SELECT 1 FROM article_authors aa JOIN identities i ON i.id=aa.identity_id
        WHERE aa.article_id=a.id AND aa.status='accepted' AND i.owner_id=?)
    ) ORDER BY a.created_at DESC`, [userId, userId, userId]).map((row) => ({ ...row, bodyJson: parseJson(row.bodyJson, null) }));
  return {
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    account: {
      id: user.id, handle: user.handle, nickname: user.nickname, email: user.email, phone: user.phone,
      avatar: user.avatar, color: user.color, bio: user.bio, roleLabel: user.role_label,
      status: user.status, emailVerifiedAt: user.email_verified_at, phoneVerifiedAt: user.phone_verified_at,
      privacy: parseJson(user.privacy_json, {}), settings: parseJson(user.settings_json, {}), titles: parseJson(user.titles_json, []),
      joinedAt: user.joined_at, lastLoginAt: user.last_login_at, lastLoginIp: user.last_login_ip,
      createdAt: user.created_at, updatedAt: user.updated_at
    },
    identities: map(`SELECT id, name, kind, bio, avatar, color, role_label, works_base, joined_at, frozen_at, deleted_at, deleted_alias, created_at, updated_at
      FROM identities WHERE owner_id=? ORDER BY joined_at ASC`, [userId]),
    articles,
    comments: map(`SELECT id, scope_type, scope_id, parent_id, content, like_count, dislike_count, status, created_at, updated_at
      FROM comments WHERE author_user_id=? AND status<>'deleted' ORDER BY created_at DESC`, [userId]),
    channelPosts: map(`SELECT id, title, excerpt, body_json, status, pinned, locked, view_count, like_count, comment_count, created_at, updated_at
      FROM posts WHERE author_user_id=? AND deleted_at IS NULL ORDER BY created_at DESC`, [userId]),
    coauthorRelations: map(`SELECT aa.article_id, a.title, aa.identity_id, i.name AS identity_name, aa.role, aa.status, aa.contribution, aa.created_at, aa.updated_at
      FROM article_authors aa JOIN articles a ON a.id=aa.article_id JOIN identities i ON i.id=aa.identity_id
      WHERE i.owner_id=? ORDER BY aa.created_at DESC`, [userId]),
    favoriteFolders: map('SELECT id, name, sort_order, created_at, updated_at FROM favorite_folders WHERE user_id=? ORDER BY sort_order, created_at', [userId]),
    favorites: map(`SELECT f.article_id, f.folder_id, f.created_at, a.title, a.article_no, a.zone
      FROM favorites f LEFT JOIN articles a ON a.id=f.article_id WHERE f.user_id=? ORDER BY f.created_at DESC`, [userId]),
    following: map(`SELECT f.followee_id AS user_id, u.nickname AS name, u.handle, f.created_at
      FROM follows f LEFT JOIN users u ON u.id=f.followee_id WHERE f.follower_id=? ORDER BY f.created_at DESC`, [userId]),
    followers: map(`SELECT f.follower_id AS user_id, u.nickname AS name, u.handle, f.created_at
      FROM follows f LEFT JOIN users u ON u.id=f.follower_id WHERE f.followee_id=? ORDER BY f.created_at DESC`, [userId]),
    blocks: map(`SELECT b.blocked_user_id AS user_id, u.nickname AS name, u.handle, b.created_at
      FROM blocks b LEFT JOIN users u ON u.id=b.blocked_user_id WHERE b.user_id=? ORDER BY b.created_at DESC`, [userId]),
    readHistory: map(`SELECT rh.article_id, a.title, a.article_no, rh.last_viewed_at, rh.view_count
      FROM read_history rh LEFT JOIN articles a ON a.id=rh.article_id WHERE rh.user_id=? ORDER BY rh.last_viewed_at DESC`, [userId]),
    notifications: map(`SELECT id, kind, title, body, link, from_label, severity, read_at, created_at
      FROM notifications WHERE user_id=? ORDER BY created_at DESC`, [userId]),
    articleReactions: map('SELECT article_id, type, created_at, updated_at FROM article_reactions WHERE user_id=? ORDER BY created_at DESC', [userId]),
    commentReactions: map('SELECT comment_id, type, created_at, updated_at FROM comment_reactions WHERE user_id=? ORDER BY created_at DESC', [userId]),
    postReactions: map('SELECT post_id, type, created_at, updated_at FROM post_reactions WHERE user_id=? ORDER BY created_at DESC', [userId]),
    reports: map(`SELECT id, target_type, target_id, target_label_snapshot, reason_code, reason_text, status, priority, resolution, created_at, resolved_at
      FROM reports WHERE reporter_user_id=? ORDER BY created_at DESC`, [userId]),
    appeals: map(`SELECT id, sanction_id, target_type, target_id, target_label_snapshot, reason, status, resolution, created_at, resolved_at
      FROM appeals WHERE user_id=? ORDER BY created_at DESC`, [userId]),
    sanctions: map(`SELECT id, type, scope, target_id, reason, start_at, end_at, permanent, status, created_at
      FROM sanctions WHERE user_id=? ORDER BY created_at DESC`, [userId])
  };
}

function register(router) {
  router.add('PATCH', '/api/me', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const now = nowIso();
    const fields = [];
    const vals = [];
    let nickname = user.nickname;
    if (body.nickname != null || body.name != null) {
      nickname = requireString(body.nickname ?? body.name, '昵称', 2, 24);
      uniqueNickname(nickname, user.id);
      fields.push('nickname=?'); vals.push(nickname);
    }
    const avatar = body.avatar != null ? optionalString(body.avatar, '头像', 300) : user.avatar;
    if (body.avatar != null) { fields.push('avatar=?'); vals.push(avatar || null); }
    const bio = body.bio != null ? optionalString(body.bio, '简介', 1000) : user.bio;
    if (body.bio != null) { fields.push('bio=?'); vals.push(bio); }
    const color = body.color != null ? cleanColor(body.color, user.color || 'c1') : user.color;
    if (body.color != null) { fields.push('color=?'); vals.push(color); }
    if (body.titles != null) {
      if (!Array.isArray(body.titles)) throw new AppError(422, 'validation_error', '展示称号必须是数组');
      const titles = body.titles.filter((x) => typeof x === 'string').map((x) => x.trim()).filter(Boolean).slice(0, 3);
      fields.push('titles_json=?'); vals.push(JSON.stringify(titles));
    }
    if (body.privacy != null) {
      if (typeof body.privacy !== 'object' || Array.isArray(body.privacy)) throw new AppError(422, 'validation_error', '隐私设置格式不正确');
      const allowed = ['show_favorites', 'show_following', 'hide_profile', 'record_history', 'allow_dm'];
      const privacy = Object.assign(parseJson(user.privacy_json, {}), {});
      for (const k of allowed) if (typeof body.privacy[k] === 'boolean') privacy[k] = body.privacy[k];
      fields.push('privacy_json=?'); vals.push(JSON.stringify(privacy));
    }
    if (body.appearance != null) {
      if (typeof body.appearance !== 'object' || Array.isArray(body.appearance)) throw new AppError(422, 'validation_error', '主页装饰格式不正确');
      const settings = Object.assign(parseJson(user.settings_json, {}), {});
      const appearance = Object.assign({}, settings.appearance || {});
      if (Object.prototype.hasOwnProperty.call(body.appearance, 'theme')) {
        if (body.appearance.theme == null) delete appearance.theme;
        else {
          const theme = optionalString(body.appearance.theme, '封面主题', 30);
          if (!PROFILE_THEMES.includes(theme)) throw new AppError(422, 'invalid_appearance', '封面主题不合法');
          appearance.theme = theme;
        }
      }
      if (Object.prototype.hasOwnProperty.call(body.appearance, 'pattern')) {
        if (body.appearance.pattern == null) delete appearance.pattern;
        else {
          const pattern = optionalString(body.appearance.pattern, '封面纹理', 30);
          if (!PROFILE_PATTERNS.includes(pattern)) throw new AppError(422, 'invalid_appearance', '封面纹理不合法');
          appearance.pattern = pattern;
        }
      }
      settings.appearance = appearance;
      fields.push('settings_json=?'); vals.push(JSON.stringify(settings));
    }
    if (body.preferences != null) {
      if (typeof body.preferences !== 'object' || Array.isArray(body.preferences)) throw new AppError(422, 'validation_error', '偏好设置格式不正确');
      const settings = Object.assign(parseJson(user.settings_json, {}), {});
      const preferences = Object.assign({}, settings.preferences || {});
      if (body.preferences.notifications != null) {
        if (typeof body.preferences.notifications !== 'object' || Array.isArray(body.preferences.notifications)) throw new AppError(422, 'validation_error', '通知设置格式不正确');
        const notifications = Object.assign({}, preferences.notifications || {});
        for (const key of ['review', 'journal', 'community']) {
          if (typeof body.preferences.notifications[key] === 'boolean') notifications[key] = body.preferences.notifications[key];
        }
        preferences.notifications = notifications;
      }
      if (body.preferences.reading != null) {
        if (typeof body.preferences.reading !== 'object' || Array.isArray(body.preferences.reading)) throw new AppError(422, 'validation_error', '阅读偏好格式不正确');
        const reading = Object.assign({}, preferences.reading || {});
        if (body.preferences.reading.fontSize != null) {
          if (!['small', 'normal', 'large'].includes(body.preferences.reading.fontSize)) throw new AppError(422, 'validation_error', '正文字号不合法');
          reading.fontSize = body.preferences.reading.fontSize;
        }
        if (typeof body.preferences.reading.serif === 'boolean') reading.serif = body.preferences.reading.serif;
        preferences.reading = reading;
      }
      settings.preferences = preferences;
      fields.push('settings_json=?'); vals.push(JSON.stringify(settings));
    }
    if (fields.length) {
      fields.push('updated_at=?'); vals.push(now);
      db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id=?`).run(...vals, user.id);
    }
    const self = db.prepare("SELECT * FROM identities WHERE owner_id=? AND kind='self' AND deleted_at IS NULL").get(user.id);
    if (self) {
      db.prepare('UPDATE identities SET name=?, avatar=?, bio=?, color=?, updated_at=? WHERE id=?')
        .run(nickname, avatar || String(nickname).slice(0, 1), bio || '', color || 'c1', now, self.id);
    }
    const fresh = db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
    const snap = buildSnapshot(fresh);
    return sendJson(ctx.res, 200, { user: snap.auth.user });
  });

  router.add('POST', '/api/me/export', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const password = requireString(body.password, '当前密码', 1, 128);
    if (!verifyPassword(password, user.password_hash)) throw new AppError(403, 'wrong_password', '当前密码不正确');
    const payload = JSON.stringify(buildAccountExport(user.id), null, 2);
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    ctx.res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="super-nature-export-${stamp}.json"`,
      'Content-Length': Buffer.byteLength(payload),
      'Cache-Control': 'no-store'
    });
    ctx.res.end(payload);
  });

  router.add('POST', '/api/me/delete', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const password = requireString(body.password, '当前密码', 1, 128);
    const confirmation = requireString(body.confirmation, '确认文本', 1, 30);
    if (db.prepare('SELECT 1 FROM admins WHERE user_id=?').get(user.id)) {
      throw new AppError(422, 'admin_account', '管理员账号请先由超级管理员解除关联后再注销');
    }
    if (confirmation !== '注销账号') throw new AppError(422, 'confirmation_required', '请输入“注销账号”确认注销');
    if (!verifyPassword(password, user.password_hash)) throw new AppError(403, 'wrong_password', '当前密码不正确');
    const now = nowIso();
    const token = sessionToken(ctx.req, USER_COOKIE);
    const identities = db.prepare('SELECT id FROM identities WHERE owner_id=?').all(user.id).map((r) => r.id);
    let removed = null;
    let anonName = '';
    transaction(() => {
      const conversationIds = db.prepare('SELECT DISTINCT conversation_id FROM conversation_members WHERE user_id=?').all(user.id).map((r) => r.conversation_id);
      for (const cid of conversationIds) {
        db.prepare('DELETE FROM messages WHERE conversation_id=?').run(cid);
        db.prepare('DELETE FROM conversation_members WHERE conversation_id=?').run(cid);
        db.prepare('DELETE FROM conversations WHERE id=?').run(cid);
      }
      db.prepare("DELETE FROM article_authors WHERE status IN ('invited','declined') AND (identity_id IN (SELECT id FROM identities WHERE owner_id=?) OR invited_by_user_id=?)").run(user.id, user.id);
      db.prepare('UPDATE article_authors SET contribution=NULL WHERE identity_id IN (SELECT id FROM identities WHERE owner_id=?)').run(user.id);
      const rule = currentRule();
      const articleReactions = db.prepare('SELECT article_id, type FROM article_reactions WHERE user_id=?').all(user.id);
      for (const reaction of articleReactions) {
        const article = db.prepare('SELECT * FROM articles WHERE id=?').get(reaction.article_id);
        if (!article) continue;
        let up = Number(article.up_count) || 0;
        let down = Number(article.down_count) || 0;
        if (reaction.type === 'up') up = Math.max(0, up - 1); else down = Math.max(0, down - 1);
        const quality = qualityFor(up, down, rule, article.featured_override, article.manual_quality_state);
        db.prepare('UPDATE articles SET up_count=?, down_count=?, score=?, quality_state=?, updated_at=? WHERE id=?').run(
          up, down, quality.score, article.status === 'published' ? quality.state : article.quality_state, now, article.id
        );
      }
      db.prepare('DELETE FROM article_reactions WHERE user_id=?').run(user.id);
      const commentReactionRows = db.prepare('SELECT comment_id, type FROM comment_reactions WHERE user_id=?').all(user.id);
      for (const reaction of commentReactionRows) {
        const column = reaction.type === 'like' ? 'like_count' : 'dislike_count';
        db.prepare(`UPDATE comments SET ${column}=CASE WHEN ${column}>0 THEN ${column}-1 ELSE 0 END, updated_at=? WHERE id=?`).run(now, reaction.comment_id);
      }
      db.prepare('DELETE FROM comment_reactions WHERE user_id=?').run(user.id);
      const postReactionRows = db.prepare('SELECT post_id, type FROM post_reactions WHERE user_id=?').all(user.id);
      for (const reaction of postReactionRows) {
        if (reaction.type === 'like') db.prepare('UPDATE posts SET like_count=CASE WHEN like_count>0 THEN like_count-1 ELSE 0 END WHERE id=?').run(reaction.post_id);
      }
      db.prepare('DELETE FROM post_reactions WHERE user_id=?').run(user.id);
      db.prepare('DELETE FROM email_verification_codes WHERE user_id=? OR (email IS NOT NULL AND lower(email)=lower(?))').run(user.id, user.email || '');
      const removedCounts = {
        articleReactions: articleReactions.length,
        commentReactions: commentReactionRows.length,
        postReactions: postReactionRows.length,
        conversations: conversationIds.length,
        sessions: db.prepare('DELETE FROM user_sessions WHERE user_id=?').run(user.id).changes,
        follows: db.prepare('DELETE FROM follows WHERE follower_id=? OR followee_id=?').run(user.id, user.id).changes,
        blocks: db.prepare('DELETE FROM blocks WHERE user_id=? OR blocked_user_id=?').run(user.id, user.id).changes,
        favorites: db.prepare('DELETE FROM favorites WHERE user_id=?').run(user.id).changes,
        favoriteFolders: db.prepare('DELETE FROM favorite_folders WHERE user_id=?').run(user.id).changes,
        readHistory: db.prepare('DELETE FROM read_history WHERE user_id=?').run(user.id).changes,
        notifications: db.prepare('DELETE FROM notifications WHERE user_id=?').run(user.id).changes,
        searchLogs: db.prepare('DELETE FROM search_logs WHERE user_id=?').run(user.id).changes
      };
      db.prepare("UPDATE reports SET reporter_user_id=NULL, reporter_label_snapshot='已注销用户' WHERE reporter_user_id=?").run(user.id);
      db.prepare(`UPDATE identities SET name='已注销', bio='', avatar=NULL, frozen_at=NULL, deleted_at=?, deleted_alias='已注销', updated_at=?
        WHERE owner_id=? AND deleted_at IS NULL`).run(now, now, user.id);
      let generatedName, generatedHandle;
      do { generatedName = '已注销用户' + randomId('', 4).replace(/[-_]/g, 'x'); } while (db.prepare('SELECT 1 FROM users WHERE nickname=? AND id<>?').get(generatedName, user.id));
      do { generatedHandle = 'deleted_' + randomId('', 6).replace(/[-_]/g, 'x'); } while (db.prepare('SELECT 1 FROM users WHERE handle=? AND id<>?').get(generatedHandle, user.id));
      anonName = generatedName;
      db.prepare(`UPDATE users SET nickname=?, handle=?, email=NULL, phone=NULL, password_hash=?, avatar=NULL, bio='', role_label='读者',
          status='deleted', email_verified_at=NULL, phone_verified_at=NULL, privacy_json='{}', settings_json='{}', titles_json='[]',
          last_login_at=NULL, last_login_ip=NULL, deleted_at=?, updated_at=? WHERE id=?`).run(
        generatedName, generatedHandle, hashPassword(randomId('deleted_', 24)), now, now, user.id
      );
      db.prepare(`INSERT INTO audit_logs(actor_type, actor_id, actor_name, actor_role, action, target_type, target_id, target_label, after_json, basis, created_at)
        VALUES('user', ?, '已注销用户', '用户', '自助注销账号', 'user', ?, '已注销账号', ?, '用户通过密码确认注销', ?)`).run(
        user.id, user.id, JSON.stringify(removedCounts), now
      );
      removed = removedCounts;
    });
    clearUserSession(ctx.req, ctx.res, token);
    return sendJson(ctx.res, 200, { ok: true, anonymizedName: anonName, removed });
  });

  router.add('GET', '/api/me/blocks', async (ctx) => {
    const user = requireUser(ctx.req);
    const rows = db.prepare(`SELECT b.blocked_user_id AS id, b.created_at, u.nickname, u.handle, u.avatar, u.color
      FROM blocks b JOIN users u ON u.id=b.blocked_user_id WHERE b.user_id=? ORDER BY b.created_at DESC`).all(user.id);
    return sendJson(ctx.res, 200, {
      users: rows.map((r) => ({
        id: r.id, name: r.nickname, handle: r.handle || r.id,
        avatar: r.avatar || String(r.nickname || '').slice(0, 1), color: r.color || 'c1', blockedAt: r.created_at
      }))
    });
  });

  router.add('GET', '/api/me/favorites', async (ctx) => {
    const user = requireUser(ctx.req);
    const snap = buildSnapshot(user);
    const folders = db.prepare('SELECT * FROM favorite_folders WHERE user_id=? ORDER BY sort_order, created_at').all(user.id)
      .map((f) => ({ id: f.id, name: f.name, sortOrder: f.sort_order, createdAt: f.created_at }));
    const rows = db.prepare('SELECT article_id, folder_id, created_at FROM favorites WHERE user_id=? ORDER BY created_at DESC').all(user.id);
    const items = rows.map((row) => {
      const article = snap.articles.find((a) => a.id === row.article_id);
      return article ? { articleId: row.article_id, folderId: row.folder_id, createdAt: row.created_at, article } : null;
    }).filter(Boolean);
    return sendJson(ctx.res, 200, { folders, items, count: items.length });
  });

  router.add('POST', '/api/me/favorite-folders', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const name = requireString(body.name, '收藏夹名称', 1, 30);
    const duplicate = db.prepare('SELECT id FROM favorite_folders WHERE user_id=? AND lower(name)=lower(?)').get(user.id, name);
    if (duplicate) throw new AppError(409, 'folder_name_taken', '已有同名收藏夹');
    const sortOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM favorite_folders WHERE user_id=?').get(user.id).n;
    const id = randomId('favf_', 8);
    const now = nowIso();
    db.prepare('INSERT INTO favorite_folders(id, user_id, name, sort_order, created_at, updated_at) VALUES(?,?,?,?,?,?)')
      .run(id, user.id, name, sortOrder, now, now);
    return sendJson(ctx.res, 201, { ok: true, folder: { id, name, sortOrder, createdAt: now } });
  });

  router.add('PATCH', '/api/me/favorite-folders/:id', async (ctx) => {
    const user = requireUser(ctx.req);
    const folder = db.prepare('SELECT * FROM favorite_folders WHERE id=? AND user_id=?').get(ctx.params.id, user.id);
    if (!folder) throw new AppError(404, 'folder_not_found', '收藏夹不存在');
    const body = await readJsonBody(ctx.req);
    const name = requireString(body.name, '收藏夹名称', 1, 30);
    const duplicate = db.prepare('SELECT 1 FROM favorite_folders WHERE user_id=? AND lower(name)=lower(?) AND id<>?').get(user.id, name, folder.id);
    if (duplicate) throw new AppError(409, 'folder_name_taken', '已有同名收藏夹');
    const now = nowIso();
    db.prepare('UPDATE favorite_folders SET name=?, updated_at=? WHERE id=?').run(name, now, folder.id);
    return sendJson(ctx.res, 200, { ok: true, folder: { id: folder.id, name, sortOrder: folder.sort_order, createdAt: folder.created_at } });
  });

  router.add('DELETE', '/api/me/favorite-folders/:id', async (ctx) => {
    const user = requireUser(ctx.req);
    const folder = db.prepare('SELECT * FROM favorite_folders WHERE id=? AND user_id=?').get(ctx.params.id, user.id);
    if (!folder) throw new AppError(404, 'folder_not_found', '收藏夹不存在');
    transaction(() => {
      db.prepare('UPDATE favorites SET folder_id=NULL WHERE user_id=? AND folder_id=?').run(user.id, folder.id);
      db.prepare('DELETE FROM favorite_folders WHERE id=?').run(folder.id);
    });
    return sendJson(ctx.res, 200, { ok: true, folderId: folder.id });
  });

  router.add('PATCH', '/api/me/favorites/:articleId', async (ctx) => {
    const user = requireUser(ctx.req);
    const favorite = db.prepare('SELECT * FROM favorites WHERE user_id=? AND article_id=?').get(user.id, ctx.params.articleId);
    if (!favorite) throw new AppError(404, 'favorite_not_found', '尚未收藏这篇文章');
    const body = await readJsonBody(ctx.req);
    const folderId = body.folderId == null || body.folderId === '' ? null : String(body.folderId);
    if (folderId) {
      const folder = db.prepare('SELECT id FROM favorite_folders WHERE id=? AND user_id=?').get(folderId, user.id);
      if (!folder) throw new AppError(404, 'folder_not_found', '收藏夹不存在');
    }
    db.prepare('UPDATE favorites SET folder_id=? WHERE user_id=? AND article_id=?').run(folderId, user.id, favorite.article_id);
    return sendJson(ctx.res, 200, { ok: true, articleId: favorite.article_id, folderId });
  });

  router.add('POST', '/api/me/identities', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const name = requireString(body.name, '身份昵称', 2, 24);
    const bio = requireString(body.bio, '身份简介', 8, 1000);
    const avatar = optionalString(body.avatar, '头像', 300) || String(name).slice(0, 1);
    const color = cleanColor(body.color, user.color || 'c1');
    const count = db.prepare('SELECT COUNT(*) AS n FROM identities WHERE owner_id=? AND deleted_at IS NULL').get(user.id).n;
    if (count >= 30) throw new AppError(422, 'identity_limit', '每个账号最多保留 30 个身份');
    const now = nowIso();
    let id;
    do { id = randomId('i_', 6); } while (db.prepare('SELECT 1 FROM identities WHERE id=?').get(id));
    db.prepare(`INSERT INTO identities(id, owner_id, name, kind, bio, avatar, color, role_label, works_base, joined_at, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, user.id, name, 'virtual', bio, avatar, color, '虚拟身份', 0, now, now, now);
    const row = db.prepare('SELECT * FROM identities WHERE id=?').get(id);
    return sendJson(ctx.res, 201, { identity: identityJson(row) });
  });

  router.add('PATCH', '/api/identities/:id', async (ctx) => {
    const user = requireUser(ctx.req);
    const row = ownIdentity(user.id, ctx.params.id);
    const body = await readJsonBody(ctx.req);
    if (row.kind === 'self') {
      const nickname = body.name != null ? requireString(body.name, '昵称', 2, 24) : row.name;
      uniqueNickname(nickname, user.id);
      const bio = body.bio != null ? optionalString(body.bio, '简介', 1000) : (row.bio || '');
      const avatar = body.avatar != null ? optionalString(body.avatar, '头像', 300) : (row.avatar || String(nickname).slice(0, 1));
      const color = body.color != null ? cleanColor(body.color, row.color || 'c1') : (row.color || 'c1');
      const now = nowIso();
      db.prepare('UPDATE users SET nickname=?, bio=?, avatar=?, color=?, updated_at=? WHERE id=?').run(nickname, bio, avatar || null, color, now, user.id);
      db.prepare('UPDATE identities SET name=?, bio=?, avatar=?, color=?, updated_at=? WHERE id=?').run(nickname, bio, avatar || null, color, now, row.id);
    } else {
      const name = body.name != null ? requireString(body.name, '身份昵称', 2, 24) : row.name;
      const bio = body.bio != null ? requireString(body.bio, '身份简介', 8, 1000) : row.bio;
      const avatar = body.avatar != null ? optionalString(body.avatar, '头像', 300) : row.avatar;
      const color = body.color != null ? cleanColor(body.color, row.color || 'c1') : row.color;
      db.prepare('UPDATE identities SET name=?, bio=?, avatar=?, color=?, updated_at=? WHERE id=?')
        .run(name, bio, avatar || String(name).slice(0, 1), color || 'c1', nowIso(), row.id);
    }
    const fresh = db.prepare('SELECT * FROM identities WHERE id=?').get(row.id);
    return sendJson(ctx.res, 200, { identity: identityJson(fresh) });
  });

  router.add('DELETE', '/api/identities/:id', async (ctx) => {
    const user = requireUser(ctx.req);
    const row = ownIdentity(user.id, ctx.params.id);
    if (row.kind === 'self') throw new AppError(422, 'self_identity_protected', '本尊身份不能删除');
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let alias = '';
    for (let i = 0; i < 6; i++) alias += alphabet[crypto.randomInt(alphabet.length)];
    alias = '佚名' + alias;
    const now = nowIso();
    db.prepare('UPDATE identities SET deleted_at=?, deleted_alias=?, updated_at=? WHERE id=?').run(now, alias, now, row.id);
    return sendJson(ctx.res, 200, { ok: true, deletedAlias: alias });
  });

  router.add('POST', '/api/users/:id/follow', async (ctx) => {
    const user = requireUser(ctx.req);
    const targetId = ctx.params.id;
    if (targetId === user.id) throw new AppError(422, 'cannot_follow_self', '不能关注自己');
    const target = db.prepare("SELECT id FROM users WHERE id=? AND deleted_at IS NULL AND status NOT IN ('banned','deleted')").get(targetId);
    if (!target) throw new AppError(404, 'user_not_found', '用户不存在');
    const row = db.prepare('SELECT 1 FROM blocks WHERE user_id=? AND blocked_user_id=?').get(targetId, user.id);
    if (row) throw new AppError(403, 'blocked', '对方当前无法被关注');
    const ownBlock = db.prepare('SELECT 1 FROM blocks WHERE user_id=? AND blocked_user_id=?').get(user.id, targetId);
    if (ownBlock) throw new AppError(403, 'blocked', '你已拉黑该用户，无法关注');
    db.prepare('INSERT OR IGNORE INTO follows(follower_id, followee_id, created_at) VALUES(?,?,?)').run(user.id, targetId, nowIso());
    return sendJson(ctx.res, 200, { following: true });
  });

  router.add('DELETE', '/api/users/:id/follow', async (ctx) => {
    const user = requireUser(ctx.req);
    db.prepare('DELETE FROM follows WHERE follower_id=? AND followee_id=?').run(user.id, ctx.params.id);
    return sendJson(ctx.res, 200, { following: false });
  });

  router.add('POST', '/api/users/:id/block', async (ctx) => {
    const user = requireUser(ctx.req);
    if (ctx.params.id === user.id) throw new AppError(422, 'cannot_block_self', '不能拉黑自己');
    if (!db.prepare('SELECT 1 FROM users WHERE id=?').get(ctx.params.id)) throw new AppError(404, 'user_not_found', '用户不存在');
    db.prepare('INSERT OR IGNORE INTO blocks(user_id, blocked_user_id, created_at) VALUES(?,?,?)').run(user.id, ctx.params.id, nowIso());
    return sendJson(ctx.res, 200, { blocked: true });
  });

  router.add('DELETE', '/api/users/:id/block', async (ctx) => {
    const user = requireUser(ctx.req);
    db.prepare('DELETE FROM blocks WHERE user_id=? AND blocked_user_id=?').run(user.id, ctx.params.id);
    return sendJson(ctx.res, 200, { blocked: false });
  });

  router.add('GET', '/api/users/:id', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const snap = buildSnapshot(viewer);
    const user = snap.users[ctx.params.id];
    if (!user) throw new AppError(404, 'user_not_found', '用户不存在');
    const targetRow = db.prepare('SELECT * FROM users WHERE id=?').get(ctx.params.id);
    const privacy = parseJson(targetRow?.privacy_json, {});
    if (!viewer && privacy.hide_profile) throw new AppError(403, 'private_profile', '该主页已设置为私密');
    if (viewer && viewer.id !== user.id) {
      const blockedByTarget = db.prepare('SELECT 1 FROM blocks WHERE user_id=? AND blocked_user_id=?').get(user.id, viewer.id);
      const targetBlocked = db.prepare('SELECT 1 FROM blocks WHERE user_id=? AND blocked_user_id=?').get(viewer.id, user.id);
      if (blockedByTarget || targetBlocked) throw new AppError(403, 'blocked_profile', '因为隐私设置，无法查看该主页');
      if (privacy.hide_profile) throw new AppError(403, 'private_profile', '该主页已设置为私密');
    }
    const identities = snap.identities.filter((i) => i.owner === user.id);
    const articles = snap.articles.filter((a) => a.ownerUserId === user.id);
    return sendJson(ctx.res, 200, {
      user, identities, articles, activity: buildUserActivity(user, snap, viewer),
      following: snap.state.follows.includes(user.id),
      blocked: snap.state.blocks.includes(user.id)
    });
  });

  router.add('GET', '/api/identities/:id', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const snap = buildSnapshot(viewer);
    const identity = snap.identities.find((i) => i.id === ctx.params.id);
    if (!identity) throw new AppError(404, 'identity_not_found', '身份不存在');
    const articles = snap.articles.filter((a) => a.author.identityId === ctx.params.id || (a.coauthors || []).some((c) => c.identityId === ctx.params.id));
    return sendJson(ctx.res, 200, { identity, owner: snap.users[identity.owner] || null, articles });
  });

  router.add('GET', '/api/users/:id/favorites', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const { snap, privacy, self } = assertProfileAccess(ctx.params.id, viewer);
    if (!self && privacy.show_favorites === false) {
      throw new AppError(403, 'private_favorites', '该用户没有公开收藏夹');
    }
    const rows = db.prepare('SELECT article_id FROM favorites WHERE user_id=? ORDER BY created_at DESC').all(ctx.params.id);
    const articles = rows.map((r) => snap.articles.find((a) => a.id === r.article_id)).filter(Boolean);
    return sendJson(ctx.res, 200, { articles, count: articles.length });
  });

  router.add('GET', '/api/users/:id/followers', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const { snap } = assertProfileAccess(ctx.params.id, viewer);
    const rows = db.prepare('SELECT follower_id, created_at FROM follows WHERE followee_id=? ORDER BY created_at DESC').all(ctx.params.id);
    return sendJson(ctx.res, 200, {
      users: rows.map((r) => snap.users[r.follower_id]).filter(Boolean),
      count: rows.length
    });
  });

  router.add('GET', '/api/users/:id/following', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const { snap, privacy, self } = assertProfileAccess(ctx.params.id, viewer);
    if (!self && privacy.show_following === false) {
      throw new AppError(403, 'private_following', '该用户没有公开关注列表');
    }
    const rows = db.prepare('SELECT followee_id, created_at FROM follows WHERE follower_id=? ORDER BY created_at DESC').all(ctx.params.id);
    return sendJson(ctx.res, 200, {
      users: rows.map((r) => snap.users[r.followee_id]).filter(Boolean),
      count: rows.length
    });
  });
}

module.exports = { register };
