'use strict';

const crypto = require('node:crypto');
const { db, nowIso, randomId, articleNumber, transaction } = require('../db');
const {
  AppError, requireString, optionalString, optionalUrl, sendJson, readJsonBody, clampInt, assertEnum
} = require('../http');
const { requireUser, requireWriter, currentUser } = require('../auth');
const { buildSnapshot, currentRule, qualityFor, fmtDate, parseJson } = require('../domain');
const { ZONES } = require('../domain');
const { blockBetween, articleAuthorUserIds } = require('../blocking');

const ZONE_KEYS = ['A','B','C','D','E'];

function tagId(name) {
  return 'tag_' + crypto.createHash('sha1').update(String(name)).digest('hex').slice(0, 12);
}

function localDateString(date = new Date()) {
  return new Date(date.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function normalizeBody(input) {
  if (input == null) return { body: null, text: '' };
  if (typeof input === 'string') {
    const text = input.trim();
    if (!text) return { body: null, text: '' };
    const blocks = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => ({ t: 'p', x: p }));
    return { body: blocks, text: blocks.map((b) => b.x).join('\n') };
  }
  if (!Array.isArray(input)) throw new AppError(422, 'validation_error', '正文格式不正确');
  const blocks = [];
  for (const raw of input.slice(0, 2000)) {
    if (!raw || typeof raw !== 'object' || typeof raw.x !== 'string') continue;
    const t = ['p','h2','quote','fig'].includes(raw.t) ? raw.t : 'p';
    const x = raw.x.trim();
    if (!x) continue;
    blocks.push({ t, x });
  }
  return { body: blocks, text: blocks.map((b) => b.x).join('\n') };
}

function normalizeTags(input) {
  let tags = [];
  if (Array.isArray(input)) tags = input;
  else if (typeof input === 'string') tags = input.split(/[,，]/);
  else if (input == null) tags = [];
  else throw new AppError(422, 'validation_error', '关键词格式不正确');
  const out = [];
  for (const raw of tags) {
    const name = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!name) continue;
    if (name.length > 20) throw new AppError(422, 'validation_error', '单个关键词不能超过 20 个字符');
    if (!out.includes(name)) out.push(name);
    if (out.length > 6) throw new AppError(422, 'validation_error', '最多填写 6 个关键词');
  }
  if (!out.length) throw new AppError(422, 'validation_error', '至少填写 1 个关键词');
  return out;
}

function identityForPublish(userId, identityId) {
  const row = db.prepare(`SELECT * FROM identities WHERE id=? AND owner_id=? AND deleted_at IS NULL`).get(identityId || '', userId);
  if (!row) throw new AppError(422, 'invalid_identity', '投稿身份不存在或不属于当前账号');
  if (row.frozen_at) throw new AppError(403, 'identity_frozen', '该身份已被冻结，暂不能投稿');
  return row;
}

function isArticleOwner(userId, articleId) {
  const row = db.prepare(`SELECT i.owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=?`).get(articleId);
  if (row && row.owner_id === userId) return true;
  return !!db.prepare(`SELECT 1 FROM article_authors aa JOIN identities i ON i.id=aa.identity_id
    WHERE aa.article_id=? AND aa.status='accepted' AND i.owner_id=?`).get(articleId, userId);
}

function resolveTargetArticle(ref) {
  if (!ref) return null;
  return db.prepare(`SELECT a.*, i.kind AS author_kind, i.owner_id AS author_owner
    FROM articles a JOIN identities i ON i.id=a.author_identity_id
    WHERE (a.id=? OR a.article_no=?) AND a.deleted_at IS NULL`).get(ref, ref) || null;
}

function insertArticleReference(articleId, relation, target) {
  const versionRow = target?.id
    ? db.prepare('SELECT MAX(version_no) AS version_no FROM article_revisions WHERE article_id=?').get(target.id)
    : null;
  db.prepare(`INSERT INTO article_references(article_id, relation, target_article_id, target_article_no, target_title_snapshot, target_version_no, created_at)
    VALUES(?,?,?,?,?,?,?)`).run(articleId, relation, target?.id || null, target?.article_no || null, target?.title || null,
    target?.id ? (Number(versionRow?.version_no) || 1) : null, nowIso());
}

