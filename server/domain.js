'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { db, SERVER_DIR } = require('./db');
const { getBlockJournalEffect } = require('./blocking');

const SEED = JSON.parse(fs.readFileSync(path.join(SERVER_DIR, 'seed-data.json'), 'utf8'));
const ZONES = SEED.zones || [];

const ZONE_LABELS = {
  A: { name: '研究论文', en: 'RESEARCH ARTICLES' },
  B: { name: '评论与争鸣', en: 'CRITICAL ESSAYS' },
  C: { name: '设定档案', en: 'WORLDBUILDING ARCHIVE' },
  D: { name: '论战与回应', en: 'DEBATE & RESPONSE' },
  E: { name: '衍生创作', en: 'DERIVATIVE WRITING' }
};

function pad(n) { return String(n).padStart(2, '0'); }

function cnDateParts(value) {
  if (!value) return '0000-00-00 00:00:00';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const shifted = new Date(d.getTime() + 8 * 3600 * 1000);
  return shifted.toISOString().slice(0, 19).replace('T', ' ');
}

function fmtDate(value) { return value ? cnDateParts(value).slice(0, 10) : ''; }
function fmtDateTime(value) { return value ? cnDateParts(value).slice(0, 16) : ''; }
function fmtShortDate(value) {
  if (!value) return '';
  const s = cnDateParts(value);
  return s.slice(0, 10) === cnDateParts(new Date().toISOString()).slice(0, 10) ? s.slice(11, 16) : s.slice(5, 10);
}

function relativeTime(value) {
  if (!value) return '';
  const diff = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(diff)) return '';
  if (diff < 60 * 1000) return '刚刚';
  if (diff < 3600 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
  if (diff < 86400 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
  if (diff < 2 * 86400 * 1000) return '昨天 ' + cnDateParts(value).slice(11, 16);
  return fmtDate(value);
}

function articleUiStatus(row) {
  if (row.status === 'pending') return '待审核';
  if (row.status === 'rejected') return '已退回';
  if (row.status === 'withdrawn') return '已撤回';
  if (row.status === 'hidden') return '已隐藏';
  if (row.status === 'deleted') return '已删除';
  if (row.status === 'draft') return '草稿';
  switch (row.quality_state) {
    case 'featured': return '精品';
    case 'warning': return '预警';
    case 'locked': return '锁定';
    case 'normal': return '正常';
    case 'new': return '新稿';
    default: return '正常';
  }
}

function currentRule() {
  return db.prepare('SELECT * FROM rule_versions ORDER BY id DESC LIMIT 1').get() || {
    k: 12.5, c: 15, featured_threshold: 8, warning_threshold: -5, lock_threshold: -8, min_votes: 5, edit_window_hours: 72
  };
}

function qualityFor(up, down, rule, override, manualState) {
  const u = Number(up) || 0, d = Number(down) || 0;
  const score = rule.k * (u - d) / (u + d + rule.c);
  if (manualState && ['featured', 'normal', 'warning', 'locked'].includes(manualState)) {
    return { score, votes: u + d, state: manualState };
  }
  if (override !== null && override !== undefined) {
    return { score, votes: u + d, state: override ? 'featured' : 'normal' };
  }
  if (u + d < rule.min_votes) return { score, votes: u + d, state: 'new' };
  if (score > rule.featured_threshold) return { score, votes: u + d, state: 'featured' };
  if (score < rule.lock_threshold) return { score, votes: u + d, state: 'locked' };
  if (score < rule.warning_threshold) return { score, votes: u + d, state: 'warning' };
  return { score, votes: u + d, state: 'normal' };
}

function parseJson(value, fallback) {
  if (value == null) return fallback;
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return fallback; }
}

