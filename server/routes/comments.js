'use strict';

const { db, nowIso, randomId, transaction } = require('../db');
const {
  AppError, requireString, optionalString, sendJson, readJsonBody
} = require('../http');
const { requireUser, requireWriter, currentUser } = require('../auth');
const { buildSnapshot } = require('../domain');
const { blockBetween, articleAuthorUserIds } = require('../blocking');

function ownIdentityForComment(userId, identityId) {
  if (identityId) {
    const row = db.prepare('SELECT * FROM identities WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(identityId, userId);
    if (!row) throw new AppError(422, 'invalid_identity', '评论身份不存在');
    if (row.frozen_at) throw new AppError(403, 'identity_frozen', '该身份已被冻结');
    return row;
  }
  const self = db.prepare("SELECT * FROM identities WHERE owner_id=? AND kind='self' AND deleted_at IS NULL").get(userId);
  if (!self) throw new AppError(500, 'self_identity_missing', '账号缺少本尊身份');
  return self;
}

function createComment({ scopeType, scopeId, parentId, identity, content, user }) {
  const now = nowIso();
  const id = randomId('c_', 8);
  db.prepare(`INSERT INTO comments(id, scope_type, scope_id, parent_id, author_user_id, author_identity_id, author_name_snapshot,
      content, like_count, dislike_count, status, created_at, updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    id, scopeType, scopeId, parentId || null, user.id, identity.id, identity.name, content, 0, 0, 'visible', now, now
  );
  return db.prepare('SELECT * FROM comments WHERE id=?').get(id);
}

function register(router) {
  router.add('GET', '/api/articles/:id/comments', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const snap = buildSnapshot(viewer);
    const article = snap.articles.find((a) => a.id === ctx.params.id);
    if (!article) throw new AppError(404, 'article_not_found', '文章不存在');
    return sendJson(ctx.res, 200, { comments: snap.state.comments[`article:${ctx.params.id}`] || [] });
  });

  router.add('POST', '/api/articles/:id/comments', async (ctx) => {
    const user = requireWriter(ctx.req);
    const body = await readJsonBody(ctx.req);
    const content = requireString(body.content ?? body.text, '评论内容', 1, 2000);
    const article = db.prepare('SELECT * FROM articles WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!article) throw new AppError(404, 'article_not_found', '文章不存在');
    const identity = ownIdentityForComment(user.id, body.identityId);
    let parentId = body.parentId || null;
    let parentComment = null;
    if (parentId) {
      parentComment = db.prepare('SELECT * FROM comments WHERE id=? AND scope_type=? AND scope_id=?').get(parentId, 'article', article.id);
      if (!parentComment) throw new AppError(422, 'invalid_parent', '回复的评论不存在');
    }
    const actorOwner = db.prepare('SELECT owner_id FROM identities WHERE id=?').get(article.author_identity_id);
    if (article.status !== 'published' && actorOwner?.owner_id !== user.id) {
      throw new AppError(422, 'not_published', '文章尚未发布，暂不能评论');
    }
    if (articleAuthorUserIds(article.id).some((ownerId) => blockBetween(user.id, ownerId))) {
      throw new AppError(403, 'blocked', '由于拉黑关系，无法评论这篇文章');
    }
    if (parentComment && parentComment.author_user_id && blockBetween(user.id, parentComment.author_user_id)) {
      throw new AppError(403, 'blocked', '由于拉黑关系，无法回复这条评论');
    }
    const comment = transaction(() => {
      const c = createComment({ scopeType: 'article', scopeId: article.id, parentId, identity, content, user });
      db.prepare('UPDATE articles SET comment_count=comment_count+1, updated_at=? WHERE id=?').run(nowIso(), article.id);
      if (actorOwner?.owner_id && actorOwner.owner_id !== user.id) {
        db.prepare(`INSERT INTO notifications(id, user_id, kind, title, body, link, from_label, severity, created_at)
          VALUES(?,?,?,?,?,?,?,?,?)`).run(randomId('n_', 8), actorOwner.owner_id, '评论', `${identity.name} 评论了你的文章`,
          content.slice(0, 160), `article.html?id=${article.id}`, identity.name, 'info', nowIso());
      }
      return c;
    });
    const snap = buildSnapshot(user);
    const comments = snap.state.comments[`article:${article.id}`] || [];
    const found = comments.find((c) => c.id === comment.id) || comments.flatMap((c) => c.replies || []).find((r) => r.id === comment.id) || null;
    return sendJson(ctx.res, 201, { comment: found, comments });
  });

  router.add('GET', '/api/posts/:id/comments', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const snap = buildSnapshot(viewer);
    return sendJson(ctx.res, 200, { comments: snap.state.comments[`channel:${ctx.params.id}`] || [] });
  });

  router.add('POST', '/api/posts/:id/comments', async (ctx) => {
    const user = requireWriter(ctx.req);
    const body = await readJsonBody(ctx.req);
    const content = requireString(body.content ?? body.text, '评论内容', 1, 2000);
    const post = db.prepare("SELECT * FROM posts WHERE id=? AND deleted_at IS NULL").get(ctx.params.id);
    if (!post) throw new AppError(404, 'post_not_found', '帖子不存在');
    if (post.locked) throw new AppError(422, 'post_locked', '该帖子已锁定，暂不能回复');
    const identity = ownIdentityForComment(user.id, body.identityId);
    let parentId = body.parentId || null;
    let parentComment = null;
    if (parentId) {
      parentComment = db.prepare("SELECT * FROM comments WHERE id=? AND scope_type='post' AND scope_id=?").get(parentId, post.id);
      if (!parentComment) throw new AppError(422, 'invalid_parent', '回复的评论不存在');
    }
    if (post.author_user_id && blockBetween(user.id, post.author_user_id)) {
      throw new AppError(403, 'blocked', '由于拉黑关系，无法回复这个帖子');
    }
    if (parentComment && parentComment.author_user_id && blockBetween(user.id, parentComment.author_user_id)) {
      throw new AppError(403, 'blocked', '由于拉黑关系，无法回复这条评论');
    }
    const comment = transaction(() => {
      const c = createComment({ scopeType: 'post', scopeId: post.id, parentId, identity, content, user });
      db.prepare('UPDATE posts SET comment_count=comment_count+1, updated_at=? WHERE id=?').run(nowIso(), post.id);
      if (post.author_user_id && post.author_user_id !== user.id) {
        db.prepare(`INSERT INTO notifications(id, user_id, kind, title, body, link, from_label, severity, created_at)
          VALUES(?,?,?,?,?,?,?,?,?)`).run(randomId('n_', 8), post.author_user_id, '评论', `${identity.name} 回复了你的频道帖子`,
          content.slice(0, 160), `channel-post.html?id=${post.id}`, identity.name, 'info', nowIso());
      }
      return c;
    });
    const snap = buildSnapshot(user);
    const comments = snap.state.comments[`channel:${post.id}`] || [];
    const found = comments.find((c) => c.id === comment.id) || comments.flatMap((c) => c.replies || []).find((r) => r.id === comment.id) || null;
    return sendJson(ctx.res, 201, { comment: found, comments });
  });

  router.add('POST', '/api/comments/:id/react', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const type = String(body.type || 'like');
    if (!['like','dislike'].includes(type)) throw new AppError(422, 'validation_error', '反应类型不合法');
    const comment = db.prepare("SELECT * FROM comments WHERE id=? AND status<>'deleted'").get(ctx.params.id);
    if (!comment) throw new AppError(404, 'comment_not_found', '评论不存在');
    const result = transaction(() => {
      const existing = db.prepare('SELECT * FROM comment_reactions WHERE comment_id=? AND user_id=?').get(comment.id, user.id);
      const now = nowIso();
      let likeDelta = 0, dislikeDelta = 0;
      let me = null;
      if (!existing) {
        db.prepare('INSERT INTO comment_reactions(comment_id,user_id,type,created_at,updated_at) VALUES(?,?,?,?,?)').run(comment.id, user.id, type, now, now);
        me = type;
      } else if (existing.type === type) {
        db.prepare('DELETE FROM comment_reactions WHERE comment_id=? AND user_id=?').run(comment.id, user.id);
      } else {
        db.prepare('UPDATE comment_reactions SET type=?, updated_at=? WHERE comment_id=? AND user_id=?').run(type, now, comment.id, user.id);
        me = type;
      }
      if (existing?.type === 'like') likeDelta--;
      if (existing?.type === 'dislike') dislikeDelta--;
      if (me) {
        if (type === 'like') likeDelta++;
        else dislikeDelta++;
      }
      const likeCount = Math.max(0, Number(comment.like_count) + likeDelta);
      const dislikeCount = Math.max(0, Number(comment.dislike_count) + dislikeDelta);
      db.prepare('UPDATE comments SET like_count=?, dislike_count=?, updated_at=? WHERE id=?').run(likeCount, dislikeCount, now, comment.id);
      return { liked: me === 'like', disliked: me === 'dislike', likes: likeCount, dislikes: dislikeCount };
    });
    return sendJson(ctx.res, 200, result);
  });

  router.add('POST', '/api/comments/:id/report', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const comment = db.prepare('SELECT * FROM comments WHERE id=?').get(ctx.params.id);
    if (!comment) throw new AppError(404, 'comment_not_found', '评论不存在');
    const now = nowIso();
    const id = randomId('R-', 8).toUpperCase();
    db.prepare(`INSERT INTO reports(id, target_type, target_id, target_label_snapshot, reporter_user_id, reporter_label_snapshot,
        reason_code, reason_text, evidence_url, status, priority, snapshot_json, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      id, 'comment', comment.id, comment.content.slice(0, 80), user.id, user.nickname,
      optionalString(body.reasonCode, '举报理由', 50) || '其他', optionalString(body.reasonText || body.detail, '补充说明', 1000),
      null, 'open', '中', JSON.stringify({ content: comment.content, status: comment.status }), now, now
    );
    return sendJson(ctx.res, 201, { reportId: id });
  });
}

module.exports = { register };