function attachTags(articleId, tags) {
  let pos = 0;
  for (const tag of tags) {
    const id = tagId(tag);
    db.prepare('INSERT OR IGNORE INTO tags(id,name,created_at) VALUES(?,?,?)').run(id, tag, nowIso());
    db.prepare('INSERT OR IGNORE INTO article_tags(article_id,tag_id,position) VALUES(?,?,?)').run(articleId, id, pos++);
  }
}

function validatePublication(body) {
  const title = requireString(body.title, '标题', 4, 120);
  const subtitle = optionalString(body.subtitle, '副标题', 200);
  const abstract = requireString(body.abstract, '摘要', 8, 600);
  const zone = assertEnum(body.zone, ZONE_KEYS, '分区');
  const identity = identityForPublish;
  return { title, subtitle, abstract, zone };
}

function register(router) {
  router.add('GET', '/api/articles', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const snap = buildSnapshot(viewer);
    let items = snap.articles.slice();
    const q = String(ctx.query.q || ctx.query.keyword || '').trim();
    const type = String(ctx.query.type || 'all');
    if (q) {
      const needle = q.toLowerCase();
      items = items.filter((a) => {
        if (type === 'title') return a.title.toLowerCase().includes(needle) || (a.subtitle || '').toLowerCase().includes(needle);
        if (type === 'author') return (a.author.name || '').toLowerCase().includes(needle) || (a.coauthors || []).some((c) => (c.name || '').toLowerCase().includes(needle));
        if (type === 'no') return a.no.toLowerCase().includes(needle);
        if (type === 'keyword') return (a.tags || []).some((t) => t.toLowerCase().includes(needle));
        return a.title.toLowerCase().includes(needle) || a.no.toLowerCase().includes(needle) ||
          a.abstract.toLowerCase().includes(needle) || (a.author.name || '').toLowerCase().includes(needle) ||
          (a.coauthors || []).some((c) => (c.name || '').toLowerCase().includes(needle)) ||
          (a.tags || []).some((t) => t.toLowerCase().includes(needle));
      });
    }
    for (const [key, field] of [['zone', 'zone'], ['tag', 'tag'], ['author', 'author'], ['no', 'no'], ['quality', 'quality'], ['identityKind', 'identityKind']]) {
      const value = String(ctx.query[key] || '').trim();
      if (!value || value === 'all') continue;
      if (key === 'zone') items = items.filter((a) => a.zone === value);
      if (key === 'tag') items = items.filter((a) => (a.tags || []).includes(value));
      if (key === 'author') items = items.filter((a) => a.author.name === value || a.author.id === value || (a.coauthors || []).some((c) => c.name === value || c.id === value));
      if (key === 'no') items = items.filter((a) => a.no === value.toUpperCase());
      if (key === 'quality') items = items.filter((a) => a.qualityState === value || a.status === value);
      if (key === 'identityKind') items = items.filter((a) => a.author.kind === value);
    }
    if (ctx.query.journal === 'only') items = items.filter((a) => !!a.journal);
    if (ctx.query.timeFrom) items = items.filter((a) => a.date >= String(ctx.query.timeFrom));
    if (ctx.query.timeTo) items = items.filter((a) => a.date <= String(ctx.query.timeTo));
    const sort = String(ctx.query.sort || 'date');
    if (sort === 'score') items.sort((a, b) => b.score - a.score || b.up - a.up);
    else if (sort === 'views') items.sort((a, b) => b.views - a.views);
    else if (sort === 'likes') items.sort((a, b) => b.up - a.up);
    else if (sort === 'relevance' && q) {
      const n = q.toLowerCase();
      const score = (a) => (a.title.toLowerCase().includes(n) ? 6 : 0) + (a.abstract.toLowerCase().includes(n) ? 2 : 0) + ((a.tags || []).some((t) => t.toLowerCase().includes(n)) ? 3 : 0);
      items.sort((a, b) => score(b) - score(a) || b.score - a.score);
    } else {
      items.sort((a, b) => String(b.publishedAt || b.createdAt).localeCompare(String(a.publishedAt || a.createdAt)));
    }
    const total = items.length;
    const page = clampInt(ctx.query.page, 1, 1, 100000);
    const limit = clampInt(ctx.query.limit, 20, 1, 100);
    const start = (page - 1) * limit;
    const paged = items.slice(start, start + limit);
    if (q) {
      try { db.prepare('INSERT INTO search_logs(user_id, keyword, filters_json, created_at) VALUES(?,?,?,?)').run(viewer?.id || null, q.slice(0, 100), JSON.stringify(ctx.query), nowIso()); } catch {}
    }
    return sendJson(ctx.res, 200, { items: paged, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  });

  router.add('GET', '/api/articles/:id/revisions', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const ref = ctx.params.id;
    const row = db.prepare(`SELECT a.*, i.owner_id AS author_owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id
      WHERE (a.id=? OR a.article_no=?) AND a.deleted_at IS NULL`).get(ref, ref);
    if (!row) throw new AppError(404, 'article_not_found', '文章不存在或已撤回');
    const coowner = viewer ? db.prepare(`SELECT 1 FROM article_authors aa JOIN identities i ON i.id=aa.identity_id
      WHERE aa.article_id=? AND aa.status='accepted' AND i.owner_id=?`).get(row.id, viewer.id) : null;
    const canView = (row.status === 'published' && row.quality_state !== 'locked') || (viewer && (row.author_owner_id === viewer.id || !!coowner));
    if (!canView) throw new AppError(404, 'article_not_found', '文章不存在或不可见');
    const revisions = db.prepare(`SELECT r.version_no, r.title, r.subtitle, r.change_note, r.created_at, r.status_at_creation,
        u.nickname AS editor_name
      FROM article_revisions r LEFT JOIN users u ON u.id=r.created_by_user_id
      WHERE r.article_id=? ORDER BY r.version_no DESC LIMIT 30`).all(row.id).map((revision) => ({
      version: revision.version_no, title: revision.title, subtitle: revision.subtitle || '', changeNote: revision.change_note || '',
      createdAt: revision.created_at, status: revision.status_at_creation || '', editor: revision.editor_name || ''
    }));
    return sendJson(ctx.res, 200, { revisions });
  });

  router.add('GET', '/api/articles/:id', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const ref = ctx.params.id;
    const row = db.prepare(`SELECT a.*, i.owner_id AS author_owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id
      WHERE (a.id=? OR a.article_no=?) AND a.deleted_at IS NULL`).get(ref, ref);
    if (!row) throw new AppError(404, 'article_not_found', '文章不存在或已撤回');
    const coowner = viewer ? db.prepare(`SELECT 1 FROM article_authors aa JOIN identities i ON i.id=aa.identity_id
      WHERE aa.article_id=? AND aa.status='accepted' AND i.owner_id=?`).get(row.id, viewer.id) : null;
    const canView = (row.status === 'published' && row.quality_state !== 'locked') || (viewer && (row.author_owner_id === viewer.id || !!coowner));
    if (!canView) throw new AppError(404, 'article_not_found', '文章不存在或不可见');
    db.prepare('UPDATE articles SET views=views+1 WHERE id=?').run(row.id);
    if (viewer) {
      const viewerPrivacy = parseJson(viewer.privacy_json, {});
      if (viewerPrivacy.record_history !== false) {
        db.prepare(`INSERT INTO read_history(user_id, article_id, last_viewed_at, view_count) VALUES(?,?,?,1)
          ON CONFLICT(user_id, article_id) DO UPDATE SET last_viewed_at=excluded.last_viewed_at, view_count=view_count+1`).run(viewer.id, row.id, nowIso());
      }
    }
    const snap = buildSnapshot(viewer);
    const article = snap.articles.find((a) => a.id === row.id);
    const comments = article ? snap.state.comments[`article:${row.id}`] || [] : [];
    return sendJson(ctx.res, 200, { article, comments });
  });

  router.add('POST', '/api/articles', async (ctx) => {
    const user = requireWriter(ctx.req);
    const body = await readJsonBody(ctx.req);
    const title = requireString(body.title, '标题', 4, 120);
    const subtitle = optionalString(body.subtitle, '副标题', 200);
    const abstract = requireString(body.abstract, '摘要', 8, 600);
    const zone = assertEnum(body.zone, ZONE_KEYS, '分区');
    const identityId = requireString(body.identityId || body.authorIdentityId, '投稿身份', 1, 100);
    const identity = identityForPublish(user.id, identityId);
    if (zone === 'A' && identity.kind !== 'self') throw new AppError(422, 'identity_zone_mismatch', 'A 区只允许以本尊身份投稿');
    const tags = normalizeTags(body.tags);
    const isOriginal = body.original === false || body.original === '0' || body.original === 0 ? false : true;
    const sourceUrl = optionalUrl(body.sourceUrl || body.source_url, '原文链接');
    if (!isOriginal && !sourceUrl) throw new AppError(422, 'source_required', '转载 / 翻译文章必须填写原文链接');
    const downloadAllowed = body.downloadAllowed === true || body.download === true;
    const watermark = body.watermark === false ? false : true;
    let parsedBody = normalizeBody(body.body);
    let fileRecord = null;
    if (body.fileId) {
      fileRecord = db.prepare('SELECT * FROM files WHERE id=? AND owner_user_id=? AND deleted_at IS NULL').get(body.fileId, user.id);
      if (!fileRecord) throw new AppError(422, 'invalid_file', '正文文件不存在或不属于当前账号');
      if (!parsedBody.body && fileRecord.text_content) parsedBody = normalizeBody(fileRecord.text_content);
      if (!parsedBody.body && fileRecord.mime.startsWith('image/')) {
        parsedBody = { body: [{ t: 'fig', x: '<img class="article-upload-image" src="/api/files/' + fileRecord.id + '/raw" alt="' + String(title).replace(/[&<>"']/g, '') + '">' }], text: '' };
      } else if (!parsedBody.body && fileRecord.mime === 'application/pdf') {
        parsedBody = { body: [{ t: 'fig', x: '<iframe class="article-upload-pdf" src="/api/files/' + fileRecord.id + '/raw" title="PDF 原稿" style="width:100%;height:78vh;border:1px solid var(--rule)"></iframe>' }], text: '' };
      } else if (!parsedBody.body) {
        parsedBody = { body: [{ t: 'p', x: '作者已上传正文文件，当前未能自动抽取文本内容。请下载原稿或等待编辑处理。' }], text: '' };
      }
    }
    if (!parsedBody.body && !body.fileId) throw new AppError(422, 'body_required', '请填写正文或上传正文文件');

    // Validate citations and debate target.
    const citationRefs = Array.isArray(body.citations) ? body.citations.map((x) => String(x).trim().toUpperCase()).filter(Boolean) : [];
    const citationTargets = [];
    for (const ref of [...new Set(citationRefs)].slice(0, 20)) {
      const target = resolveTargetArticle(ref);
      if (!target) throw new AppError(422, 'citation_not_found', `引用文章不存在：${ref}`);
      citationTargets.push(target);
    }
    const wantsDebate = zone === 'D' || !!body.debateTarget;
    let debateTarget = null;
    if (zone === 'D') {
      const ref = String(body.debateTarget || '').trim().toUpperCase();
      if (!ref) throw new AppError(422, 'debate_target_required', 'D 区必须填写论战目标文章编号');
      debateTarget = resolveTargetArticle(ref);
      if (!debateTarget || debateTarget.status !== 'published') throw new AppError(422, 'debate_target_missing', '论战目标文章不存在或已隐藏');
      if (debateTarget.author_kind !== identity.kind) {
        throw new AppError(422, 'debate_identity_mismatch', '论战身份类别必须与被反驳文章的作者身份类别一致');
      }
      if (articleAuthorUserIds(debateTarget.id).some((ownerId) => blockBetween(user.id, ownerId))) {
        throw new AppError(403, 'blocked', '由于拉黑关系，无法向这篇文章发起论战');
      }
      if (citationTargets.some((t) => t.id === debateTarget.id)) { /* allowed, history keeps both */ }
    } else if (wantsDebate && body.debateTarget) {
      throw new AppError(422, 'debate_zone_required', '论战文章请选择 D 区');
    }

    const now = nowIso();
    const articleId = randomId('a_', 8);
    const no = articleNumber(zone, localDateString(), (n) => !!db.prepare('SELECT 1 FROM articles WHERE article_no=?').get(n));
    const score = currentRule().k * (0 - 0) / (0 + 0 + currentRule().c);
    const article = transaction(() => {
      db.prepare(`INSERT INTO articles(id, article_no, zone, title, subtitle, abstract, author_identity_id, body_json, body_text,
          references_text_json, source_url, source_file_id, watermark, download_allowed, is_original, status, quality_state,
          up_base, down_base, up_count, down_count, views, comment_count, score, published_at, created_at, updated_at, word_count)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        articleId, no, zone, title, subtitle, abstract, identity.id,
        parsedBody.body ? JSON.stringify(parsedBody.body) : null, parsedBody.text,
        JSON.stringify([]), sourceUrl, body.fileId || null, watermark ? 1 : 0, downloadAllowed ? 1 : 0, isOriginal ? 1 : 0,
        'pending', 'new', 0, 0, 0, 0, 0, 0, score, null, now, now, parsedBody.text.replace(/\s/g, '').length
      );
      db.prepare(`INSERT INTO article_authors(article_id, identity_id, role, status, invited_by_user_id, created_at, updated_at)
        VALUES(?,?,?,?,?,?,?)`).run(articleId, identity.id, 'primary', 'accepted', user.id, now, now);
      attachTags(articleId, tags);
      for (const target of citationTargets) insertArticleReference(articleId, 'cite', target);
      if (debateTarget) insertArticleReference(articleId, 'debate', debateTarget);
      db.prepare(`INSERT INTO article_revisions(article_id, version_no, title, subtitle, abstract, body_json, references_text_json,
          source_url, tags_json, change_note, created_by_user_id, created_at, status_at_creation)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        articleId, 1, title, subtitle, abstract, parsedBody.body ? JSON.stringify(parsedBody.body) : null, '[]',
        sourceUrl || null, JSON.stringify(tags), '首次投稿', user.id, now, 'pending'
      );
      if (body.submitJournal || body.applyJournal) {
        const cfp = db.prepare("SELECT * FROM journals WHERE status='cfp' AND deleted_at IS NULL ORDER BY sort_order DESC LIMIT 1").get();
        if (cfp) {
          db.prepare(`INSERT OR IGNORE INTO journal_submissions(id, journal_id, article_id, submitted_by_user_id, note, status, created_at, updated_at)
            VALUES(?,?,?,?,?,?,?,?)`).run(randomId('js_', 8), cfp.id, articleId, user.id, '', 'pending', now, now);
        }
      }
      db.prepare(`INSERT INTO notifications(id, user_id, kind, title, body, link, from_label, severity, created_at)
        VALUES(?,?,?,?,?,?,?,?,?)`).run(randomId('n_', 8), user.id, '审核', `投稿已受理：《${title}》`,
        `稿件已进入 ${zone} 区审核队列。你可以在“我的稿件”查看状态、审核意见并进行修改。`, `manuscripts.html?id=${articleId}`, '编辑部', 'info', now);
      return db.prepare('SELECT * FROM articles WHERE id=?').get(articleId);
    });
    const snap = buildSnapshot(user);
    return sendJson(ctx.res, 201, { article: snap.articles.find((a) => a.id === article.id) || null });
  });

  router.add('PATCH', '/api/articles/:id', async (ctx) => {
    const user = requireWriter(ctx.req);
    const row = db.prepare('SELECT * FROM articles WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!row) throw new AppError(404, 'article_not_found', '文章不存在');
    if (!isArticleOwner(user.id, row.id)) throw new AppError(403, 'forbidden', '只有作者可以修改本文');
    const body = await readJsonBody(ctx.req);
    const title = body.title != null ? requireString(body.title, '标题', 4, 120) : row.title;
    const subtitle = body.subtitle != null ? optionalString(body.subtitle, '副标题', 200) : row.subtitle;
    const abstract = body.abstract != null ? requireString(body.abstract, '摘要', 8, 600) : row.abstract;
    const tags = body.tags != null ? normalizeTags(body.tags) : db.prepare(`SELECT t.name FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=? ORDER BY at.position`).all(row.id).map((x) => x.name);
    let fileRecord = null;
    if (body.fileId) {
      fileRecord = db.prepare('SELECT * FROM files WHERE id=? AND owner_user_id=? AND deleted_at IS NULL').get(body.fileId, user.id);
      if (!fileRecord) throw new AppError(422, 'invalid_file', '正文文件不存在或不属于当前账号');
    }
    let parsedBody = body.body != null ? normalizeBody(body.body) : { body: parseJson(row.body_json, null), text: row.body_text || '' };
    if (fileRecord) {
      if (body.body == null) parsedBody = { body: null, text: '' };
      if (!parsedBody.body && fileRecord.text_content) parsedBody = normalizeBody(fileRecord.text_content);
      if (!parsedBody.body && fileRecord.mime.startsWith('image/')) {
        parsedBody = { body: [{ t: 'fig', x: '<img class="article-upload-image" src="/api/files/' + fileRecord.id + '/raw" alt="' + String(title).replace(/[&<>"']/g, '') + '">' }], text: '' };
      } else if (!parsedBody.body && fileRecord.mime === 'application/pdf') {
        parsedBody = { body: [{ t: 'fig', x: '<iframe class="article-upload-pdf" src="/api/files/' + fileRecord.id + '/raw" title="PDF 原稿" style="width:100%;height:78vh;border:1px solid var(--rule)"></iframe>' }], text: '' };
      } else if (!parsedBody.body) {
        parsedBody = { body: [{ t: 'p', x: '作者已上传正文文件，当前未能自动抽取文本内容。请下载原稿或等待编辑处理。' }], text: '' };
      }
    }
    const sourceUrl = body.sourceUrl != null ? optionalUrl(body.sourceUrl, '原文链接') : row.source_url;
    const isOriginal = body.original != null
      ? !(body.original === false || body.original === '0' || body.original === 0)
      : !!row.is_original;
    const downloadAllowed = body.downloadAllowed != null
      ? (body.downloadAllowed === true || body.downloadAllowed === '1' || body.downloadAllowed === 1)
      : !!row.download_allowed;
    if (!isOriginal && !sourceUrl) throw new AppError(422, 'source_required', '转载 / 翻译文章必须填写原文链接');
    const existingFile = fileRecord || (row.source_file_id
      ? db.prepare('SELECT id FROM files WHERE id=? AND deleted_at IS NULL').get(row.source_file_id)
      : null);
    if (!parsedBody.body && !existingFile) {
      throw new AppError(422, 'content_required', '文章缺少正文文件或正文内容，请补充后再提交审核');
    }
    const finalSourceFileId = fileRecord ? fileRecord.id : row.source_file_id;
    const now = nowIso();
    const version = (db.prepare('SELECT MAX(version_no) AS v FROM article_revisions WHERE article_id=?').get(row.id).v || 0) + 1;
    transaction(() => {
      db.prepare(`UPDATE articles SET title=?, subtitle=?, abstract=?, body_json=?, body_text=?, source_url=?, source_file_id=?, is_original=?, download_allowed=?, status='pending',
        updated_at=?, word_count=? WHERE id=?`).run(
        title, subtitle, abstract, parsedBody.body ? JSON.stringify(parsedBody.body) : null, parsedBody.text || '', sourceUrl || null,
        finalSourceFileId || null, isOriginal ? 1 : 0, downloadAllowed ? 1 : 0, now, (parsedBody.text || '').replace(/\s/g, '').length, row.id
      );
      if (body.tags != null) {
        db.prepare('DELETE FROM article_tags WHERE article_id=?').run(row.id);
        attachTags(row.id, tags);
      }
      db.prepare(`INSERT INTO article_revisions(article_id, version_no, title, subtitle, abstract, body_json, references_text_json,
          source_url, tags_json, change_note, created_by_user_id, created_at, status_at_creation)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        row.id, version, title, subtitle, abstract, parsedBody.body ? JSON.stringify(parsedBody.body) : null, row.references_text_json,
        sourceUrl || null, JSON.stringify(tags), optionalString(body.changeNote, '修改说明', 500) || '作者修改', user.id, now, 'pending'
      );
      db.prepare(`INSERT INTO notifications(id, user_id, kind, title, body, link, from_label, severity, created_at)
        VALUES(?,?,?,?,?,?,?,?,?)`).run(randomId('n_', 8), user.id, '审核', `修改稿已受理：《${title}》`,
        '修改后的文章已进入审核队列，审核通过后会重新公开展示。你可以在“我的稿件”查看审核意见。', `manuscripts.html?id=${row.id}`, '编辑部', 'info', now);
    });
    const snap = buildSnapshot(user);
    return sendJson(ctx.res, 200, { article: snap.articles.find((a) => a.id === row.id) || null });
  });

  router.add('DELETE', '/api/articles/:id', async (ctx) => {
    const user = requireUser(ctx.req);
    const row = db.prepare('SELECT * FROM articles WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!row) throw new AppError(404, 'article_not_found', '文章不存在');
    if (!isArticleOwner(user.id, row.id)) throw new AppError(403, 'forbidden', '只有作者可以撤回本文');
    const now = nowIso();
    db.prepare("UPDATE articles SET status='withdrawn', deleted_at=?, deletion_reason='作者撤回', updated_at=? WHERE id=?").run(now, now, row.id);
    return sendJson(ctx.res, 200, { ok: true });
  });

  router.add('POST', '/api/articles/:id/react', async (ctx) => {
    const user = requireUser(ctx.req);
    const body = await readJsonBody(ctx.req);
    const type = assertEnum(body.type, ['up','down'], '反应类型');
    const row = db.prepare('SELECT * FROM articles WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!row) throw new AppError(404, 'article_not_found', '文章不存在');
    if (row.status !== 'published') throw new AppError(422, 'not_published', '文章尚未发布，不能评分');
    if (isArticleOwner(user.id, row.id)) throw new AppError(422, 'own_article', '不能给自己的文章点赞或点踩');
    const now = nowIso();
    const result = transaction(() => {
      const existing = db.prepare('SELECT * FROM article_reactions WHERE article_id=? AND user_id=?').get(row.id, user.id);
      let me = null;
      if (!existing) {
        db.prepare('INSERT INTO article_reactions(article_id, user_id, type, valid, ip, user_agent, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?)')
          .run(row.id, user.id, type, 1, ctx.ip, ctx.ua, now, now);
        me = type;
      } else if (existing.type === type) {
        db.prepare('DELETE FROM article_reactions WHERE article_id=? AND user_id=?').run(row.id, user.id);
        me = null;
      } else {
        db.prepare('UPDATE article_reactions SET type=?, updated_at=? WHERE article_id=? AND user_id=?').run(type, now, row.id, user.id);
        me = type;
      }
      const up = Math.max(0, Number(row.up_count) + (me === 'up' ? 1 : 0) - (existing?.type === 'up' ? 1 : 0));
      const down = Math.max(0, Number(row.down_count) + (me === 'down' ? 1 : 0) - (existing?.type === 'down' ? 1 : 0));
      // The expression above does not account for switching up -> down correctly; recompute deltas explicitly.
      let newUp = Number(row.up_count), newDown = Number(row.down_count);
      if (existing) {
        if (existing.type === 'up') newUp--;
        else newDown--;
      }
      if (me === 'up') newUp++;
      else if (me === 'down') newDown++;
      newUp = Math.max(0, newUp); newDown = Math.max(0, newDown);
      const rule = currentRule();
      const q = qualityFor(newUp, newDown, rule, row.featured_override, row.manual_quality_state);
      db.prepare('UPDATE articles SET up_count=?, down_count=?, score=?, quality_state=?, updated_at=? WHERE id=?')
        .run(newUp, newDown, q.score, row.status === 'published' ? q.state : row.quality_state, now, row.id);
      if (q.state !== row.quality_state) {
        db.prepare(`INSERT INTO quality_events(article_id, event_type, previous_state, new_state, score, votes, rule_version_id, created_at, meta_json)
          VALUES(?,?,?,?,?,?,?,?,?)`).run(row.id, q.state, row.quality_state, q.state, q.score, q.votes, null, now, JSON.stringify({ trigger: 'reaction' }));
        const author = db.prepare('SELECT i.owner_id FROM identities i WHERE i.id=?').get(row.author_identity_id);
        if (author?.owner_id) {
          const notices = {
            featured: ['高分祝贺', `《${row.title}》评分达到 ${q.score.toFixed(1)}，已进入精品候选。`],
            warning: ['评分预警', `《${row.title}》当前评分 ${q.score.toFixed(1)}，请查看评论并考虑修改。`],
            locked: ['锁定通知', `《${row.title}》评分 ${q.score.toFixed(1)}，已进入锁定状态，可在修改后重新送审。`]
          };
          if (notices[q.state]) {
            db.prepare(`INSERT INTO notifications(id, user_id, kind, title, body, link, from_label, severity, created_at)
              VALUES(?,?,?,?,?,?,?,?,?)`).run(randomId('n_', 8), author.owner_id, '系统',
              notices[q.state][0], notices[q.state][1], `manuscripts.html?id=${row.id}`, '系统', q.state === 'featured' ? 'info' : 'warn', now);
          }
        }
      }
      return { me, up: newUp, down: newDown, score: q.score, quality: q.state };
    });
    return sendJson(ctx.res, 200, result);
  });

  router.add('POST', '/api/articles/:id/favorite', async (ctx) => {
    const user = requireUser(ctx.req);
    const row = db.prepare('SELECT id FROM articles WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!row) throw new AppError(404, 'article_not_found', '文章不存在');
    const existing = db.prepare('SELECT 1 FROM favorites WHERE user_id=? AND article_id=?').get(user.id, row.id);
    if (existing) db.prepare('DELETE FROM favorites WHERE user_id=? AND article_id=?').run(user.id, row.id);
    else db.prepare('INSERT INTO favorites(user_id, article_id, folder_id, created_at) VALUES(?,?,NULL,?)').run(user.id, row.id, nowIso());
    return sendJson(ctx.res, 200, { saved: !existing });
  });

  router.add('GET', '/api/history', async (ctx) => {
    const user = requireUser(ctx.req);
    const items = db.prepare(`SELECT h.article_id AS articleId, h.last_viewed_at AS lastViewedAt, h.view_count AS viewCount
        FROM read_history h JOIN articles a ON a.id=h.article_id
        JOIN identities i ON i.id=a.author_identity_id
        WHERE h.user_id=? AND a.deleted_at IS NULL AND (a.status='published' OR i.owner_id=?)
        ORDER BY h.last_viewed_at DESC LIMIT 100`).all(user.id, user.id);
    return sendJson(ctx.res, 200, { items, total: items.length });
  });

  router.add('DELETE', '/api/history', async (ctx) => {
    const user = requireUser(ctx.req);
    const result = db.prepare('DELETE FROM read_history WHERE user_id=?').run(user.id);
    return sendJson(ctx.res, 200, { ok: true, removed: Number(result.changes || 0) });
  });

  // 404 for unsupported methods on the article collection is handled in the server router.
}

module.exports = { register, ZONE_KEYS };
