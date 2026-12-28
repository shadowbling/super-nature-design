'use strict';

const { db, nowIso, randomId, transaction } = require('../db');
const { AppError, requireString, optionalString, sendJson, readJsonBody } = require('../http');
const { requireUser, requireWriter, currentUser } = require('../auth');
const { buildSnapshot } = require('../domain');

function contentToBlocks(input) {
  if (Array.isArray(input)) return input.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 200);
  if (typeof input === 'string') return input.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean).slice(0, 200);
  return [];
}

function register(router) {
  router.add('GET', '/api/posts', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const snap = buildSnapshot(viewer);
    return sendJson(ctx.res, 200, { items: snap.posts, total: snap.posts.length });
  });

  router.add('GET', '/api/posts/:id', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const snap = buildSnapshot(viewer);
    const post = snap.posts.find((p) => p.id === ctx.params.id);
    if (!post) throw new AppError(404, 'post_not_found', '帖子不存在或已删除');
    const comments = snap.state.comments[`channel:${post.id}`] || [];
    return sendJson(ctx.res, 200, { post, comments });
  });

  router.add('POST', '/api/posts', async (ctx) => {
    const user = requireWriter(ctx.req);
    const body = await readJsonBody(ctx.req);
    const title = requireString(body.title, '帖子标题', 4, 120);
    const blocks = contentToBlocks(body.content ?? body.body);
    if (!blocks.length) throw new AppError(422, 'content_required', '请填写帖子正文');
    const identityId = body.identityId || null;
    let identity;
    if (identityId) {
      identity = db.prepare('SELECT * FROM identities WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(identityId, user.id);
      if (!identity) throw new AppError(422, 'invalid_identity', '发帖身份不存在');
    } else {
      identity = db.prepare("SELECT * FROM identities WHERE owner_id=? AND kind='self' AND deleted_at IS NULL").get(user.id);
    }
    if (!identity) throw new AppError(500, 'self_identity_missing', '账号缺少本尊身份');
    const linked = body.linkedArticleId || body.linked || null;
    if (linked && !db.prepare('SELECT 1 FROM articles WHERE id=? AND deleted_at IS NULL').get(linked)) {
      throw new AppError(422, 'linked_article_not_found', '关联的文章不存在');
    }
    const now = nowIso();
    const id = randomId('p_', 8);
    const first = blocks[0] || '';
    db.prepare(`INSERT INTO posts(id, title, body_json, excerpt, author_user_id, author_identity_id, linked_article_id,
        status, pinned, locked, view_count, like_count, comment_count, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,0,0,0,0,0,?,?)`).run(
      id, title, JSON.stringify(blocks), first.slice(0, 180), user.id, identity.id, linked || null, 'published', now, now
    );
    const snap = buildSnapshot(user);
    return sendJson(ctx.res, 201, { post: snap.posts.find((p) => p.id === id) }, { Location: `/api/posts/${id}` });
  });

  router.add('POST', '/api/posts/:id/like', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const type = String(body.type || 'like');
    if (!['like','dislike'].includes(type)) throw new AppError(422, 'validation_error', '反应类型不合法');
    const post = db.prepare('SELECT * FROM posts WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!post) throw new AppError(404, 'post_not_found', '帖子不存在');
    const result = transaction(() => {
      const existing = db.prepare('SELECT * FROM post_reactions WHERE post_id=? AND user_id=?').get(post.id, user.id);
      const now = nowIso();
      if (existing && existing.type === type) {
        db.prepare('DELETE FROM post_reactions WHERE post_id=? AND user_id=?').run(post.id, user.id);
        const delta = type === 'like' ? -1 : 0;
        if (delta) db.prepare('UPDATE posts SET like_count=MAX(0,like_count+?), updated_at=? WHERE id=?').run(delta, now, post.id);
        return { liked: false, likes: type === 'like' ? Math.max(0, post.like_count - 1) : post.like_count };
      }
      if (existing) {
        db.prepare('UPDATE post_reactions SET type=?, updated_at=? WHERE post_id=? AND user_id=?').run(type, now, post.id, user.id);
      } else {
        db.prepare('INSERT INTO post_reactions(post_id,user_id,type,created_at,updated_at) VALUES(?,?,?,?,?)').run(post.id, user.id, type, now, now);
      }
      const liked = type === 'like' ? 1 : 0;
      const delta = existing ? (existing.type === 'like' ? -1 : 0) + liked : liked;
      if (delta) db.prepare('UPDATE posts SET like_count=MAX(0,like_count+?), updated_at=? WHERE id=?').run(delta, now, post.id);
      const fresh = db.prepare('SELECT like_count FROM posts WHERE id=?').get(post.id);
      return { liked: type === 'like', likes: fresh.like_count };
    });
    return sendJson(ctx.res, 200, result);
  });
}

module.exports = { register };