function buildSnapshot(viewer) {
  const now = new Date();
  const userRows = db.prepare(`SELECT u.*,
      (SELECT COUNT(*) FROM follows f WHERE f.followee_id = u.id) AS actual_followers,
      (SELECT COUNT(*) FROM follows f WHERE f.follower_id = u.id) AS actual_following
    FROM users u WHERE u.deleted_at IS NULL ORDER BY u.joined_at ASC`).all();

  const identityRows = db.prepare(`SELECT i.*,
      (SELECT COUNT(*) FROM article_authors aa JOIN articles a ON a.id=aa.article_id AND a.deleted_at IS NULL
        WHERE aa.identity_id=i.id AND aa.status='accepted') AS actual_works
    FROM identities i WHERE i.deleted_at IS NULL ORDER BY i.joined_at ASC`).all();

  const actualWorksByOwner = new Map();
  for (const i of db.prepare(`SELECT i.owner_id, SUM(CASE WHEN aa.article_id IS NOT NULL THEN 1 ELSE 0 END) AS n
      FROM identities i LEFT JOIN article_authors aa ON aa.identity_id=i.id AND aa.status='accepted'
      LEFT JOIN articles a ON a.id=aa.article_id AND a.deleted_at IS NULL
      WHERE i.deleted_at IS NULL GROUP BY i.owner_id`).all()) {
    actualWorksByOwner.set(i.owner_id, Number(i.n) || 0);
  }

  const usersMap = {};
  for (const u of userRows) {
    usersMap[u.id] = {
      id: u.id,
      name: u.nickname,
      handle: u.handle,
      avatar: u.avatar || String(u.nickname || '').slice(0, 1),
      color: u.color || 'c1',
      role: u.role_label || '读者',
      bio: u.bio || '',
      joined: fmtDate(u.joined_at),
      works: (Number(u.works_base) || 0) + (actualWorksByOwner.get(u.id) || 0),
      followers: (Number(u.followers_base) || 0) + (Number(u.actual_followers) || 0),
      following: (Number(u.following_base) || 0) + (Number(u.actual_following) || 0),
      status: u.status,
      titles: parseJson(u.titles_json, []),
      privacy: parseJson(u.privacy_json, {}),
      appearance: (() => { const settings = parseJson(u.settings_json, {}); return settings.appearance && typeof settings.appearance === 'object' ? settings.appearance : null; })(),
      ...(viewer && viewer.id === u.id ? {
        email: u.email, phone: u.phone,
        emailVerifiedAt: u.email_verified_at || null, phoneVerifiedAt: u.phone_verified_at || null,
        preferences: (() => { const settings = parseJson(u.settings_json, {}); return settings.preferences && typeof settings.preferences === 'object' ? settings.preferences : {}; })()
      } : {}),
      lastLogin: u.last_login_at ? fmtDateTime(u.last_login_at) : null
    };
  }

  const identityById = new Map();
  const identityList = [];
  for (const i of identityRows) {
    const owner = usersMap[i.owner_id] || { name: i.name, color: i.color, avatar: i.avatar };
    const row = {
      id: i.id,
      name: i.name,
      kind: i.kind,
      owner: i.owner_id,
      role: i.kind === 'virtual' ? '虚拟身份' : '本尊',
      desc: i.bio || '',
      works: (Number(i.works_base) || 0) + (Number(i.actual_works) || 0),
      since: fmtDate(i.joined_at),
      color: i.color || owner.color || 'c1',
      avatar: i.avatar || owner.avatar || String(i.name || '').slice(0, 1),
      bio: i.bio || '',
      frozenAt: i.frozen_at,
      deletedAt: i.deleted_at
    };
    identityById.set(i.id, { ...i, ...row });
    identityList.push(row);
  }

  const tagRows = db.prepare('SELECT * FROM tags ORDER BY name').all();
  const tagsById = new Map(tagRows.map((t) => [t.id, t]));
  const articleTagRows = db.prepare('SELECT * FROM article_tags ORDER BY article_id, position').all();
  const articleTags = new Map();
  for (const r of articleTagRows) {
    if (!articleTags.has(r.article_id)) articleTags.set(r.article_id, []);
    const tag = tagsById.get(r.tag_id);
    if (tag) articleTags.get(r.article_id).push(tag.name);
  }

  const journalRows = db.prepare('SELECT * FROM journals WHERE deleted_at IS NULL ORDER BY sort_order DESC, published_at DESC').all();
  const journalById = new Map(journalRows.map((j) => [j.id, j]));
  const journalArticleRows = db.prepare('SELECT * FROM journal_articles ORDER BY journal_id, position').all();
  const journalArticles = new Map();
  for (const r of journalArticleRows) {
    if (!journalArticles.has(r.journal_id)) journalArticles.set(r.journal_id, []);
    journalArticles.get(r.journal_id).push(r.article_id);
  }
  const articleJournal = new Map();
  for (const r of journalArticleRows) articleJournal.set(r.article_id, r.journal_id);

  const articleRows = db.prepare(`SELECT a.*, i.owner_id AS author_owner_id, i.name AS identity_name,
      i.kind AS identity_kind, i.avatar AS identity_avatar, i.color AS identity_color, i.deleted_at AS identity_deleted_at,
      i.deleted_alias AS identity_deleted_alias
    FROM articles a JOIN identities i ON i.id=a.author_identity_id
    WHERE a.deleted_at IS NULL ORDER BY COALESCE(a.published_at, a.created_at) DESC`).all();

  const coauthorRows = db.prepare(`SELECT aa.article_id, aa.identity_id, aa.role, aa.status, i.name, i.kind, i.avatar, i.color, i.owner_id
    FROM article_authors aa JOIN identities i ON i.id=aa.identity_id WHERE aa.status='accepted'`).all();
  const coauthorsByArticle = new Map();
  for (const r of coauthorRows) {
    if (!coauthorsByArticle.has(r.article_id)) coauthorsByArticle.set(r.article_id, []);
    coauthorsByArticle.get(r.article_id).push({
      id: r.identity_id, name: r.name, kind: r.kind, role: r.role,
      avatar: r.avatar, color: r.color, owner: r.owner_id
    });
  }

  const referenceRows = db.prepare('SELECT * FROM article_references ORDER BY id').all();
  const referencesByArc = new Map();
  for (const r of referenceRows) {
    if (!referencesByArc.has(r.article_id)) referencesByArc.set(r.article_id, []);
    referencesByArc.get(r.article_id).push(r);
  }
  const revisionByArticle = new Map();
  for (const r of db.prepare(`SELECT article_id, MAX(version_no) AS version_no, COUNT(*) AS revision_count
      FROM article_revisions GROUP BY article_id`).all()) {
    revisionByArticle.set(r.article_id, { versionNo: Number(r.version_no) || 1, revisionCount: Number(r.revision_count) || 0 });
  }
  const citedBy = new Map();
  for (const r of referenceRows) {
    const target = r.target_article_id;
    if (!target) continue;
    if (!citedBy.has(target)) citedBy.set(target, []);
    citedBy.get(target).push({ source: r.article_id, relation: r.relation, version: r.target_version_no || null });
  }

  const viewerReactionRows = viewer ? db.prepare('SELECT article_id, type FROM article_reactions WHERE user_id=?').all(viewer.id) : [];
  const viewerReactions = new Map(viewerReactionRows.map((r) => [r.article_id, r.type]));

  const viewerFavorites = viewer ? db.prepare('SELECT article_id FROM favorites WHERE user_id=?').all(viewer.id).map((r) => r.article_id) : [];
  const viewerFollows = viewer ? db.prepare('SELECT followee_id FROM follows WHERE follower_id=?').all(viewer.id).map((r) => r.followee_id) : [];
  const viewerBlocks = viewer ? db.prepare('SELECT blocked_user_id FROM blocks WHERE user_id=?').all(viewer.id).map((r) => r.blocked_user_id) : [];
  const viewerCallSubmissions = viewer ? db.prepare('SELECT DISTINCT article_id FROM journal_submissions WHERE submitted_by_user_id=?').all(viewer.id).map((r) => r.article_id) : [];

  function canViewArticle(a) {
    const isOwner = !!viewer && (a.author_owner_id === viewer.id
      || (coauthorsByArticle.has(a.id) && coauthorsByArticle.get(a.id).some((c) => c.owner === viewer.id)));
    if (a.status === 'published') {
      // Locked articles are hidden from ordinary readers but remain available to their authors.
      if (a.quality_state === 'locked') return isOwner;
      return true;
    }
    return isOwner;
  }

  const visibleArticles = articleRows.filter(canViewArticle);
  const visibleArticleIds = new Set(visibleArticles.map((a) => a.id));

  function authorForArticle(a) {
    const ident = identityById.get(a.author_identity_id);
    const owner = ident ? usersMap[ident.owner] : null;
    const name = a.identity_deleted_at ? (a.identity_deleted_alias || ('佚名' + String(a.id).slice(-6).toUpperCase())) : (ident?.name || a.identity_name || owner?.name || '佚名');
    const isSelf = a.identity_kind === 'self';
    return {
      id: isSelf ? a.author_owner_id : a.author_identity_id,
      identityId: a.author_identity_id,
      name,
      kind: isSelf ? 'self' : 'virtual',
      avatar: a.identity_avatar || owner?.avatar || String(name).slice(0, 1),
      color: a.identity_color || owner?.color || 'c1'
    };
  }

  function bodyForViewer(a) {
    const body = parseJson(a.body_json, null);
    if (!body) return null;
    // Guests only receive a short preview; full content requires a session.
    if (!viewer) {
      let paragraphs = 0;
      const preview = [];
      for (const block of body) {
        preview.push(block);
        if (block.t === 'p') paragraphs++;
        if (paragraphs >= 2) break;
      }
      return preview;
    }
    return body;
  }

  const articleList = visibleArticles.map((a) => {
    const author = authorForArticle(a);
    const refs = referencesByArc.get(a.id) || [];
    const cited = refs.map((r) => {
      if (r.target_article_id) return r.target_article_id;
      return r.target_article_no || '';
    }).filter(Boolean);
    const citedRefs = refs.filter((r) => r.relation === 'cite').map((r) => ({
      id: r.target_article_id || '', no: r.target_article_no || '', title: r.target_title_snapshot || '',
      version: r.target_version_no || null
    })).filter((r) => r.id || r.no);
    const citedByIds = (citedBy.get(a.id) || []).map((x) => x.source).filter((id) => visibleArticleIds.has(id));
    const citedByRefs = (citedBy.get(a.id) || []).filter((x) => visibleArticleIds.has(x.source)).map((x) => ({
      id: x.source, relation: x.relation, version: x.version
    }));
    const journalId = articleJournal.get(a.id);
    const journal = journalId ? journalById.get(journalId) : null;
    const coauthors = (coauthorsByArticle.get(a.id) || []).filter((c) => c.role !== 'primary').map((c) => ({
      id: c.kind === 'self' ? c.owner : c.id, identityId: c.id, name: c.name, kind: c.kind, avatar: c.avatar, color: c.color, owner: c.owner
    }));
    const isOwner = !!viewer && (a.author_owner_id === viewer.id || coauthors.some((c) => c.owner === viewer.id));
    return {
      id: a.id,
      no: a.article_no,
      zone: a.zone,
      title: a.title,
      subtitle: a.subtitle || '',
      abstract: a.abstract || '',
      author,
      coauthors,
      tags: articleTags.get(a.id) || [],
      up: Number(a.up_count) || 0,
      down: Number(a.down_count) || 0,
      views: Number(a.views) || 0,
      comments: Number(a.comment_count) || 0,
      date: fmtDate(a.published_at || a.created_at),
      publishedAt: a.published_at,
      createdAt: a.created_at,
      updatedAt: a.updated_at,
      featured: !!a.editor_featured,
      journal: journal ? journal.season : undefined,
      journalId: journal ? journal.id : undefined,
      status: articleUiStatus(a),
      statusKey: a.status,
      qualityState: a.quality_state,
      manualQualityState: a.manual_quality_state || null,
      revision: revisionByArticle.get(a.id) || { versionNo: 1, revisionCount: 0 },
      reviewNote: isOwner ? (a.review_note || '') : undefined,
      reviewedAt: isOwner ? (a.last_reviewed_at || null) : undefined,
      download: !!a.download_allowed,
      sourceFileId: a.source_file_id || null,
      original: !!a.is_original,
      sourceUrl: a.source_url || null,
      cited,
      citedRefs,
      citedBy: citedByIds,
      citedByRefs,
      body: bodyForViewer(a),
      refs: parseJson(a.references_text_json, []),
      reviewState: a.status === 'pending' ? '待审核' : a.status === 'rejected' ? '已退回' : a.status === 'published' ? '已通过' : articleUiStatus(a),
      isOwner,
      ownerUserId: a.author_owner_id,
      authorIdentityId: a.author_identity_id,
      wordCount: Number(a.word_count) || 0,
      score: Number(a.score) || 0,
      pinned: !!a.pinned,
      debateTarget: refs.find((r) => r.relation === 'debate')?.target_article_id || refs.find((r) => r.relation === 'debate')?.target_article_no || null
    };
  });

  // Comments, grouped in the shape used by the existing prototype store.
  const commentRows = db.prepare(`SELECT c.*, i.name AS identity_name, i.kind AS identity_kind, i.avatar AS identity_avatar, i.color AS identity_color,
      i.deleted_at AS identity_deleted_at, i.deleted_alias AS identity_deleted_alias, u.nickname AS user_nickname, u.avatar AS user_avatar, u.color AS user_color
    FROM comments c LEFT JOIN identities i ON i.id=c.author_identity_id LEFT JOIN users u ON u.id=c.author_user_id
    WHERE c.status IN ('visible','folded') ORDER BY c.created_at ASC`).all();
  const commentReactionRows = viewer ? db.prepare('SELECT comment_id, type FROM comment_reactions WHERE user_id=?').all(viewer.id) : [];
  const commentReactionMap = new Map(commentReactionRows.map((r) => [r.comment_id, r.type]));
  const commentsByScope = new Map();
  for (const c of commentRows) {
    if (c.scope_type === 'article' && !visibleArticleIds.has(c.scope_id)) continue;
    const key = c.scope_type + ':' + c.scope_id;
    if (!commentsByScope.has(key)) commentsByScope.set(key, []);
    commentsByScope.get(key).push(c);
  }

  function mapComment(c, replies) {
    const name = c.identity_deleted_at ? (c.identity_deleted_alias || ('佚名' + String(c.id).slice(-6).toUpperCase())) : (c.identity_name || c.author_name_snapshot || c.user_nickname || '佚名');
    return {
      id: c.id,
      name,
      avatar: c.identity_avatar || c.user_avatar || String(name).slice(0, 1),
      color: c.identity_color || c.user_color || 'c1',
      time: relativeTime(c.created_at),
      text: c.content,
      content: c.content,
      likes: Number(c.like_count) || 0,
      dislikes: Number(c.dislike_count) || 0,
      liked: commentReactionMap.get(c.id) === 'like',
      disliked: commentReactionMap.get(c.id) === 'dislike',
      status: c.status,
      replies: replies || []
    };
  }

  const storeComments = {};
  for (const [key, rows] of commentsByScope.entries()) {
    const byParent = new Map();
    for (const c of rows) {
      const p = c.parent_id || '';
      if (!byParent.has(p)) byParent.set(p, []);
      byParent.get(p).push(c);
    }
    const top = (byParent.get('') || []).slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const storeKey = key.startsWith('post:') ? 'channel:' + key.slice(5) : key;
    storeComments[storeKey] = top.map((c) => mapComment(c, (byParent.get(c.id) || []).slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).map((r) => mapComment(r, []))));
  }

  // Link ids exposed to the admin/ops area and to references.
  const postsRows = db.prepare(`SELECT p.*, i.name AS identity_name, i.kind AS identity_kind, i.avatar AS identity_avatar, i.color AS identity_color,
      i.owner_id AS identity_owner, i.deleted_at AS identity_deleted_at, i.deleted_alias AS identity_deleted_alias,
      u.nickname AS user_nickname, u.avatar AS user_avatar, u.color AS user_color
    FROM posts p LEFT JOIN identities i ON i.id=p.author_identity_id LEFT JOIN users u ON u.id=p.author_user_id
    WHERE p.deleted_at IS NULL AND p.status IN ('published','locked') ORDER BY p.created_at DESC`).all();

  const postList = postsRows.map((p) => {
    const name = p.identity_deleted_at ? (p.identity_deleted_alias || ('佚名' + String(p.id).slice(-6).toUpperCase())) : (p.identity_name || p.user_nickname || '佚名');
    const isSelf = p.identity_kind === 'self';
    return {
      id: p.id,
      title: p.title,
      author: {
        id: isSelf ? p.identity_owner : p.author_identity_id,
        identityId: p.author_identity_id,
        name,
        kind: isSelf ? 'self' : 'virtual',
        avatar: p.identity_avatar || p.user_avatar || String(name).slice(0, 1),
        color: p.identity_color || p.user_color || 'c1'
      },
      date: fmtDateTime(p.created_at),
      views: Number(p.view_count) || 0,
      likes: Number(p.like_count) || 0,
      comments: Number(p.comment_count) || 0,
      excerpt: p.excerpt || '',
      content: parseJson(p.body_json, []),
      linked: p.linked_article_id || null,
      status: p.status,
      pinned: !!p.pinned,
      locked: !!p.locked
    };
  });

  const channelReplies = postList.map((p) => {
    const top = (commentsByScope.get('post:' + p.id) || []).slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return {
      postId: p.id,
      unread: 0,
      replies: top.map((c) => {
        const m = mapComment(c, []);
        return { name: m.name, color: m.color, time: m.time, text: m.text, likes: m.likes };
      })
    };
  }).filter((x) => x.replies.length);

  const notificationRows = viewer ? db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC').all(viewer.id) : [];
  const notifications = notificationRows.map((n) => ({
    id: n.id, kind: n.kind, title: n.title, body: n.body, date: fmtDateTime(n.created_at),
    unread: !n.read_at, from: n.from_label || '', link: n.link || null
  }));

  let conversations = [];
  if (viewer) {
    const convRows = db.prepare(`SELECT c.*, cm.last_read_at FROM conversations c JOIN conversation_members cm ON cm.conversation_id=c.id AND cm.user_id=?
      ORDER BY c.updated_at DESC`).all(viewer.id);
    const memberRows = db.prepare('SELECT conversation_id, user_id FROM conversation_members').all();
    const msgRows = db.prepare('SELECT * FROM messages WHERE deleted_at IS NULL ORDER BY created_at ASC').all();
    conversations = convRows.map((c) => {
      const other = memberRows.find((m) => m.conversation_id === c.id && m.user_id !== viewer.id);
      const msgs = msgRows.filter((m) => m.conversation_id === c.id);
      const last = msgs[msgs.length - 1];
      const unread = msgs.filter((m) => m.sender_id !== viewer.id && (!c.last_read_at || new Date(m.created_at) > new Date(c.last_read_at))).length;
      return {
        id: c.id,
        userId: other ? other.user_id : '',
        unread,
        time: last ? fmtShortDate(last.created_at) : fmtDateTime(c.updated_at),
        messages: msgs.map((m) => ({
          from: m.sender_id === viewer.id ? 'me' : 'them',
          text: m.body,
          time: fmtShortDate(m.created_at)
        }))
      };
    });
  }

  const journals = journalRows.filter((j) => j.status === 'published' || j.status === 'archived').map((j) => {
    const editor = j.editor_identity_id ? identityById.get(j.editor_identity_id) : null;
    const articles = (journalArticles.get(j.id) || []).filter((id) => visibleArticleIds.has(id));
    return {
      id: j.id, issue: j.issue_no, season: j.season, theme: j.theme, en: j.en || '',
      date: fmtDate(j.published_at || j.created_at), pages: Number(j.pages) || 0,
      editor: editor?.name || '', intro: j.intro || '',
      colors: parseJson(j.cover_colors_json, ['#274136', '#101a14']),
      articles
    };
  });
  const cfpRow = journalRows.find((j) => j.status === 'cfp') || null;
  let currentCall = null;
  if (cfpRow) {
    const deadline = cfpRow.submission_deadline;
    const daysLeft = deadline ? Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000) : null;
    const editor = cfpRow.editor_identity_id ? identityById.get(cfpRow.editor_identity_id) : null;
    const actualSubmissions = db.prepare('SELECT COUNT(*) AS n FROM journal_submissions WHERE journal_id=?').get(cfpRow.id).n;
    currentCall = {
      id: cfpRow.id,
      issue: cfpRow.issue_no,
      season: cfpRow.season,
      theme: cfpRow.theme,
      deadline: fmtDate(cfpRow.submission_deadline),
      daysLeft,
      status: deadline && new Date(deadline) < new Date() ? '已结束' : '征稿中',
      submitted: (Number(cfpRow.submissions_base) || 0) + Number(actualSubmissions || 0),
      editor: editor?.name || '',
      en: cfpRow.en || 'CALL FOR PAPERS',
      colors: parseJson(cfpRow.cover_colors_json, ['#3b3420', '#141008']),
      intro: cfpRow.intro || '',
      cfpText: cfpRow.cfp_text || ''
    };
  }

  const reactions = {};
  for (const a of articleList) {
    reactions[a.id] = { me: viewerReactions.get(a.id) || null, up: a.up, down: a.down };
  }

  const state = {
    schemaVersion: 1,
    favorites: viewerFavorites.filter((id) => visibleArticleIds.has(id)),
    follows: viewerFollows,
    reactions,
    comments: storeComments,
    callSubmissions: viewerCallSubmissions,
    identities: null,
    articleAuthors: {},
    blocks: viewerBlocks
  };

  const auth = {
    loggedIn: !!viewer,
    user: viewer ? usersMap[viewer.id] : null
  };

  return {
    auth,
    state,
    config: { blockJournalEffect: getBlockJournalEffect() },
    scoring: (() => {
      const rule = currentRule();
      return { k: rule.k, c: rule.c, gold: rule.featured_threshold, warn: rule.warning_threshold, lock: rule.lock_threshold, min: rule.min_votes };
    })(),
    zones: ZONES,
    users: usersMap,
    people: [],
    identities: identityList,
    articles: articleList,
    journals,
    currentCall,
    posts: postList,
    channelReplies,
    notifications,
    conversations,
    _meta: { builtAt: now.toISOString(), articleCount: articleList.length, commentScopeCount: Object.keys(storeComments).length }
  };
}

module.exports = {
  ZONES, ZONE_LABELS, currentRule, qualityFor, buildSnapshot,
  fmtDate, fmtDateTime, fmtShortDate, relativeTime, articleUiStatus, parseJson
};
