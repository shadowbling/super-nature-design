'use strict';

const crypto = require('node:crypto');
const { db, nowIso, randomId, transaction } = require('../db');
const { AppError, sendJson, readJsonBody, optionalString, requireString } = require('../http');
const { requireAdmin, requirePermission, adminPermissions, hashPassword, verifyPassword, ADMIN_COOKIE, sessionToken, hashToken } = require('../auth');
const { buildSnapshot, currentRule, qualityFor, fmtDate, fmtDateTime, relativeTime, parseJson, articleUiStatus } = require('../domain');
const { adminJson } = require('./auth');
const moderation = require('../moderation');
const { sendKeyEmail } = require('../notify-email');
const { getBlockJournalEffect, setBlockJournalEffect } = require('../blocking');

const ADMIN_PERMISSION_CATALOG = [
  { key: 'review.read', label: '查看审核队列', group: '审核' },
  { key: 'review.write', label: '审核文章', group: '审核' },
  { key: 'content.read', label: '查看文章管理', group: '内容' },
  { key: 'content.write', label: '管理文章内容', group: '内容' },
  { key: 'community.read', label: '查看举报、申诉与拉黑关系', group: '社区' },
  { key: 'community.write', label: '处理举报、申诉、拉黑规则与用户处置', group: '社区' },
  { key: 'journal.read', label: '查看季刊管理', group: '季刊' },
  { key: 'journal.write', label: '管理季刊与应征稿件', group: '季刊' },
  { key: 'notifications.write', label: '发布公告与消息', group: '消息' },
  { key: 'users.read', label: '查看用户与身份', group: '用户' },
  { key: 'stats.read', label: '查看统计数据', group: '只读' },
  { key: 'audit.read', label: '查看审计日志', group: '只读' },
  { key: 'scoring.read', label: '查看评分规则', group: '只读' }
];

function normalizeRolePermissions(input) {
  if (!Array.isArray(input)) throw new AppError(422, 'validation_error', '权限列表格式不正确');
  const allowed = new Set(ADMIN_PERMISSION_CATALOG.map((p) => p.key));
  const keys = Array.from(new Set(input.filter((p) => typeof p === 'string')));
  if (keys.some((key) => !allowed.has(key))) throw new AppError(422, 'invalid_permission', '包含未知权限');
  return ADMIN_PERMISSION_CATALOG.map((p) => p.key).filter((key) => keys.includes(key));
}

function requireSuper(admin) {
  if (admin.role_id !== 'role_super') throw new AppError(403, 'forbidden', '仅超级管理员可以执行此操作');
}

function addAudit(admin, action, targetType, targetId, targetLabel, before, after, basis, req) {
  db.prepare(`INSERT INTO audit_logs(actor_type, actor_id, actor_name, actor_role, action, target_type, target_id, target_label,
      before_json, after_json, basis, ip, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    'admin', admin.id, admin.display_name, admin.role_name, action, targetType, targetId, targetLabel,
    before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after), basis || null,
    req?.ip || null, nowIso()
  );
}
function auditLevelFor(action) {
  if (/拒绝|封禁|删除|失败|异常/.test(action)) return 'danger';
  if (/审核通过|通过|恢复/.test(action)) return 'ok';
  if (/预警|锁定|申诉/.test(action)) return 'warn';
  return 'default';
}

function auditCategoryFor(action) {
  const s = String(action || '');
  if (/审核/.test(s)) return '审核';
  if (/举报|申诉|拉黑|封禁|禁言|警告|处置|限流|撤销处罚|隐藏内容|删除内容|删除评论|删除帖子/.test(s)) return '社区处置';
  return '系统';
}

const AUDIT_FIELD_LABELS = {
  status: '状态', zone: '分区', quality: '质量状态', manualQuality: '人工质量', title: '标题', subtitle: '副标题',
  abstract: '摘要', reason: '原因', pinned: '置顶', bodyPresent: '含正文', wordCount: '字数', tags: '关键词',
  email: '邮箱', phone: '手机', nickname: '昵称', name: '名称', role: '角色', works: '作品数', members: '成员数',
  permissions: '权限', reportId: '举报编号', targetId: '目标编号', format: '格式', count: '条数', filters: '筛选条件',
  journalId: '期号', position: '排序', revision: '版本', contentChanged: '内容已改', stateChanged: '状态已改'
};
const AUDIT_VALUE_LABELS = {
  status: { pending: '待审核', published: '已发布', rejected: '已退回', hidden: '已下架', withdrawn: '已撤回', deleted: '已删除', draft: '草稿' },
  quality: { new: '新稿', normal: '正常', featured: '精品', warning: '预警', locked: '锁定' },
  manualQuality: { featured: '精品', normal: '正常', warning: '预警', locked: '锁定', auto: '自动判定' },
  zone: { A: 'A 区', B: 'B 区', C: 'C 区', D: 'D 区', E: 'E 区' },
  bodyPresent: { true: '是', false: '否' }
};
function auditFieldLabel(key) {
  return AUDIT_FIELD_LABELS[key] || String(key).replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}
function auditValue(key, value) {
  if (value == null || value === '') return '空';
  if (Array.isArray(value)) return value.length ? value.slice(0, 6).map(String).join('、') : '无';
  if (typeof value === 'object') {
    try { return JSON.stringify(value).slice(0, 80); } catch { return '对象'; }
  }
  if (typeof value === 'boolean') return value ? '是' : '否';
  return AUDIT_VALUE_LABELS[key] && AUDIT_VALUE_LABELS[key][value] ? AUDIT_VALUE_LABELS[key][value] : String(value);
}
function summarizeAuditJson(json) {
  const data = parseJson(json, null);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return '';
  const keys = Object.keys(data).filter((key) => !['by', 'trigger', 'meta'].includes(key));
  keys.sort((a, b) => (a in AUDIT_FIELD_LABELS ? 0 : 1) - (b in AUDIT_FIELD_LABELS ? 0 : 1));
  const parts = keys.slice(0, 6).map((key) => `${auditFieldLabel(key)}：${auditValue(key, data[key])}`);
  return parts.join('；');
}
function auditDetailSummary(l) {
  if (l.basis) return l.basis;
  const before = parseJson(l.before_json, null);
  const after = parseJson(l.after_json, null);
  if (before && after && typeof before === 'object' && typeof after === 'object' && !Array.isArray(before) && !Array.isArray(after)) {
    const changed = Object.keys(after).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
    if (changed.length) {
      changed.sort((a, b) => (a in AUDIT_FIELD_LABELS ? 0 : 1) - (b in AUDIT_FIELD_LABELS ? 0 : 1));
      return changed.slice(0, 5).map((key) => `${auditFieldLabel(key)}：${auditValue(key, before[key])} → ${auditValue(key, after[key])}`).join('；');
    }
  }
  return summarizeAuditJson(l.after_json) || summarizeAuditJson(l.before_json) || '无补充说明';
}
function mapAuditRow(l) {
  const type = auditLevelFor(l.action);
  return {
    id: 'L-' + l.id, time: fmtDateTime(l.created_at).slice(5, 16), createdAt: l.created_at,
    actor: l.actor_name || l.actor_id || '系统', action: l.action, target: l.target_label || l.target_id || '',
    detail: auditDetailSummary(l), type, category: auditCategoryFor(l.action), ip: l.ip || '',
    actorId: l.actor_id || '', actorRole: l.actor_role || '', targetType: l.target_type || '', targetId: l.target_id || '',
    basis: l.basis || '', beforeJson: l.before_json || '', afterJson: l.after_json || ''
  };
}

function queryAuditRows(filters = {}) {
  const q = String(filters.q || '').trim().slice(0, 120);
  const level = String(filters.level || '').trim();
  const category = String(filters.category || '').trim();
  const date = String(filters.date || '').trim();
  if (level && !['ok', 'danger', 'warn', 'default'].includes(level)) throw new AppError(422, 'validation_error', '日志级别不合法');
  if (category && !['审核', '社区处置', '系统'].includes(category)) throw new AppError(422, 'validation_error', '日志分类不合法');
  const where = [];
  const params = [];
  if (q) {
    const like = `%${q}%`;
    where.push(`(actor_name LIKE ? OR actor_id LIKE ? OR action LIKE ? OR target_label LIKE ? OR target_id LIKE ? OR basis LIKE ? OR after_json LIKE ? OR before_json LIKE ? OR ip LIKE ?)`);
    params.push(like, like, like, like, like, like, like, like, like);
  }
  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new AppError(422, 'validation_error', '日期格式应为 YYYY-MM-DD');
    const start = new Date(date + 'T00:00:00+08:00');
    if (Number.isNaN(start.getTime())) throw new AppError(422, 'validation_error', '日期不合法');
    where.push('created_at >= ? AND created_at < ?');
    params.push(start.toISOString(), new Date(start.getTime() + 86400000).toISOString());
  }
  const rows = db.prepare(`SELECT * FROM audit_logs ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC`).all(...params);
  return rows.map(mapAuditRow).filter((row) => (!level || row.type === level) && (!category || row.category === category));
}

function notify(userId, kind, title, body, link) {
  if (!userId) return;
  db.prepare(`INSERT INTO notifications(id, user_id, kind, title, body, link, from_label, severity, created_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(randomId('n_', 8), userId, kind, title, body, link || null, '编辑部', 'info', nowIso());
}

function hasArticleBody(row) {
  const blocks = parseJson(row.body_json, null);
  return Array.isArray(blocks) && blocks.length > 0;
}

function normalizeAdminBody(input) {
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
    const t = ['p', 'h2', 'quote', 'fig'].includes(raw.t) ? raw.t : 'p';
    const x = raw.x.trim();
    if (!x) continue;
    blocks.push({ t, x });
  }
  return { body: blocks.length ? blocks : null, text: blocks.map((b) => b.x).join('\n') };
}

function normalizeAdminTags(input) {
  let source = [];
  if (Array.isArray(input)) source = input;
  else if (typeof input === 'string') source = input.split(/[,，]/);
  else if (input == null) source = [];
  else throw new AppError(422, 'validation_error', '关键词格式不正确');
  const tags = [];
  for (const raw of source) {
    const name = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!name) continue;
    if (name.length > 20) throw new AppError(422, 'validation_error', '单个关键词不能超过 20 个字符');
    if (!tags.includes(name)) tags.push(name);
    if (tags.length > 6) throw new AppError(422, 'validation_error', '最多填写 6 个关键词');
  }
  if (!tags.length) throw new AppError(422, 'validation_error', '至少填写 1 个关键词');
  return tags;
}

function tagIdForAdmin(name) {
  return 'tag_' + crypto.createHash('sha1').update(String(name)).digest('hex').slice(0, 12);
}

function replaceAdminTags(articleId, tags, now) {
  db.prepare('DELETE FROM article_tags WHERE article_id=?').run(articleId);
  tags.forEach((name, position) => {
    const existing = db.prepare('SELECT id FROM tags WHERE name=?').get(name);
    const id = existing ? existing.id : tagIdForAdmin(name);
    db.prepare('INSERT OR IGNORE INTO tags(id,name,created_at) VALUES(?,?,?)').run(id, name, now);
    db.prepare('INSERT OR IGNORE INTO article_tags(article_id,tag_id,position) VALUES(?,?,?)').run(articleId, id, position);
  });
}

function articleRevisionSummary(articleId) {
  return db.prepare(`SELECT r.version_no, r.title, r.subtitle, r.abstract, r.change_note, r.created_at, r.status_at_creation,
      u.nickname AS editor_name
    FROM article_revisions r LEFT JOIN users u ON u.id=r.created_by_user_id
    WHERE r.article_id=? ORDER BY r.version_no DESC LIMIT 30`).all(articleId).map((r) => ({
    version: r.version_no, title: r.title, subtitle: r.subtitle, abstract: r.abstract, changeNote: r.change_note || '',
    createdAt: r.created_at, status: r.status_at_creation || '', editor: r.editor_name || ''
  }));
}

function textFromBlocks(json) {
  const blocks = parseJson(json, []);
  if (!Array.isArray(blocks)) return '';
  return blocks.map((block) => {
    if (!block || typeof block !== 'object') return '';
    if (block.t === 'h2') return '## ' + String(block.x || '');
    if (block.t === 'quote') return '> ' + String(block.x || '');
    if (block.t === 'fig') return '[图表] ' + String(block.x || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return String(block.x || '');
  }).filter(Boolean).join('\n\n');
}
function targetContext(targetType, targetId) {
  const context = { type: targetType, id: targetId, found: false, label: '', rows: [], content: '', contentTruncated: false };
  const addRow = (label, value) => { if (value !== undefined && value !== null && value !== '') context.rows.push({ label, value: String(value) }); };
  const limitContent = (text) => {
    const value = String(text || '');
    if (value.length > 6000) { context.contentTruncated = true; return value.slice(0, 6000) + '\n…'; }
    return value;
  };
  if (targetType === 'article') {
    const row = db.prepare(`SELECT a.*, i.name AS author_name, i.owner_id AS author_owner_id, u.nickname AS owner_name
        FROM articles a JOIN identities i ON i.id=a.author_identity_id LEFT JOIN users u ON u.id=i.owner_id
        WHERE a.id=?`).get(targetId);
    if (!row) return context;
    context.found = true; context.label = row.title; context.title = row.title;
    context.author = row.owner_name || row.author_name || '未知作者';
    context.authorUserId = row.author_owner_id || null;
    addRow('文章编号', row.article_no);
    addRow('作者', context.author);
    addRow('分区', row.zone + ' 区');
    addRow('状态', articleUiStatus(row));
    addRow('投稿时间', fmtDateTime(row.created_at));
    if (row.published_at) addRow('发布时间', fmtDateTime(row.published_at));
    if (row.abstract) addRow('摘要', row.abstract);
    context.content = limitContent((row.body_text || '').trim() || textFromBlocks(row.body_json));
    return context;
  }
  if (targetType === 'comment') {
    const row = db.prepare(`SELECT c.*, i.name AS author_name, i.owner_id AS author_owner_id, u.nickname AS owner_name,
        a.title AS article_title, p.title AS post_title
        FROM comments c LEFT JOIN identities i ON i.id=c.author_identity_id LEFT JOIN users u ON u.id=c.author_user_id
        LEFT JOIN articles a ON c.scope_type='article' AND a.id=c.scope_id
        LEFT JOIN posts p ON c.scope_type='post' AND p.id=c.scope_id
        WHERE c.id=?`).get(targetId);
    if (!row) return context;
    context.found = true; context.label = String(row.content || '').slice(0, 120);
    context.title = row.article_title || row.post_title || '评论';
    context.author = row.author_name || row.owner_name || row.user_nickname || '未知用户';
    context.authorUserId = row.author_owner_id || row.author_user_id || null;
    addRow('评论者', context.author);
    addRow('所在文章', row.article_title || row.post_title || row.scope_id);
    addRow('状态', row.status);
    addRow('时间', fmtDateTime(row.created_at));
    context.content = limitContent(row.content || '');
    return context;
  }
  if (targetType === 'post') {
    const row = db.prepare(`SELECT p.*, i.name AS author_name, i.owner_id AS author_owner_id, u.nickname AS owner_name
        FROM posts p LEFT JOIN identities i ON i.id=p.author_identity_id LEFT JOIN users u ON u.id=p.author_user_id
        LEFT JOIN users u2 ON u2.id=i.owner_id WHERE p.id=?`).get(targetId);
    if (!row) return context;
    context.found = true; context.label = row.title; context.title = row.title;
    context.author = row.author_name || row.owner_name || '未知用户';
    context.authorUserId = row.author_owner_id || row.author_user_id || null;
    addRow('作者', context.author); addRow('状态', row.status); addRow('时间', fmtDateTime(row.created_at));
    context.content = limitContent(textFromBlocks(row.body_json) || row.excerpt || '');
    return context;
  }
  if (targetType === 'user') {
    const row = db.prepare('SELECT * FROM users WHERE id=?').get(targetId);
    if (!row) return context;
    context.found = true; context.label = row.nickname; context.title = row.nickname; context.author = row.nickname;
    context.authorUserId = row.id;
    addRow('昵称', row.nickname); addRow('账号', row.handle); addRow('状态', row.status); addRow('角色', row.role_label || '读者');
    addRow('加入时间', fmtDateTime(row.joined_at));
    if (row.bio) addRow('简介', row.bio);
    return context;
  }
  if (targetType === 'message') {
    const row = db.prepare(`SELECT m.*, c.id AS conversation_id, su.nickname AS sender_name, ru.nickname AS recipient_name
        FROM messages m LEFT JOIN conversations c ON c.id=m.conversation_id
        LEFT JOIN users su ON su.id=m.sender_id
        LEFT JOIN conversation_members cm ON cm.conversation_id=m.conversation_id AND cm.user_id<>m.sender_id
        LEFT JOIN users ru ON ru.id=cm.user_id WHERE m.id=?`).get(targetId);
    if (!row) return context;
    context.found = true; context.label = String(row.body || '').slice(0, 120);
    context.title = '私信消息'; context.author = row.sender_name || '未知用户'; context.authorUserId = row.sender_id || null;
    addRow('发送者', context.author); addRow('接收者', row.recipient_name || '—'); addRow('时间', fmtDateTime(row.created_at));
    context.content = limitContent(row.body || '');
    return context;
  }
  if (targetType === 'identity') {
    const row = db.prepare(`SELECT i.*, u.nickname AS owner_name FROM identities i LEFT JOIN users u ON u.id=i.owner_id WHERE i.id=?`).get(targetId);
    if (!row) return context;
    context.found = true; context.label = row.name; context.title = row.name; context.author = row.owner_name || '未知用户';
    context.authorUserId = row.owner_id || null;
    addRow('身份', row.name); addRow('类型', row.kind === 'virtual' ? '虚拟身份' : '本尊'); addRow('所有者', row.owner_name || '未知');
    addRow('状态', row.frozen_at ? '已冻结' : row.deleted_at ? '已删除' : '正常');
    if (row.bio) addRow('简介', row.bio);
    return context;
  }
  if (targetType === 'journal') {
    const row = db.prepare('SELECT * FROM journals WHERE id=?').get(targetId);
    if (!row) return context;
    context.found = true; context.label = row.season; context.title = row.season;
    addRow('期号', row.issue_no); addRow('主题', row.theme); addRow('状态', row.status); addRow('时间', fmtDateTime(row.created_at));
    if (row.intro) context.content = limitContent(row.intro);
    return context;
  }
  return context;
}
function adminArticleDetailJson(row) {
  const tags = db.prepare('SELECT t.name FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=? ORDER BY at.position').all(row.id).map((x) => x.name);
  const cited = db.prepare(`SELECT r.target_article_id, target.article_no, target.title
    FROM article_references r LEFT JOIN articles target ON target.id=r.target_article_id
    WHERE r.article_id=?`).all(row.id);
  const journal = row.journal_id ? db.prepare('SELECT season FROM journals WHERE id=?').get(row.journal_id) : null;
  return {
    id: row.id, no: row.article_no, title: row.title, subtitle: row.subtitle, abstract: row.abstract,
    zone: row.zone, status: articleUiStatus(row), statusKey: row.status, qualityState: row.quality_state,
    manualQualityState: row.manual_quality_state || null, pinned: !!row.pinned,
    author: { id: row.author_owner_id, name: row.author_name || row.owner_name || '佚名', kind: row.author_kind || 'self' },
    tags, body: parseJson(row.body_json, []), cited, reviewNote: row.review_note || '', journal: journal ? journal.season : null,
    original: !!row.is_original, sourceUrl: row.source_url || null, download: !!row.download_allowed,
    allowDebate: row.allow_debate !== 0, views: Number(row.views) || 0, up: Number(row.up_count) || 0, down: Number(row.down_count) || 0,
    comments: Number(row.comment_count) || 0, date: fmtDate(row.published_at || row.created_at), createdAt: row.created_at,
    updatedAt: row.updated_at, reviewedAt: row.last_reviewed_at || null, reviewedBy: row.last_reviewed_by || null,
    wordCount: Number(row.word_count) || 0, file: row.file_id ? { id: row.file_id, name: row.file_name || '', mime: row.file_mime || '', size: Number(row.file_size) || 0 } : null,
    revisions: articleRevisionSummary(row.id)
  };
}

const REPORT_ACTIONS = {
  dismiss: '忽略并关闭工单', delete: '删除内容', hide: '隐藏内容', warn: '警告作者',
  mute_1d: '禁言 1 天', mute_7d: '禁言 7 天', mute_permanent: '永久禁言', assign: '转交内容编辑'
};
const APPEAL_ACTIONS = { uphold: '维持原判', accept: '撤销处罚并恢复内容', assign: '转交内容编辑' };

function moderationCall(fn) {
  try { return fn(); } catch (error) {
    if (error.statusCode) throw new AppError(error.statusCode, 'moderation_error', error.message);
    throw error;
  }
}
function notifySanction(userId, sanction, reason) {
  if (!userId) return;
  if (sanction.type === 'warn') {
    notify(userId, '社区', '你收到一次社区警告', reason || sanction.reason || '请遵守社区规则。', 'settings.html');
  } else if (sanction.type === 'mute') {
    const until = sanction.permanent ? '永久' : (sanction.end_at ? fmtDateTime(sanction.end_at) : '未设定');
    notify(userId, '社区', '你的账号已被限流', `限流期间暂不能投稿、评论、发帖和发送私信。结束时间：${until}。原因：${sanction.reason}`, 'settings.html');
  } else if (sanction.type === 'ban') {
    notify(userId, '社区', '你的账号已被封禁', `原因：${sanction.reason}。${sanction.permanent ? '本次封禁为永久封禁。' : '结束时间：' + fmtDateTime(sanction.end_at)}`, 'settings.html');
  } else if (sanction.type === 'freeze_identity') {
    notify(userId, '社区', '你的一个身份已被冻结', `原因：${sanction.reason}。冻结期间该身份不能发布文章与评论。`, 'identities.html');
  }
}
function sanctionEmailData(sanction, reason) {
  const sanctionReason = reason || sanction.reason || '';
  if (sanction.type === 'warn') {
    return { action: '社区警告', detail: sanctionReason || '请遵守社区规则。' };
  }
  if (sanction.type === 'mute') {
    const until = sanction.permanent ? '永久' : (sanction.end_at ? fmtDateTime(sanction.end_at) : '未设定');
    return { action: '账号限流', detail: `结束时间：${until}。原因：${sanction.reason || sanctionReason}` };
  }
  if (sanction.type === 'ban') {
    return { action: '账号封禁', detail: `原因：${sanction.reason || sanctionReason}。${sanction.permanent ? '本次封禁为永久封禁。' : '结束时间：' + fmtDateTime(sanction.end_at)}` };
  }
  if (sanction.type === 'freeze_identity') {
    return { action: '身份冻结', detail: `原因：${sanction.reason || sanctionReason}。冻结期间该身份不能发布文章与评论。` };
  }
  return { action: '社区管理措施', detail: sanctionReason };
}

function sendSanctionEmail(userId, sanction, reason) {
  if (!userId) return;
  const data = sanctionEmailData(sanction, reason);
  void sendKeyEmail(userId, 'moderation', data);
}

function warningSuffix(note) { return note ? '：' + note : ''; }

function parseDateInput(value) {
  if (value == null || value === '') return null;
  const s = String(value);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00+08:00') : new Date(s);
  if (Number.isNaN(d.getTime())) throw new AppError(422, 'validation_error', '日期格式不正确');
  return d.toISOString();
}
function nextIssueNo() {
  const rows = db.prepare("SELECT issue_no FROM journals").all();
  let max = 0;
  for (const row of rows) {
    const m = String(row.issue_no || '').match(/(\d+)/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `总第 ${max + 1} 期`;
}
function journalPublishNotify(issue) {
  const articleOwners = db.prepare(`SELECT DISTINCT i.owner_id, a.title FROM journal_articles ja
      JOIN articles a ON a.id=ja.article_id JOIN identities i ON i.id=a.author_identity_id WHERE ja.journal_id=?`).all(issue.id);
  for (const row of articleOwners) {
    if (!row.owner_id) continue;
    notify(row.owner_id, '季刊', `《${row.title}》已收录进《${issue.theme}》`,
      `${issue.season}（${issue.issue_no}）已发布，你的文章已收录本期季刊。`, `journal.html?id=${issue.id}`);
  }
  const subscribers = db.prepare('SELECT user_id FROM journal_subscribers WHERE journal_id=?').all(issue.id);
  for (const sub of subscribers) {
    notify(sub.user_id, '季刊', `${issue.season}「${issue.theme}」已出刊`, '新一期季刊已经发布，点击查看目录。', `journal.html?id=${issue.id}`);
  }
}
function announcementMeta(id) { return JSON.stringify({ announcementId: id }); }
function broadcastAnnouncement(row) {
  const audience = parseJson(row.audience_json, {});
  const type = ['公告','站内信','审核通知'].includes(audience.type) ? audience.type : '公告';
  const kind = type === '审核通知' ? '审核' : '系统';
  const meta = announcementMeta(row.id);
  const users = db.prepare(`SELECT id FROM users WHERE deleted_at IS NULL AND status IN ('active','muted')`).all();
  const now = nowIso();
  const insert = db.prepare(`INSERT INTO notifications(id, user_id, kind, title, body, link, from_label, severity, created_at, meta_json)
    VALUES(?,?,?,?,?,?,?,?,?,?)`);
  for (const user of users) {
    insert.run(randomId('n_', 8), user.id, kind, row.title, row.body, 'mailbox.html?section=notices', row.sender_label || '编辑部', 'info', now, meta);
  }
  return users.length;
}
function syncAnnouncementNotifications(row) {
  const meta = announcementMeta(row.id);
  db.prepare('UPDATE notifications SET title=?, body=? WHERE meta_json=?').run(row.title, row.body, meta);
}
function removeAnnouncementNotifications(id) {
  db.prepare('DELETE FROM notifications WHERE meta_json=?').run(announcementMeta(id));
}
function announcementBody(input) {
  if (Array.isArray(input)) return input.map((p) => String(p || '').trim()).filter(Boolean).join('\n\n');
  return String(input || '').trim();
}
function announcementPublic(row) {
  const audience = parseJson(row.audience_json, {});
  return {
    id: row.id, type: ['公告','站内信','审核通知'].includes(audience.type) ? audience.type : '公告',
    title: row.title, body: announcementBody(row.body), status: row.status,
    sender: row.sender_label || '编辑部', publishedAt: row.published_at, createdAt: row.created_at
  };
}
function issueSanction(admin, userId, opts) {
  return moderationCall(() => moderation.issueSanction(admin.id, userId, opts));
}
function recalcQualityForRule(rule, admin) {
  const rows = db.prepare(`SELECT a.id, a.title, a.up_count, a.down_count, a.quality_state, a.featured_override, a.manual_quality_state, i.owner_id
      FROM articles a JOIN identities i ON i.id=a.author_identity_id
      WHERE a.status='published' AND a.deleted_at IS NULL`).all();
  let changed = 0;
  const now = nowIso();
  for (const a of rows) {
    const q = qualityFor(a.up_count, a.down_count, rule, a.featured_override, a.manual_quality_state);
    if (q.state === a.quality_state) continue;
    changed += 1;
    const eventType = q.state === 'featured' ? 'featured'
      : q.state === 'warning' ? 'warning'
      : q.state === 'locked' ? 'locked'
      : (a.quality_state === 'warning' || a.quality_state === 'locked') ? 'unlocked' : 'normal';
    db.prepare('UPDATE articles SET quality_state=?, updated_at=? WHERE id=?').run(q.state, now, a.id);
    db.prepare(`INSERT INTO quality_events(article_id, event_type, previous_state, new_state, score, votes, rule_version_id, created_at, meta_json)
      VALUES(?,?,?,?,?,?,?,?,?)`).run(a.id, eventType, a.quality_state, q.state, q.score, q.votes, rule.id, now, JSON.stringify({ by: admin.id }));
    if (['warning', 'locked', 'featured', 'unlocked'].includes(eventType)) {
      const label = eventType === 'featured' ? '精品' : eventType === 'warning' ? '预警' : eventType === 'locked' ? '锁定' : '恢复正常';
      notify(a.owner_id, '系统', `《${a.title}》评分状态更新为${label}`, `新的评分规则生效后，这篇文章的评分状态已更新。`, `manuscripts.html?id=${a.id}`);
    }
  }
  return changed;
}

function journalStatusLabel(status) {
  return status === 'cfp' ? '征稿中' : status === 'editing' ? '编校中' : status === 'archived' ? '已归档' : '已发布';
}
function journalSubmissionStatusLabel(status, articleStatus) {
  if (status === 'pending') return '等待文章审核';
  if (status === 'submitted') return articleStatus === 'published' ? '待季刊评审' : '等待文章审核';
  if (status === 'accepted') return '已收录';
  return '未收录';
}
function adminJournalData() {
  const rows = db.prepare('SELECT * FROM journals WHERE deleted_at IS NULL ORDER BY sort_order DESC, published_at DESC, created_at DESC').all();
  const articleLinks = db.prepare('SELECT journal_id, article_id FROM journal_articles ORDER BY journal_id, position').all();
  const byJournal = new Map();
  for (const link of articleLinks) {
    if (!byJournal.has(link.journal_id)) byJournal.set(link.journal_id, []);
    byJournal.get(link.journal_id).push(link.article_id);
  }
  const editorIds = [...new Set(rows.map((r) => r.editor_identity_id).filter(Boolean))];
  const editorMap = new Map();
  for (const id of editorIds) {
    const ident = db.prepare('SELECT name FROM identities WHERE id=?').get(id);
    if (ident) editorMap.set(id, ident.name);
  }
  const actualCounts = new Map();
  for (const c of db.prepare('SELECT journal_id, COUNT(*) AS n FROM journal_submissions GROUP BY journal_id').all()) actualCounts.set(c.journal_id, c.n);
  const journals = rows.map((j) => {
    const articles = byJournal.get(j.id) || [];
    return {
      id: j.id, issue: j.issue_no, season: j.season, theme: j.theme, en: j.en || 'CALL FOR PAPERS',
      date: fmtDate(j.published_at || j.expected_publish_at || j.created_at), pages: Number(j.pages) || 0,
      editor: j.editor_identity_id ? (editorMap.get(j.editor_identity_id) || '') : '', editorIdentityId: j.editor_identity_id || null,
      intro: j.intro || '', editorNote: j.editor_note || '', cfpText: j.cfp_text || '',
      colors: parseJson(j.cover_colors_json, ['#274136', '#101a14']), articles,
      status: j.status, statusLabel: journalStatusLabel(j.status),
      submissionDeadline: fmtDate(j.submission_deadline), expectedPublishAt: fmtDate(j.expected_publish_at),
      publishedAt: fmtDate(j.published_at), submissionCount: actualCounts.get(j.id) || 0,
      submissionsBase: Number(j.submissions_base) || 0,
      submissionTotal: (Number(j.submissions_base) || 0) + (actualCounts.get(j.id) || 0),
      sortOrder: j.sort_order || 0
    };
  });
  const cfp = rows.find((j) => j.status === 'cfp') || null;
  let currentCall = null;
  if (cfp) {
    const deadline = cfp.submission_deadline;
    const daysLeft = deadline ? Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000) : null;
    currentCall = {
      id: cfp.id, issue: cfp.issue_no, season: cfp.season, theme: cfp.theme,
      deadline: fmtDate(cfp.submission_deadline), daysLeft,
      status: deadline && new Date(deadline) < new Date() ? '已结束' : '征稿中',
      submitted: (Number(cfp.submissions_base) || 0) + (actualCounts.get(cfp.id) || 0),
      editor: cfp.editor_identity_id ? (editorMap.get(cfp.editor_identity_id) || '') : '',
      en: cfp.en || 'CALL FOR PAPERS',
      colors: parseJson(cfp.cover_colors_json, ['#3b3420', '#141008']),
      intro: cfp.intro || '', cfpText: cfp.cfp_text || ''
    };
  }
  const journalSubmissions = db.prepare(`SELECT js.*, j.season AS journal_season, j.theme AS journal_theme,
      a.title AS article_title, a.article_no, a.zone, a.status AS article_status, i.name AS author_name, u.nickname AS submitter_name
    FROM journal_submissions js JOIN journals j ON j.id=js.journal_id JOIN articles a ON a.id=js.article_id
    LEFT JOIN identities i ON i.id=a.author_identity_id LEFT JOIN users u ON u.id=js.submitted_by_user_id
    ORDER BY js.created_at DESC LIMIT 300`).all().map((s) => ({
    id: s.id, journalId: s.journal_id, journalSeason: s.journal_season, journalTheme: s.journal_theme,
    articleId: s.article_id, articleNo: s.article_no, title: s.article_title, zone: s.zone,
    author: s.author_name || '佚名', submitter: s.submitter_name || '作者', articleStatus: s.article_status,
    note: s.note || '', status: s.status, statusLabel: journalSubmissionStatusLabel(s.status, s.article_status),
    createdAt: s.created_at, reviewedAt: s.reviewed_at, reviewReason: s.review_reason
  }));
  return { journals, currentCall, journalSubmissions };
}

function buildBlockData() {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const cutoff = Date.now() - 7 * DAY_MS;
  const rows = db.prepare(`SELECT b.user_id AS blocker_id, b.blocked_user_id AS blocked_id, b.created_at,
      bu.nickname AS blocker_name, bu.handle AS blocker_handle, tu.nickname AS blocked_name, tu.handle AS blocked_handle
    FROM blocks b JOIN users bu ON bu.id=b.user_id JOIN users tu ON tu.id=b.blocked_user_id
    ORDER BY b.created_at ASC`).all().map((r) => ({ ...r, flags: [] }));
  const recent = rows.filter((r) => new Date(r.created_at).getTime() >= cutoff);
  const mark = (list, flag) => { for (const row of list) if (!row.flags.includes(flag)) row.flags.push(flag); };
  const groupsBy = (key) => {
    const map = new Map();
    for (const row of recent) {
      if (!map.has(row[key])) map.set(row[key], []);
      map.get(row[key]).push(row);
    }
    return map;
  };
  function* windowGroups(list) {
    const sorted = list.slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    for (let i = 0; i < sorted.length; i++) {
      const start = new Date(sorted[i].created_at).getTime();
      const group = sorted.filter((row) => {
        const t = new Date(row.created_at).getTime();
        return t >= start && t - start <= DAY_MS;
      });
      if (group.length >= 3) yield group;
    }
  }
  for (const list of groupsBy('blocker_id').values()) {
    for (const group of windowGroups(list)) {
      mark(group, '短时间内批量拉黑');
      const ids = [...new Set(group.map((r) => r.blocked_id))];
      if (ids.length >= 3) {
        const placeholders = ids.map(() => '?').join(',');
        const shared = db.prepare(`SELECT c.scope_id FROM comments c
          WHERE c.scope_type='article' AND c.status='visible' AND c.author_user_id IN (${placeholders})
          GROUP BY c.scope_id HAVING COUNT(DISTINCT c.author_user_id) >= 3 LIMIT 1`).get(...ids);
        if (shared) mark(group, '同一文章下多名评论者被拉黑');
      }
    }
  }
  for (const list of groupsBy('blocked_id').values()) {
    for (const group of windowGroups(list)) mark(group, '被多名用户集中拉黑');
  }
  const relations = rows.map((r) => ({
    blockerId: r.blocker_id, blockerName: r.blocker_name, blockerHandle: r.blocker_handle,
    blockedId: r.blocked_id, blockedName: r.blocked_name, blockedHandle: r.blocked_handle,
    createdAt: r.created_at, time: fmtDateTime(r.created_at), flags: r.flags, watch: r.flags.length > 0
  })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const watched = relations.filter((r) => r.watch);
  return {
    relations,
    summary: {
      total: relations.length,
      watch: watched.length,
      watchBlockers: new Set(watched.map((r) => r.blockerId)).size,
      watchTargets: new Set(watched.map((r) => r.blockedId)).size,
      windowDays: 7
    }
  };
}

function mergeDuplicateAccounts(admin, source, target, reason, ctx) {
  const now = nowIso();
  const summary = {};
  transaction(() => {
    const targetHasSelf = db.prepare("SELECT 1 FROM identities WHERE owner_id=? AND kind='self' AND deleted_at IS NULL").get(target.id);
    if (targetHasSelf) {
      db.prepare("UPDATE identities SET kind='virtual', role_label='虚拟身份', updated_at=? WHERE owner_id=? AND kind='self' AND deleted_at IS NULL").run(now, source.id);
    }
    summary.identities = db.prepare('UPDATE identities SET owner_id=?, updated_at=? WHERE owner_id=?').run(target.id, now, source.id).changes;

    const move = (key, table, column) => {
      summary[key] = db.prepare(`UPDATE ${table} SET ${column}=? WHERE ${column}=?`).run(target.id, source.id).changes;
    };
    move('comments', 'comments', 'author_user_id');
    move('posts', 'posts', 'author_user_id');
    move('files', 'files', 'owner_user_id');
    move('revisions', 'article_revisions', 'created_by_user_id');
    move('articleAuthorInvites', 'article_authors', 'invited_by_user_id');
    move('reports', 'reports', 'reporter_user_id');
    move('appeals', 'appeals', 'user_id');
    move('sanctions', 'sanctions', 'user_id');
    move('notifications', 'notifications', 'user_id');
    move('searchLogs', 'search_logs', 'user_id');
    move('journalSubmissions', 'journal_submissions', 'submitted_by_user_id');
    move('loginRecords', 'login_records', 'user_id');

    const journalSubs = db.prepare('SELECT journal_id, created_at FROM journal_subscribers WHERE user_id=?').all(source.id);
    for (const sub of journalSubs) {
      db.prepare('INSERT OR IGNORE INTO journal_subscribers(journal_id, user_id, created_at) VALUES(?,?,?)').run(sub.journal_id, target.id, sub.created_at);
    }
    db.prepare('DELETE FROM journal_subscribers WHERE user_id=?').run(source.id);

    const articleReactions = db.prepare('SELECT * FROM article_reactions WHERE user_id=?').all(source.id);
    summary.articleReactions = articleReactions.length;
    const affectedArticles = new Map();
    for (const reaction of articleReactions) {
      const existing = db.prepare('SELECT * FROM article_reactions WHERE article_id=? AND user_id=?').get(reaction.article_id, target.id);
      if (!existing) {
        db.prepare('UPDATE article_reactions SET user_id=?, updated_at=? WHERE article_id=? AND user_id=?').run(target.id, now, reaction.article_id, source.id);
        continue;
      }
      if (reaction.valid && !existing.valid) {
        db.prepare('UPDATE article_reactions SET type=?, valid=1, created_at=?, updated_at=?, ip=?, user_agent=? WHERE article_id=? AND user_id=?')
          .run(reaction.type, reaction.created_at, now, reaction.ip, reaction.user_agent, reaction.article_id, target.id);
      } else if (reaction.valid && existing.valid) {
        const delta = affectedArticles.get(reaction.article_id) || { up: 0, down: 0 };
        if (reaction.type === 'up') delta.up++; else delta.down++;
        affectedArticles.set(reaction.article_id, delta);
      }
      db.prepare('DELETE FROM article_reactions WHERE article_id=? AND user_id=?').run(reaction.article_id, source.id);
    }
    const rule = currentRule();
    for (const [articleId, delta] of affectedArticles) {
      const article = db.prepare('SELECT * FROM articles WHERE id=?').get(articleId);
      if (!article) continue;
      const up = Math.max(0, (Number(article.up_count) || 0) - delta.up);
      const down = Math.max(0, (Number(article.down_count) || 0) - delta.down);
      const quality = qualityFor(up, down, rule, article.featured_override, article.manual_quality_state);
      db.prepare('UPDATE articles SET up_count=?, down_count=?, score=?, quality_state=?, updated_at=? WHERE id=?').run(
        up, down, quality.score, article.status === 'published' ? quality.state : article.quality_state, now, article.id
      );
    }

    const commentReactions = db.prepare('SELECT comment_id, type FROM comment_reactions WHERE user_id=?').all(source.id);
    summary.commentReactions = commentReactions.length;
    for (const reaction of commentReactions) {
      const existing = db.prepare('SELECT 1 FROM comment_reactions WHERE comment_id=? AND user_id=?').get(reaction.comment_id, target.id);
      if (existing) {
        const column = reaction.type === 'like' ? 'like_count' : 'dislike_count';
        db.prepare(`UPDATE comments SET ${column}=CASE WHEN ${column}>0 THEN ${column}-1 ELSE 0 END, updated_at=? WHERE id=?`).run(now, reaction.comment_id);
        db.prepare('DELETE FROM comment_reactions WHERE comment_id=? AND user_id=?').run(reaction.comment_id, source.id);
      } else {
        db.prepare('UPDATE comment_reactions SET user_id=? WHERE comment_id=? AND user_id=?').run(target.id, reaction.comment_id, source.id);
      }
    }

    const postReactions = db.prepare('SELECT post_id, type FROM post_reactions WHERE user_id=?').all(source.id);
    summary.postReactions = postReactions.length;
    for (const reaction of postReactions) {
      const existing = db.prepare('SELECT 1 FROM post_reactions WHERE post_id=? AND user_id=?').get(reaction.post_id, target.id);
      if (existing) {
        if (reaction.type === 'like') db.prepare('UPDATE posts SET like_count=CASE WHEN like_count>0 THEN like_count-1 ELSE 0 END WHERE id=?').run(reaction.post_id);
        db.prepare('DELETE FROM post_reactions WHERE post_id=? AND user_id=?').run(reaction.post_id, source.id);
      } else {
        db.prepare('UPDATE post_reactions SET user_id=? WHERE post_id=? AND user_id=?').run(target.id, reaction.post_id, source.id);
      }
    }

    const following = db.prepare('SELECT followee_id, created_at FROM follows WHERE follower_id=?').all(source.id);
    const followers = db.prepare('SELECT follower_id, created_at FROM follows WHERE followee_id=?').all(source.id);
    db.prepare('DELETE FROM follows WHERE follower_id=? OR followee_id=?').run(source.id, source.id);
    for (const row of following) {
      if (row.followee_id !== target.id) db.prepare('INSERT OR IGNORE INTO follows(follower_id, followee_id, created_at) VALUES(?,?,?)').run(target.id, row.followee_id, row.created_at);
    }
    for (const row of followers) {
      if (row.follower_id !== target.id) db.prepare('INSERT OR IGNORE INTO follows(follower_id, followee_id, created_at) VALUES(?,?,?)').run(row.follower_id, target.id, row.created_at);
    }
    summary.followsMerged = following.length + followers.length;

    const sourceBlocks = db.prepare('SELECT blocked_user_id, created_at FROM blocks WHERE user_id=?').all(source.id);
    const blockedBySource = db.prepare('SELECT user_id, created_at FROM blocks WHERE blocked_user_id=?').all(source.id);
    db.prepare('DELETE FROM blocks WHERE user_id=? OR blocked_user_id=?').run(source.id, source.id);
    for (const row of sourceBlocks) {
      if (row.blocked_user_id !== target.id) db.prepare('INSERT OR IGNORE INTO blocks(user_id, blocked_user_id, created_at) VALUES(?,?,?)').run(target.id, row.blocked_user_id, row.created_at);
    }
    for (const row of blockedBySource) {
      if (row.user_id !== target.id) db.prepare('INSERT OR IGNORE INTO blocks(user_id, blocked_user_id, created_at) VALUES(?,?,?)').run(row.user_id, target.id, row.created_at);
    }
    summary.blocksMerged = sourceBlocks.length + blockedBySource.length;

    const sourceFolders = db.prepare('SELECT * FROM favorite_folders WHERE user_id=? ORDER BY sort_order, created_at').all(source.id);
    const folderMap = new Map();
    const duplicateFolders = [];
    for (const folder of sourceFolders) {
      const conflict = db.prepare('SELECT id FROM favorite_folders WHERE user_id=? AND lower(name)=lower(?)').get(target.id, folder.name);
      if (conflict) {
        folderMap.set(folder.id, conflict.id);
        duplicateFolders.push(folder.id);
      } else {
        folderMap.set(folder.id, folder.id);
      }
    }
    summary.favoriteFolders = sourceFolders.length;
    const sourceFavorites = db.prepare('SELECT * FROM favorites WHERE user_id=?').all(source.id);
    summary.favorites = sourceFavorites.length;
    for (const favorite of sourceFavorites) {
      const folderId = favorite.folder_id ? (folderMap.get(favorite.folder_id) || null) : null;
      const existing = db.prepare('SELECT * FROM favorites WHERE user_id=? AND article_id=?').get(target.id, favorite.article_id);
      if (existing) {
        if (!existing.folder_id && folderId) db.prepare('UPDATE favorites SET folder_id=? WHERE user_id=? AND article_id=?').run(folderId, target.id, favorite.article_id);
      } else {
        db.prepare('INSERT OR IGNORE INTO favorites(user_id, article_id, folder_id, created_at) VALUES(?,?,?,?)').run(target.id, favorite.article_id, folderId, favorite.created_at);
      }
    }
    db.prepare('DELETE FROM favorites WHERE user_id=?').run(source.id);
    for (const id of duplicateFolders) db.prepare('DELETE FROM favorite_folders WHERE id=?').run(id);
    db.prepare('UPDATE favorite_folders SET user_id=?, updated_at=? WHERE user_id=?').run(target.id, now, source.id);

    const sourceHistory = db.prepare('SELECT * FROM read_history WHERE user_id=?').all(source.id);
    summary.readHistory = sourceHistory.length;
    for (const item of sourceHistory) {
      const existing = db.prepare('SELECT * FROM read_history WHERE user_id=? AND article_id=?').get(target.id, item.article_id);
      if (existing) {
        const last = String(existing.last_viewed_at) >= String(item.last_viewed_at) ? existing.last_viewed_at : item.last_viewed_at;
        db.prepare('UPDATE read_history SET last_viewed_at=?, view_count=? WHERE user_id=? AND article_id=?').run(last, Number(existing.view_count) + Number(item.view_count), target.id, item.article_id);
      } else {
        db.prepare('INSERT INTO read_history(user_id, article_id, last_viewed_at, view_count) VALUES(?,?,?,?)').run(target.id, item.article_id, item.last_viewed_at, item.view_count);
      }
    }
    db.prepare('DELETE FROM read_history WHERE user_id=?').run(source.id);

    const sourceConversations = db.prepare('SELECT DISTINCT conversation_id FROM conversation_members WHERE user_id=?').all(source.id).map((r) => r.conversation_id);
    summary.conversations = sourceConversations.length;
    for (const conversationId of sourceConversations) {
      const conversation = db.prepare('SELECT * FROM conversations WHERE id=?').get(conversationId);
      if (!conversation) continue;
      const members = db.prepare('SELECT user_id, last_read_at, created_at FROM conversation_members WHERE conversation_id=?').all(conversationId);
      const memberIds = members.map((m) => m.user_id);
      const targetMember = memberIds.includes(target.id);
      if (targetMember) {
        db.prepare('UPDATE messages SET sender_id=? WHERE conversation_id=? AND sender_id=?').run(target.id, conversationId, source.id);
        if (members.length <= 2) {
          db.prepare('DELETE FROM messages WHERE conversation_id=?').run(conversationId);
          db.prepare('DELETE FROM conversation_members WHERE conversation_id=?').run(conversationId);
          db.prepare('DELETE FROM conversations WHERE id=?').run(conversationId);
        } else {
          db.prepare('DELETE FROM conversation_members WHERE conversation_id=? AND user_id=?').run(conversationId, source.id);
        }
        continue;
      }
      if (conversation.kind === 'dm' && members.length === 2) {
        const other = memberIds.find((id) => id !== source.id);
        const targetDm = other ? db.prepare(`SELECT c.id FROM conversations c
          JOIN conversation_members a ON a.conversation_id=c.id AND a.user_id=?
          JOIN conversation_members b ON b.conversation_id=c.id AND b.user_id=?
          WHERE c.kind='dm' AND c.id<>? LIMIT 1`).get(target.id, other, conversationId) : null;
        if (targetDm) {
          db.prepare('UPDATE messages SET conversation_id=?, sender_id=CASE WHEN sender_id=? THEN ? ELSE sender_id END WHERE conversation_id=?')
            .run(targetDm.id, source.id, target.id, conversationId);
          db.prepare('UPDATE conversations SET updated_at=? WHERE id=?').run(now, targetDm.id);
          db.prepare('DELETE FROM conversation_members WHERE conversation_id=?').run(conversationId);
          db.prepare('DELETE FROM conversations WHERE id=?').run(conversationId);
          continue;
        }
      }
      db.prepare('UPDATE conversation_members SET user_id=? WHERE conversation_id=? AND user_id=?').run(target.id, conversationId, source.id);
      db.prepare('UPDATE messages SET sender_id=? WHERE conversation_id=? AND sender_id=?').run(target.id, conversationId, source.id);
    }
    db.prepare('UPDATE messages SET sender_id=? WHERE sender_id=?').run(target.id, source.id);

    db.prepare('UPDATE users SET followers_base=followers_base+?, following_base=following_base+?, works_base=works_base+?, updated_at=? WHERE id=?')
      .run(Number(source.followers_base) || 0, Number(source.following_base) || 0, Number(source.works_base) || 0, now, target.id);

    db.prepare('DELETE FROM user_sessions WHERE user_id=?').run(source.id);
    db.prepare('DELETE FROM email_verification_codes WHERE user_id=? OR (email IS NOT NULL AND lower(email)=lower(?))').run(source.id, source.email || '');
    let mergedName;
    do { mergedName = '已合并账号' + randomId('', 4).replace(/[-_]/g, 'x'); } while (db.prepare('SELECT 1 FROM users WHERE nickname=? AND id<>?').get(mergedName, source.id));
    let mergedHandle;
    do { mergedHandle = 'merged_' + randomId('', 6).replace(/[-_]/g, 'x'); } while (db.prepare('SELECT 1 FROM users WHERE handle=? AND id<>?').get(mergedHandle, source.id));
    db.prepare(`UPDATE users SET nickname=?, handle=?, email=NULL, phone=NULL, password_hash=?, avatar=NULL, bio='', role_label='读者',
      status='deleted', email_verified_at=NULL, phone_verified_at=NULL, privacy_json='{}', settings_json=?, titles_json='[]',
      followers_base=0, following_base=0, works_base=0, last_login_at=NULL, last_login_ip=NULL, deleted_at=?, updated_at=? WHERE id=?`).run(
      mergedName, mergedHandle, hashPassword(randomId('merged_', 24)),
      JSON.stringify({ mergedInto: target.id, mergedAt: now, mergedByAdminId: admin.id }), now, now, source.id
    );

    addAudit(admin, '合并重复账号', 'user', source.id, source.nickname,
      { sourceId: source.id, targetId: target.id, sourceName: source.nickname, targetName: target.nickname },
      { ...summary, targetId: target.id }, reason, ctx.req);
    notify(target.id, '系统', '账号已合并', '管理员已将另一个账号并入你的账号，原有身份、文章、收藏与互动数据已转入。', 'settings.html');
  });
  return summary;
}

function adminBootstrap(admin) {
  const queueRows = db.prepare(`SELECT a.*, i.name AS author_name, i.kind AS author_kind, u.id AS author_user_id,
      f.id AS file_id, f.original_name AS file_name, f.mime AS file_mime, f.size AS file_size
    FROM articles a JOIN identities i ON i.id=a.author_identity_id LEFT JOIN users u ON u.id=i.owner_id
    LEFT JOIN files f ON f.id=a.source_file_id AND f.deleted_at IS NULL
    WHERE a.status='pending' AND a.deleted_at IS NULL ORDER BY a.created_at ASC`).all();
  const queue = queueRows.map((a) => {
    const tags = db.prepare('SELECT t.name FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=? ORDER BY at.position').all(a.id).map((x) => x.name);
    const cited = db.prepare(`SELECT r.target_article_id, target.article_no, target.title
      FROM article_references r LEFT JOIN articles target ON target.id=r.target_article_id
      WHERE r.article_id=?`).all(a.id);
    return {
      id: a.id, no: a.article_no, title: a.title, zone: a.zone, author: a.author_name || '佚名',
      authorUserId: a.author_user_id, kind: a.author_kind === 'virtual' ? '虚拟' : '本尊',
      time: relativeTime(a.created_at), createdAt: a.created_at, words: a.word_count, tags,
      abstract: a.abstract, body: parseJson(a.body_json, []), original: !!a.is_original,
      sourceUrl: a.source_url || null, cited,
      file: a.file_id ? { id: a.file_id, name: a.file_name || '', mime: a.file_mime || '', size: Number(a.file_size) || 0 } : null,
      status: '待审核'
    };
  });
  const users = db.prepare(`SELECT u.*, (SELECT COUNT(*) FROM identities i WHERE i.owner_id=u.id AND i.deleted_at IS NULL) AS identity_count,
      (SELECT COUNT(*) FROM admins ad WHERE ad.user_id=u.id) AS admin_count
    FROM users u WHERE u.deleted_at IS NULL ORDER BY u.joined_at ASC`).all().map((u) => {
    const settings = parseJson(u.settings_json, {});
    const abnormalInfo = settings.abnormal && settings.abnormal.active ? settings.abnormal : null;
    return {
      id: u.id, name: u.nickname, handle: u.handle, role: u.role_label || '作者', identities: u.identity_count,
      works: Number(u.works_base || 0) + db.prepare(`SELECT COUNT(*) AS n FROM article_authors aa JOIN identities i ON i.id=aa.identity_id JOIN articles a ON a.id=aa.article_id AND a.deleted_at IS NULL WHERE i.owner_id=? AND aa.status='accepted'`).get(u.id).n,
      status: u.status === 'muted' ? '限流' : u.status === 'banned' ? '封禁' : '正常',
      joined: fmtDate(u.joined_at), last: u.last_login_at ? fmtDateTime(u.last_login_at) : '—',
      email: u.email, phone: u.phone, joinedAt: u.joined_at, lastLoginAt: u.last_login_at || null,
      lastLoginIp: u.last_login_ip || '', emailVerifiedAt: u.email_verified_at || null, phoneVerifiedAt: u.phone_verified_at || null,
      isAdmin: Number(u.admin_count) > 0, abnormal: !!abnormalInfo, abnormalInfo
    };
  });
  const reports = db.prepare('SELECT * FROM reports ORDER BY created_at DESC').all().map((r) => ({
    id: r.id, target: r.target_label_snapshot || r.target_id, targetId: r.target_id, targetType: r.target_type,
    targetUserId: moderation.getTargetUserId(r.target_type, r.target_id),
    type: r.reason_code, reporter: r.reporter_label_snapshot || '用户', reason: r.reason_text || '',
    time: fmtDateTime(r.created_at).slice(5, 16), status: r.status === 'open' ? '待处理' : r.status === 'assigned' ? '处理中' : r.status === 'resolved' ? '已处理' : r.status === 'dismissed' ? '已驳回' : '已关闭',
    priority: r.priority || '中', assignee: r.assignee_admin_id, action: r.resolution || '', resolution: r.resolution || '',
    evidenceUrl: r.evidence_url || '', createdAt: r.created_at, priorityRaw: r.priority || '中'
  }));
  const appeals = db.prepare(`SELECT ap.*, u.nickname AS user_name FROM appeals ap LEFT JOIN users u ON u.id=ap.user_id ORDER BY ap.created_at DESC`).all().map((a) => ({
    id: a.id, user: a.user_name || '用户', userId: a.user_id, target: a.target_label_snapshot || a.target_id, targetId: a.target_id,
    targetType: a.target_type, sanctionId: a.sanction_id,
    reason: a.reason, time: fmtDateTime(a.created_at).slice(5, 16),
    status: a.status === 'open' ? '待复核' : a.status === 'reviewing' ? '处理中' : a.status === 'accepted' ? '已通过' : '已维持',
    action: a.resolution || '', resolution: a.resolution || '', evidenceUrl: a.evidence_url || '', createdAt: a.created_at
  }));
  const audit = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200').all().map(mapAuditRow);
  const messages = db.prepare('SELECT * FROM announcements ORDER BY created_at DESC').all().map((m) => {
    const audience = parseJson(m.audience_json, {});
    const type = ['公告','站内信','审核通知'].includes(audience.type) ? audience.type : '公告';
    const reach = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE meta_json LIKE ?').get(`%"announcementId":"${m.id}"%`).n;
    const status = m.status === 'draft' ? '草稿' : m.status === 'withdrawn' ? '已撤回' : (type === '公告' ? '已发布' : '已发送');
    return {
      id: m.id, type, title: m.title, status, date: fmtDateTime(m.published_at || m.created_at),
      reach: reach ? `${reach} 人` : (m.status === 'published' ? '已发送' : '—'), author: m.sender_label || '编辑部',
      body: String(m.body || '').split(/\n{2,}/).filter(Boolean)
    };
  });
  const roles = db.prepare(`SELECT r.*, (SELECT COUNT(*) FROM admins a WHERE a.role_id=r.id) AS members FROM admin_roles r ORDER BY r.level`).all().map((r, i) => ({
    id: r.id, name: r.name, level: r.level, desc: r.description, members: r.members, custom: r.id.startsWith('role_custom_'),
    permissions: parseJson(r.permissions_json, []), color: ['accent','pine','indigo','gold','violet','ink'][i % 6]
  }));
  const admins = db.prepare(`SELECT a.*, r.name AS role_name, r.level AS role_level FROM admins a JOIN admin_roles r ON r.id=a.role_id ORDER BY r.level, a.display_name`).all().map((a) => ({
    id: a.id, userId: a.user_id, username: a.username, name: a.display_name, roleId: a.role_id, role: a.role_name, level: a.role_level,
    status: a.status === 'active' ? '正常' : '禁用', email: a.email,
    since: fmtDate(a.created_at), lastLogin: a.last_login_at ? fmtDateTime(a.last_login_at) : '—'
  }));
  admins.push({ id: 'system', name: '系统', role: '审核模块', level: 0, status: '运行中', special: true, email: 'system@supernature.internal' });
  const loginRecords = db.prepare(`SELECT al.*, a.display_name FROM admin_login_records al LEFT JOIN admins a ON a.id=al.admin_id ORDER BY al.created_at DESC LIMIT 100`).all().map((l) => ({
    adminId: l.admin_id, name: l.display_name || l.username, time: fmtDateTime(l.created_at),
    ip: l.ip || '—', device: l.user_agent || '—', result: l.success ? '成功' : '失败'
  }));
  const ruleRows = db.prepare(`SELECT r.*, a.display_name AS created_by_name FROM rule_versions r
      LEFT JOIN admins a ON a.id=r.created_by_admin_id ORDER BY r.id DESC`).all().map((r) => ({
    id: r.id, version: r.version, k: r.k, c: r.c, featuredThreshold: r.featured_threshold,
    warningThreshold: r.warning_threshold, lockThreshold: r.lock_threshold, minVotes: r.min_votes,
    editWindowHours: r.edit_window_hours, changeNote: r.change_note, changeReason: r.change_reason,
    effectiveAt: r.effective_at, createdAt: r.created_at, createdBy: r.created_by_name || '系统'
  }));
  const scoring = { current: ruleRows[0] || null, history: ruleRows };
  const sanctions = db.prepare(`SELECT * FROM sanctions ORDER BY created_at DESC LIMIT 200`).all().map((s) => ({
    id: s.id, userId: s.user_id, type: s.type, scope: s.scope, targetId: s.target_id, reason: s.reason,
    startAt: s.start_at, endAt: s.end_at, permanent: !!s.permanent, status: s.status,
    issuedBy: s.issued_by_admin_id, createdAt: s.created_at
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
      status: articleUiStatus(a), statusKey: a.status, qualityState: a.quality_state,
      manualQualityState: a.manual_quality_state || null, pinned: !!a.pinned, reviewNote: a.review_note || '',
      hasBody: hasArticleBody(a), hasFile: !!a.source_file_id, createdAt: a.created_at, updatedAt: a.updated_at, tags: [],
      dateAdded: a.created_at
    };
  });
  const permissionKeys = adminPermissions(admin);
  const isSuperAdmin = admin.role_id === 'role_super' || permissionKeys.includes('*');
  const can = (...keys) => isSuperAdmin || keys.some((key) => permissionKeys.includes(key));
  const canReview = can('review.read', 'review.write');
  const canContent = can('content.read', 'content.write');
  const canCommunity = can('community.read', 'community.write');
  const canJournal = can('journal.read', 'journal.write');
  const canUsers = can('users.read');
  const canScoring = can('scoring.read');
  const canMessages = can('notifications.write');
  const canAudit = can('audit.read');
  const journalData = adminJournalData();
  const blockData = canCommunity ? buildBlockData() : { relations: [], summary: { total: 0, watch: 0, watchBlockers: 0, watchTargets: 0, windowDays: 7 } };
  return {
    articles: canContent ? allArticles : [],
    ...(canJournal ? journalData : { journals: [], currentCall: null, journalSubmissions: [] }),
    admins: isSuperAdmin ? admins : [],
    roles: isSuperAdmin ? roles : [],
    loginRecords: isSuperAdmin ? loginRecords : [],
    queue: canReview ? queue : [],
    reports: canCommunity ? reports : [],
    appeals: canCommunity ? appeals : [],
    blockRelations: blockData.relations,
    blockSummary: blockData.summary,
    blockJournalEffect: canCommunity ? getBlockJournalEffect() : 'fold',
    usersAdmin: canUsers ? users : [],
    audit: canAudit ? audit : [],
    messages: canMessages ? messages : [],
    sanctions: canCommunity ? sanctions : [],
    scoring: canScoring ? scoring : { current: null, history: [] },
    permissionCatalog: ADMIN_PERMISSION_CATALOG,
    metrics: { pending: pendingCount, today: todayCount, reports: openReports, active: activeUsers, pendingDelta: '—', todayDelta: '—', reportsDelta: '—', activeDelta: '—' },
    systemInfo: {
      uptime: '—', version: 'v4-api', status: '运行正常',
      lastUpdate: fmtDateTime(nowIso()), nextJob: '有效票变化时实时更新',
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

  router.add('GET', '/api/admin/audit', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'audit.read');
    const page = Math.max(1, Number.parseInt(ctx.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, Number.parseInt(ctx.query.limit, 10) || 50));
    const all = queryAuditRows({ q: ctx.query.q, level: ctx.query.level, category: ctx.query.category, date: ctx.query.date });
    const total = all.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, pages);
    return sendJson(ctx.res, 200, {
      items: all.slice((safePage - 1) * limit, safePage * limit), total, page: safePage, pages, limit
    });
  });

  router.add('GET', '/api/admin/audit/export', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requireSuper(admin);
    const format = String(ctx.query.format || 'csv').trim().toLowerCase();
    if (!['csv', 'json'].includes(format)) throw new AppError(422, 'validation_error', '导出格式只能是 csv 或 json');
    const filters = { q: ctx.query.q || '', level: ctx.query.level || '', category: ctx.query.category || '', date: ctx.query.date || '' };
    const logs = queryAuditRows(filters);
    const levelLabel = { ok: '成功', danger: '风险', warn: '警告', default: '记录' };
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const fileName = `audit-logs-${stamp}.${format}`;
    let body;
    let contentType;
    if (format === 'csv') {
      const cell = (value) => {
        let s = String(value == null ? '' : value);
        if (/^[=+\-@]/.test(s)) s = "'" + s;
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      };
      const header = ['日志号', '记录时间', '操作人', '动作', '分类', '级别', '目标', '详情', 'IP', '变更前', '变更后'];
      const lines = logs.map((l) => [l.id, l.createdAt, l.actor, l.action, l.category, levelLabel[l.type] || l.type, l.target, l.detail, l.ip, l.beforeJson, l.afterJson].map(cell).join(','));
      body = '\uFEFF' + [header.join(','), ...lines].join('\r\n') + '\r\n';
      contentType = 'text/csv; charset=utf-8';
    } else {
      body = JSON.stringify({
        exportedAt: new Date().toISOString(),
        exportedBy: { id: admin.id, name: admin.display_name, role: admin.role_name },
        format: 'json', count: logs.length, filters, logs
      }, null, 2);
      contentType = 'application/json; charset=utf-8';
    }
    addAudit(admin, `导出审计日志（${format.toUpperCase()}）`, 'audit', 'audit_logs', '审计日志', null,
      { format, count: logs.length, filters }, '仅超级管理员可导出', ctx.req);
    ctx.res.writeHead(200, {
      'Content-Type': contentType, 'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store'
    });
    ctx.res.end(body);
  });

  router.add('PATCH', '/api/admin/settings/block-journal-effect', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'community.write');
    const body = await readJsonBody(ctx.req);
    const effect = String(body.effect || body.value || '').trim();
    if (!['fold', 'notice'].includes(effect)) throw new AppError(422, 'validation_error', '季刊影响方式只能是 fold 或 notice');
    const before = getBlockJournalEffect();
    setBlockJournalEffect(effect);
    addAudit(admin, '修改拉黑对季刊的影响方式', 'settings', 'block_journal_effect', '拉黑对季刊的影响', { blockJournalEffect: before }, { blockJournalEffect: effect }, '管理员调整社区显示规则', ctx.req);
    return sendJson(ctx.res, 200, { ok: true, blockJournalEffect: effect });
  });

  router.add('POST', '/api/admin/auth/password', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    const body = await readJsonBody(ctx.req);
    const currentPassword = requireString(body.currentPassword, '当前密码', 1, 128);
    const newPassword = requireString(body.newPassword, '新密码', 8, 128);
    if (body.confirmPassword != null && String(body.confirmPassword) !== newPassword) {
      throw new AppError(422, 'password_mismatch', '两次输入的新密码不一致');
    }
    if (!verifyPassword(currentPassword, admin.password_hash)) throw new AppError(403, 'wrong_password', '当前密码不正确');
    if (currentPassword === newPassword) throw new AppError(422, 'same_password', '新密码不能与当前密码相同');
    const now = nowIso();
    const token = sessionToken(ctx.req, ADMIN_COOKIE);
    const keepHash = token ? hashToken(token) : null;
    transaction(() => {
      db.prepare('UPDATE admins SET password_hash=?, updated_at=? WHERE id=?').run(hashPassword(newPassword), now, admin.id);
      if (keepHash) db.prepare('DELETE FROM admin_sessions WHERE admin_id=? AND token_hash<>?').run(admin.id, keepHash);
      else db.prepare('DELETE FROM admin_sessions WHERE admin_id=?').run(admin.id);
      addAudit(admin, '修改管理员密码', 'admin', admin.id, admin.display_name, null, null, '本人修改', ctx.req);
    });
    return sendJson(ctx.res, 200, { ok: true });
  });

  router.add('POST', '/api/admin/admins/:id/password', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requireSuper(admin);
    const target = db.prepare('SELECT * FROM admins WHERE id=?').get(ctx.params.id);
    if (!target) throw new AppError(404, 'admin_not_found', '管理员不存在');
    if (target.id === admin.id) throw new AppError(422, 'use_self_password', '修改自己的密码请使用“改密”入口');
    const body = await readJsonBody(ctx.req);
    const newPassword = requireString(body.newPassword, '新密码', 8, 128);
    if (body.confirmPassword != null && String(body.confirmPassword) !== newPassword) {
      throw new AppError(422, 'password_mismatch', '两次输入的新密码不一致');
    }
    if (verifyPassword(newPassword, target.password_hash)) throw new AppError(422, 'same_password', '新密码不能与当前密码相同');
    const now = nowIso();
    transaction(() => {
      db.prepare('UPDATE admins SET password_hash=?, updated_at=? WHERE id=?').run(hashPassword(newPassword), now, target.id);
      db.prepare('DELETE FROM admin_sessions WHERE admin_id=?').run(target.id);
      addAudit(admin, '重置管理员密码', 'admin', target.id, target.display_name, null, null, null, ctx.req);
    });
    return sendJson(ctx.res, 200, { ok: true });
  });

  router.add('GET', '/api/admin/articles/:id', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    const perms = adminPermissions(admin);
    if (!(admin.role_id === 'role_super' || perms.includes('*') || perms.includes('content.read') || perms.includes('content.write'))) {
      throw new AppError(403, 'forbidden', '当前管理员没有权限查看文章详情');
    }
    const row = db.prepare(`SELECT a.*, i.name AS author_name, i.kind AS author_kind, i.owner_id AS author_owner_id,
        u.nickname AS owner_name, f.id AS file_id, f.original_name AS file_name, f.mime AS file_mime, f.size AS file_size
      FROM articles a JOIN identities i ON i.id=a.author_identity_id
      LEFT JOIN users u ON u.id=i.owner_id
      LEFT JOIN files f ON f.id=a.source_file_id AND f.deleted_at IS NULL
      WHERE (a.id=? OR a.article_no=?) AND a.deleted_at IS NULL`).get(ctx.params.id, ctx.params.id);
    if (!row) throw new AppError(404, 'article_not_found', '文章不存在');
    return sendJson(ctx.res, 200, { article: adminArticleDetailJson(row) });
  });

  router.add('PATCH', '/api/admin/articles/:id', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'content.write');
    const row = db.prepare(`SELECT a.*, i.name AS author_name, i.kind AS author_kind, i.owner_id AS author_owner_id,
        u.nickname AS owner_name, f.id AS file_id, f.original_name AS file_name, f.mime AS file_mime, f.size AS file_size
      FROM articles a JOIN identities i ON i.id=a.author_identity_id
      LEFT JOIN users u ON u.id=i.owner_id
      LEFT JOIN files f ON f.id=a.source_file_id AND f.deleted_at IS NULL
      WHERE a.id=? AND a.deleted_at IS NULL`).get(ctx.params.id);
    if (!row) throw new AppError(404, 'article_not_found', '文章不存在');
    const body = await readJsonBody(ctx.req);
    const now = nowIso();
    const reason = optionalString(body.reason || body.note, '操作说明', 1000);
    const changeNote = optionalString(body.changeNote, '修订说明', 500);
    const currentTags = db.prepare('SELECT t.name FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=? ORDER BY at.position').all(row.id).map((x) => x.name);
    const currentBody = parseJson(row.body_json, null);
    const currentBodyText = row.body_text || '';
    let nextTitle = row.title;
    let nextSubtitle = row.subtitle || '';
    let nextAbstract = row.abstract;
    let nextBody = currentBody;
    let nextBodyText = currentBodyText;
    let nextTags = currentTags;
    if (body.title != null) nextTitle = requireString(body.title, '标题', 4, 120);
    if (body.subtitle != null) nextSubtitle = optionalString(body.subtitle, '副标题', 200);
    if (body.abstract != null) nextAbstract = requireString(body.abstract, '摘要', 8, 600);
    if (body.body != null) {
      const parsed = normalizeAdminBody(body.body);
      nextBody = parsed.body;
      nextBodyText = parsed.text;
    }
    if (body.tags != null) nextTags = normalizeAdminTags(body.tags);
    const contentChanged = nextTitle !== row.title || nextSubtitle !== (row.subtitle || '')
      || nextAbstract !== row.abstract || JSON.stringify(nextBody) !== JSON.stringify(currentBody)
      || nextBodyText !== currentBodyText || JSON.stringify(nextTags) !== JSON.stringify(currentTags);
    const hasBody = Array.isArray(nextBody) && nextBody.length > 0;
    const hasFile = !!row.file_id;
    let nextZone = row.zone;
    let zoneChanged = false;
    if (body.zone != null) {
      nextZone = String(body.zone);
      if (!['A', 'B', 'C', 'D', 'E'].includes(nextZone)) throw new AppError(422, 'validation_error', '分区不合法');
      zoneChanged = nextZone !== row.zone;
      if (zoneChanged && !reason) throw new AppError(422, 'reason_required', '调整分区必须填写操作说明');
    }
    let nextPinned = !!row.pinned;
    let pinChanged = false;
    if (body.pinned != null) {
      if (![true, false, 0, 1].includes(body.pinned)) throw new AppError(422, 'validation_error', '置顶参数格式不正确');
      nextPinned = !!body.pinned;
      pinChanged = nextPinned !== !!row.pinned;
    }
    let nextStatus = row.status;
    let statusChanged = false;
    if (body.status != null) {
      const requested = String(body.status);
      if (!['published', 'hidden'].includes(requested)) throw new AppError(422, 'validation_error', '文章状态只能设为已发布或已下架');
      if (requested !== row.status) {
        if (requested === 'published' && row.status !== 'hidden') throw new AppError(422, 'invalid_status', '只有已下架文章可以恢复发布；待审核稿件请使用审核队列');
        if (requested === 'hidden' && row.status !== 'published') throw new AppError(422, 'invalid_status', '只有已发布文章可以下架');
        nextStatus = requested;
        statusChanged = true;
      }
    }
    let nextManual = row.manual_quality_state || null;
    let manualProvided = false;
    let manualChanged = false;
    if (Object.prototype.hasOwnProperty.call(body, 'manualQuality')) {
      manualProvided = true;
      const requested = body.manualQuality;
      if (requested == null || requested === '' || requested === 'auto') nextManual = null;
      else if (['featured', 'normal', 'warning', 'locked'].includes(requested)) nextManual = requested;
      else throw new AppError(422, 'validation_error', '质量状态不合法');
      manualChanged = nextManual !== (row.manual_quality_state || null);
      if (manualChanged && !reason) throw new AppError(422, 'reason_required', '人工调整质量状态必须填写操作说明');
    }
    if (nextPinned && nextStatus !== 'published') throw new AppError(422, 'invalid_status', '只有已发布文章可以置顶');
    if (statusChanged && nextStatus === 'published' && !hasBody && !hasFile) throw new AppError(422, 'content_required', '文章缺少正文文件与正文内容，不能恢复发布');
    if (body.body != null && !hasBody && !hasFile && ['published', 'pending'].includes(nextStatus)) throw new AppError(422, 'content_required', '文章必须保留正文文件或正文内容');
    if (statusChanged && !reason) throw new AppError(422, 'reason_required', '调整文章状态必须填写操作说明');
    const stateChanged = zoneChanged || pinChanged || manualChanged || statusChanged;
    if (!contentChanged && !stateChanged) throw new AppError(422, 'no_changes', '没有可保存的修改');
    const qualityRule = currentRule();
    let nextQuality = row.quality_state;
    let qualityChanged = false;
    if (manualChanged) {
      const q = qualityFor(row.up_count, row.down_count, qualityRule, row.featured_override, nextManual);
      nextQuality = q.state;
      qualityChanged = nextQuality !== row.quality_state;
    }
    if (statusChanged && nextStatus === 'published') {
      const q = qualityFor(row.up_count, row.down_count, qualityRule, row.featured_override, nextManual);
      if (q.state !== nextQuality) { nextQuality = q.state; qualityChanged = true; }
    }
    const version = (db.prepare('SELECT MAX(version_no) AS v FROM article_revisions WHERE article_id=?').get(row.id).v || 0) + 1;
    const owner = db.prepare('SELECT owner_id FROM identities WHERE id=?').get(row.author_identity_id);
    transaction(() => {
      const sets = [];
      const vals = [];
      if (contentChanged) {
        sets.push('title=?', 'subtitle=?', 'abstract=?', 'body_json=?', 'body_text=?', 'word_count=?');
        vals.push(nextTitle, nextSubtitle, nextAbstract, hasBody ? JSON.stringify(nextBody) : null, nextBodyText,
          (nextBodyText || '').replace(/\s/g, '').length);
      }
      if (zoneChanged) { sets.push('zone=?'); vals.push(nextZone); }
      if (pinChanged) { sets.push('pinned=?'); vals.push(nextPinned ? 1 : 0); }
      if (statusChanged) {
        sets.push('status=?');
        vals.push(nextStatus);
        if (nextStatus === 'published') { sets.push('published_at=COALESCE(published_at, ?)'); vals.push(now); }
      }
      if (manualChanged) { sets.push('manual_quality_state=?'); vals.push(nextManual); }
      if (qualityChanged) { sets.push('quality_state=?'); vals.push(nextQuality); }
      if (reason && (manualChanged || statusChanged || zoneChanged)) {
        sets.push('review_note=?', 'last_reviewed_at=?', 'last_reviewed_by=?');
        vals.push(reason, now, admin.id);
      }
      sets.push('updated_at=?');
      vals.push(now);
      db.prepare(`UPDATE articles SET ${sets.join(', ')} WHERE id=?`).run(...vals, row.id);
      if (contentChanged) {
        replaceAdminTags(row.id, nextTags, now);
        db.prepare(`INSERT INTO article_revisions(article_id, version_no, title, subtitle, abstract, body_json, references_text_json,
            source_url, tags_json, change_note, created_by_user_id, created_at, status_at_creation)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
          row.id, version, nextTitle, nextSubtitle, nextAbstract, hasBody ? JSON.stringify(nextBody) : null,
          row.references_text_json || '[]', row.source_url || null, JSON.stringify(nextTags),
          changeNote || reason || '管理员编辑', admin.user_id || null, now, nextStatus
        );
      }
      if (qualityChanged || manualChanged) {
        const eventType = nextQuality === 'featured' ? 'featured' : nextQuality === 'warning' ? 'warning'
          : nextQuality === 'locked' ? 'locked' : (['warning', 'locked'].includes(row.quality_state) ? 'unlocked' : 'normal');
        db.prepare(`INSERT INTO quality_events(article_id, event_type, previous_state, new_state, score, votes, rule_version_id, created_at, meta_json)
          VALUES(?,?,?,?,?,?,?,?,?)`).run(
          row.id, eventType, row.quality_state, nextQuality,
          qualityFor(row.up_count, row.down_count, qualityRule, row.featured_override, nextManual).score,
          (Number(row.up_count) || 0) + (Number(row.down_count) || 0), qualityRule.id || null, now,
          JSON.stringify({ trigger: 'admin', by: admin.id, manualQuality: nextManual, reason: reason || null })
        );
      }
      const before = {
        title: row.title, subtitle: row.subtitle || '', abstract: row.abstract, bodyPresent: Array.isArray(currentBody) && currentBody.length > 0,
        zone: row.zone, status: row.status, quality: row.quality_state, manualQuality: row.manual_quality_state || null,
        pinned: !!row.pinned, tags: currentTags, wordCount: Number(row.word_count) || 0
      };
      const after = {
        title: nextTitle, subtitle: nextSubtitle, abstract: nextAbstract, bodyPresent: hasBody,
        zone: nextZone, status: nextStatus, quality: nextQuality, manualQuality: nextManual,
        pinned: nextPinned, tags: nextTags, wordCount: (nextBodyText || '').replace(/\s/g, '').length
      };
      if (contentChanged) addAudit(admin, '编辑文章', 'article', row.id, row.title, before, after, changeNote || reason || null, ctx.req);
      if (zoneChanged) addAudit(admin, '调整文章分区', 'article', row.id, row.title, { zone: row.zone }, { zone: nextZone }, reason, ctx.req);
      if (pinChanged) addAudit(admin, nextPinned ? '置顶文章' : '取消置顶', 'article', row.id, row.title, { pinned: !!row.pinned }, { pinned: nextPinned }, reason || null, ctx.req);
      if (statusChanged) addAudit(admin, nextStatus === 'hidden' ? '下架文章' : '恢复文章', 'article', row.id, row.title, { status: row.status }, { status: nextStatus }, reason, ctx.req);
      if (manualChanged) {
        const label = nextManual ? ({ featured: '精品', normal: '正常', warning: '预警', locked: '锁定' }[nextManual]) : '自动判定';
        addAudit(admin, `人工设置质量状态为${label}`, 'article', row.id, row.title, { manualQuality: row.manual_quality_state || null }, { manualQuality: nextManual, quality: nextQuality }, reason, ctx.req);
      }
    });
    const ownerId = owner && owner.owner_id;
    const link = `manuscripts.html?id=${encodeURIComponent(row.id)}`;
    if (statusChanged) {
      notify(ownerId, '系统', nextStatus === 'hidden' ? `《${row.title}》已被下架` : `《${row.title}》已恢复发布`,
        (reason ? `编辑说明：${reason}。` : '') + '你可以在“我的稿件”查看处理记录与后续修改。', link);
    }
    if (manualChanged) {
      const label = nextManual ? ({ featured: '精品', normal: '正常', warning: '预警', locked: '锁定' }[nextManual]) : '自动判定';
      notify(ownerId, '系统', `《${row.title}》质量状态已人工调整为${label}`,
        (reason ? `编辑说明：${reason}。` : '') + '你可以在“我的稿件”查看处理记录。', link);
    }
    const fresh = db.prepare(`SELECT a.*, i.name AS author_name, i.kind AS author_kind, i.owner_id AS author_owner_id,
        u.nickname AS owner_name, f.id AS file_id, f.original_name AS file_name, f.mime AS file_mime, f.size AS file_size
      FROM articles a JOIN identities i ON i.id=a.author_identity_id
      LEFT JOIN users u ON u.id=i.owner_id
      LEFT JOIN files f ON f.id=a.source_file_id AND f.deleted_at IS NULL
      WHERE a.id=?`).get(row.id);
    return sendJson(ctx.res, 200, { ok: true, article: adminArticleDetailJson(fresh), contentChanged, stateChanged });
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
      const reviewFile = row.source_file_id
        ? db.prepare('SELECT id FROM files WHERE id=? AND deleted_at IS NULL').get(row.source_file_id)
        : null;
      if (!hasArticleBody(row) && !reviewFile) {
        throw new AppError(422, 'content_required', '该稿件既没有正文文件也没有正文内容，不能通过发布。请先让作者补充正文，或在文章管理中补录正文。');
      }
      nextStatus = 'published';
      const q = qualityFor(row.up_count, row.down_count, currentRule(), row.featured_override, row.manual_quality_state);
      nextQuality = q.state;
      title = `你的文章《${row.title}》已通过审核`;
      message = `文章已在 ${row.zone} 区发布，现在可以被检索、阅读和引用。`;
    } else if (action === 'reject') {
      if (!reason) throw new AppError(422, 'reason_required', '打回文章必须填写原因');
      nextStatus = 'rejected';
      title = `你的文章《${row.title}》需要修改`;
      message = '审核未通过：' + reason + '。你可以在“我的稿件”查看审核意见，并在修改后重新投稿。';
    } else {
      if (row.zone !== 'A') throw new AppError(422, 'downgrade_only_a', '只有 A 区文章可以建议降区至 B 区');
      nextStatus = 'pending'; nextZone = 'B';
      title = `《${row.title}》建议降区至 B 区`;
      message = (reason ? reason + ' ' : '') + '编辑建议将文章改投 B 区；你可以在“我的稿件”查看意见，修改后重新送审。';
    }
    transaction(() => {
      db.prepare(`UPDATE articles SET status=?, zone=?, quality_state=?, published_at=CASE WHEN ?='published' THEN COALESCE(published_at, ?) ELSE published_at END,
        last_reviewed_at=?, last_reviewed_by=?, review_note=?, updated_at=? WHERE id=?`).run(
        nextStatus, nextZone, nextQuality, nextStatus, now, now, admin.id, reason || null, now, row.id
      );
      if (nextStatus === 'published') {
        db.prepare(`UPDATE journal_submissions SET status='submitted', updated_at=? WHERE article_id=? AND status='pending'`).run(now, row.id);
      } else if (nextStatus === 'rejected') {
        db.prepare(`DELETE FROM journal_submissions WHERE article_id=? AND status='pending'`).run(row.id);
      }
      const owner = db.prepare('SELECT i.owner_id FROM identities i WHERE i.id=?').get(row.author_identity_id);
      notify(owner?.owner_id, '审核', title, message, `manuscripts.html?id=${row.id}`);
      addAudit(admin, action === 'approve' ? '审核通过' : action === 'reject' ? '审核打回' : '建议降区', 'article', row.id, row.title, before,
        { status: nextStatus, zone: nextZone, quality: nextQuality, reason }, reason, ctx.req);
    });
    const reviewOwner = db.prepare('SELECT i.owner_id FROM identities i WHERE i.id=?').get(row.author_identity_id);
    const reviewResult = action === 'approve'
      ? `通过审核，已在 ${nextZone} 区发布`
      : action === 'reject'
        ? '未通过，需要修改后重新投稿'
        : '建议从 A 区降至 B 区，请修改说明后重新送审';
    void sendKeyEmail(reviewOwner?.owner_id, 'review', {
      articleTitle: row.title,
      result: reviewResult,
      detail: reason || '未填写补充说明'
    });
    return sendJson(ctx.res, 200, { ok: true, articleId: row.id, status: nextStatus, zone: nextZone, quality: nextQuality });
  });

  router.add('GET', '/api/admin/community/:kind/:id/context', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    const perms = adminPermissions(admin);
    if (!(admin.role_id === 'role_super' || perms.includes('*') || perms.includes('community.read') || perms.includes('community.write'))) {
      throw new AppError(403, 'forbidden', '当前管理员没有权限查看社区工单内容');
    }
    const kind = String(ctx.params.kind || '');
    if (!['report', 'appeal'].includes(kind)) throw new AppError(422, 'validation_error', '工单类型不合法');
    const table = kind === 'report' ? 'reports' : 'appeals';
    const row = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(ctx.params.id);
    if (!row) throw new AppError(404, 'record_not_found', kind === 'report' ? '举报记录不存在' : '申诉记录不存在');
    const target = targetContext(row.target_type, row.target_id);
    if (!target.label) target.label = row.target_label_snapshot || row.target_id;
    let record;
    let sanction = null;
    if (kind === 'report') {
      record = {
        id: row.id, targetType: row.target_type, targetId: row.target_id, targetLabel: row.target_label_snapshot || '',
        reporter: row.reporter_label_snapshot || '用户', reporterUserId: row.reporter_user_id || null,
        type: row.reason_code, reason: row.reason_text || '', evidenceUrl: row.evidence_url || '',
        status: row.status, priority: row.priority || '中', resolution: row.resolution || '', createdAt: row.created_at
      };
      target.userId = moderation.getTargetUserId(row.target_type, row.target_id);
    } else {
      const user = db.prepare('SELECT nickname, handle FROM users WHERE id=?').get(row.user_id);
      record = {
        id: row.id, userId: row.user_id, userName: user ? user.nickname : '用户', userHandle: user ? user.handle : '',
        targetType: row.target_type, targetId: row.target_id, targetLabel: row.target_label_snapshot || '',
        sanctionId: row.sanction_id || null, reason: row.reason || '', evidenceUrl: row.evidence_url || '',
        status: row.status, resolution: row.resolution || '', createdAt: row.created_at, ruleVersion: row.rule_version || ''
      };
      if (row.sanction_id) {
        const s = db.prepare('SELECT * FROM sanctions WHERE id=?').get(row.sanction_id);
        if (s) sanction = {
          id: s.id, type: s.type, scope: s.scope || '', targetId: s.target_id || '', reason: s.reason || '',
          startAt: s.start_at || null, endAt: s.end_at || null, permanent: !!s.permanent, status: s.status,
          hideHistory: !!s.hide_history, createdAt: s.created_at || null, revokedAt: s.revoked_at || null
        };
      }
    }
    return sendJson(ctx.res, 200, { kind, record, target, sanction });
  });

  router.add('POST', '/api/admin/reports/:id/resolve', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    const body = await readJsonBody(ctx.req);
    const action = String(body.action || '');
    if (!REPORT_ACTIONS[action]) throw new AppError(422, 'validation_error', '举报处理动作不合法');
    requirePermission(admin, 'community.write');
    if (action === 'mute_permanent') requireSuper(admin);
    const report = db.prepare('SELECT * FROM reports WHERE id=?').get(ctx.params.id);
    if (!report) throw new AppError(404, 'report_not_found', '举报工单不存在');
    if (['resolved','dismissed','closed'].includes(report.status)) throw new AppError(422, 'report_closed', '该工单已经处理完毕');
    const note = optionalString(body.note, '处理意见', 1000) || '';
    const label = REPORT_ACTIONS[action];
    const resolution = label + warningSuffix(note);
    const now = nowIso();
    if (action === 'assign') {
      const editor = db.prepare(`SELECT a.id FROM admins a JOIN admin_roles r ON r.id=a.role_id
        WHERE a.status='active' AND r.id IN ('role_content_editor','role_admin') ORDER BY a.id LIMIT 1`).get();
      const assignee = editor ? editor.id : admin.id;
      db.prepare(`UPDATE reports SET status='assigned', assignee_admin_id=?, resolution=?, handled_by_admin_id=?, updated_at=? WHERE id=?`)
        .run(assignee, resolution, admin.id, now, report.id);
      notify(report.reporter_user_id, '社区', '举报工单已转交内容编辑', '你的举报已由社区管理员转交内容编辑进一步处理。', 'settings.html');
      addAudit(admin, '转交举报', 'report', report.id, report.target_label_snapshot || report.target_id,
        { status: report.status }, { status: 'assigned', resolution, assignee }, note, ctx.req);
      return sendJson(ctx.res, 200, { ok: true, status: 'assigned', resolution, action });
    }
    if (['delete','hide'].includes(action) && ['user','journal'].includes(report.target_type)) {
      throw new AppError(422, 'unsupported_action', '该举报对象不支持删除 / 隐藏内容，请改用警告或禁言');
    }
    const targetUser = moderation.getTargetUserId(report.target_type, report.target_id);
    if (['warn','mute_1d','mute_7d','mute_permanent'].includes(action) && !targetUser) {
      throw new AppError(422, 'target_user_missing', '无法确定被举报内容所属用户；请直接关闭工单或先处理内容');
    }
    const before = { status: report.status, resolution: report.resolution };
    let info = { affected: false };
    const moderationEmails = [];
    transaction(() => {
      if (['delete','hide'].includes(action)) {
        info = moderation.applyContentAction(report.target_type, report.target_id, action, { note });
        if (info.affected && info.targetUserId) {
          notify(info.targetUserId, '社区', action === 'delete' ? '你的内容已被删除' : '你的内容已被隐藏',
            `原因：${note || '管理员根据社区规则处置'}`, 'settings.html');
          moderationEmails.push({
            userId: info.targetUserId,
            action: action === 'delete' ? '内容已被删除' : '内容已被隐藏',
            detail: `原因：${note || '管理员根据社区规则处置'}`
          });
        }
      }
      if (action === 'warn') {
        const sanction = issueSanction(admin, targetUser, { type: 'warn', reason: note || '举报处理警告' });
        notifySanction(targetUser, sanction, note);
        moderationEmails.push({ userId: targetUser, sanction, reason: note });
      }
      if (['mute_1d','mute_7d','mute_permanent'].includes(action)) {
        const permanent = action === 'mute_permanent';
        const days = action === 'mute_1d' ? 1 : 7;
        const sanction = issueSanction(admin, targetUser, {
          type: 'mute', reason: note || (permanent ? '永久禁言' : `禁言 ${days} 天`),
          endAt: permanent ? null : new Date(Date.now() + days * 86400000).toISOString(), permanent
        });
        notifySanction(targetUser, sanction, note);
        moderationEmails.push({ userId: targetUser, sanction, reason: note });
      }
      const nextStatus = action === 'dismiss' ? 'dismissed' : 'resolved';
      db.prepare(`UPDATE reports SET status=?, resolution=?, handled_by_admin_id=?, resolved_at=?, updated_at=? WHERE id=?`)
        .run(nextStatus, resolution, admin.id, now, now, report.id);
      notify(report.reporter_user_id, '社区', '你的举报工单已处理', `处理结果：${resolution}`, 'settings.html');
      addAudit(admin, '举报处理：' + label, 'report', report.id, report.target_label_snapshot || report.target_id, before,
        { status: nextStatus, resolution, affected: !!info.affected }, note, ctx.req);
    });
    for (const item of moderationEmails) {
      if (item.sanction) sendSanctionEmail(item.userId, item.sanction, item.reason);
      else void sendKeyEmail(item.userId, 'moderation', { action: item.action, detail: item.detail });
    }
    void sendKeyEmail(report.reporter_user_id, 'report', {
      target: report.target_label_snapshot || report.target_id,
      result: resolution
    });
    return sendJson(ctx.res, 200, { ok: true, status: action === 'dismiss' ? 'dismissed' : 'resolved', action, resolution, affected: !!info.affected });
  });

  router.add('POST', '/api/admin/appeals/:id/resolve', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    const body = await readJsonBody(ctx.req);
    const action = String(body.action || '');
    if (!APPEAL_ACTIONS[action]) throw new AppError(422, 'validation_error', '申诉处理动作不合法');
    requirePermission(admin, 'community.write');
    const appeal = db.prepare('SELECT * FROM appeals WHERE id=?').get(ctx.params.id);
    if (!appeal) throw new AppError(404, 'appeal_not_found', '申诉不存在');
    if (['accepted','dismissed'].includes(appeal.status)) throw new AppError(422, 'appeal_closed', '该申诉已经复核完毕');
    const note = optionalString(body.note, '处理意见', 1000) || '';
    const label = APPEAL_ACTIONS[action];
    const resolution = label + warningSuffix(note);
    const now = nowIso();
    if (action === 'assign') {
      db.prepare(`UPDATE appeals SET status='reviewing', resolution=?, handled_by_admin_id=?, updated_at=? WHERE id=?`).run(resolution, admin.id, now, appeal.id);
      notify(appeal.user_id, '社区', '你的申诉正在复核', '申诉材料已转交内容编辑进一步复核。', 'settings.html');
      addAudit(admin, '转交申诉', 'appeal', appeal.id, appeal.target_label_snapshot || appeal.target_id,
        { status: appeal.status }, { status: 'reviewing', resolution }, note, ctx.req);
      return sendJson(ctx.res, 200, { ok: true, status: 'reviewing', action, resolution });
    }
    const sanction = appeal.sanction_id ? db.prepare('SELECT * FROM sanctions WHERE id=?').get(appeal.sanction_id) : null;
    if (action === 'accept' && ((sanction && sanction.type === 'ban') || db.prepare('SELECT status FROM users WHERE id=?').get(appeal.user_id)?.status === 'banned')) {
      requireSuper(admin);
    }
    const before = { status: appeal.status, sanctionId: appeal.sanction_id };
    let restored = false;
    transaction(() => {
      if (action === 'accept') {
        if (sanction) {
          moderationCall(() => moderation.revokeSanction(admin.id, sanction.id, resolution));
          notify(appeal.user_id, '社区', '申诉已通过，处罚已撤销', `处理结果：${resolution}`, 'settings.html');
        } else {
          moderation.recomputeUserStatus(appeal.user_id);
          notify(appeal.user_id, '社区', '申诉已通过', `处理结果：${resolution}`, 'settings.html');
        }
        restored = moderation.restoreContent(appeal.target_type, appeal.target_id);
      } else {
        notify(appeal.user_id, '社区', '申诉复核结果：维持原判', `处理结果：${resolution}`, 'settings.html');
      }
      db.prepare(`UPDATE appeals SET status=?, resolution=?, handled_by_admin_id=?, resolved_at=?, updated_at=? WHERE id=?`)
        .run(action === 'accept' ? 'accepted' : 'dismissed', resolution, admin.id, now, now, appeal.id);
      addAudit(admin, '申诉复核：' + label, 'appeal', appeal.id, appeal.target_label_snapshot || appeal.target_id, before,
        { status: action === 'accept' ? 'accepted' : 'dismissed', resolution, restored }, note, ctx.req);
    });
    void sendKeyEmail(appeal.user_id, 'appeal', {
      target: appeal.target_label_snapshot || appeal.target_id,
      result: resolution
    });
    return sendJson(ctx.res, 200, { ok: true, status: action === 'accept' ? 'accepted' : 'dismissed', action, resolution, restored });
  });

  router.add('POST', '/api/admin/users/:id/force-logout', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'users.read');
    requirePermission(admin, 'community.write');
    const target = db.prepare('SELECT * FROM users WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!target) throw new AppError(404, 'user_not_found', '用户不存在');
    if (ctx.params.id === admin.user_id) throw new AppError(422, 'cannot_logout_self', '不能强制下线当前登录账号所属用户');
    const body = await readJsonBody(ctx.req);
    const reason = optionalString(body.reason, '操作原因', 300);
    const userSessions = db.prepare('DELETE FROM user_sessions WHERE user_id=?').run(target.id).changes;
    let adminSessions = 0;
    for (const row of db.prepare('SELECT id FROM admins WHERE user_id=?').all(target.id)) {
      adminSessions += db.prepare('DELETE FROM admin_sessions WHERE admin_id=?').run(row.id).changes;
    }
    addAudit(admin, '强制用户下线', 'user', target.id, target.nickname, null, { userSessions, adminSessions }, reason || '管理员强制下线', ctx.req);
    notify(target.id, '系统', '账号已被管理员强制下线', '管理员已终止你当前的所有登录会话，请重新登录。', 'settings.html#security');
    void sendKeyEmail(target.id, 'security', {
      action: '管理员已终止你当前的所有登录会话，请重新登录。'
    }, { subject: 'Super Nature 账号安全提醒：已被强制下线' });
    return sendJson(ctx.res, 200, { ok: true, userSessions, adminSessions });
  });

  router.add('PATCH', '/api/admin/users/:id/contact', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'users.read');
    requirePermission(admin, 'community.write');
    const target = db.prepare('SELECT * FROM users WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!target) throw new AppError(404, 'user_not_found', '用户不存在');
    const body = await readJsonBody(ctx.req);
    const email = optionalString(body.email, '安全邮箱', 120).toLowerCase() || null;
    const phone = optionalString(body.phone, '安全手机', 32) || null;
    const reason = requireString(body.reason, '修改原因', 2, 300);
    if (!email && !phone) throw new AppError(422, 'contact_required', '至少保留一个安全邮箱或手机号');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError(422, 'invalid_email', '邮箱格式不正确');
    if (phone && !/^[0-9+\-() ]{5,32}$/.test(phone)) throw new AppError(422, 'invalid_phone', '手机号格式不正确');
    if (email && db.prepare('SELECT 1 FROM users WHERE lower(email)=lower(?) AND id<>?').get(email, target.id)) throw new AppError(409, 'field_taken', '邮箱已被其他账号使用');
    if (phone && db.prepare('SELECT 1 FROM users WHERE phone=? AND id<>?').get(phone, target.id)) throw new AppError(409, 'field_taken', '手机号已被其他账号使用');
    if ((target.email || null) === email && (target.phone || null) === phone) throw new AppError(422, 'no_change', '绑定信息没有变化');
    const emailChanged = (target.email || null) !== email;
    const phoneChanged = (target.phone || null) !== phone;
    const previousEmail = target.email || null;
    const previousEmailVerified = !!(previousEmail && target.email_verified_at);
    const now = nowIso();
    db.prepare(`UPDATE users SET email=?, phone=?, email_verified_at=?, phone_verified_at=?, updated_at=? WHERE id=?`).run(
      email, phone, emailChanged ? null : target.email_verified_at, phoneChanged ? null : target.phone_verified_at, now, target.id
    );
    addAudit(admin, '修改用户绑定邮箱/手机', 'user', target.id, target.nickname,
      { email: target.email || null, phone: target.phone || null }, { email, phone }, reason, ctx.req);
    notify(target.id, '系统', '账号绑定信息已由管理员修改', '管理员更新了你的安全邮箱或手机号；新绑定信息需重新验证后才能用于账号恢复。', 'settings.html#security');
    if (emailChanged && previousEmailVerified) {
      const action = `管理员已将你的账号安全邮箱修改为 ${email || '（未设置）'}${phoneChanged ? '，并修改了安全手机' : ''}。修改后的绑定信息需重新验证后才能用于账号恢复。`;
      void sendKeyEmail(target.id, 'security', { action }, {
        to: previousEmail,
        recipientVerified: true,
        subject: 'Super Nature 账号安全提醒：安全邮箱已变更'
      });
    } else if (!emailChanged && phoneChanged && target.email_verified_at) {
      void sendKeyEmail(target.id, 'security', {
        action: `管理员已将你的账号安全手机修改为 ${phone || '（未设置）'}。新手机需重新验证后才能用于账号恢复。`
      }, { subject: 'Super Nature 账号安全提醒：安全手机已变更' });
    }
    return sendJson(ctx.res, 200, { ok: true, user: { id: target.id, email, phone, emailVerifiedAt: emailChanged ? null : target.email_verified_at, phoneVerifiedAt: phoneChanged ? null : target.phone_verified_at } });
  });

  router.add('POST', '/api/admin/users/:id/abnormal', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'users.read');
    requirePermission(admin, 'community.write');
    const target = db.prepare('SELECT * FROM users WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!target) throw new AppError(404, 'user_not_found', '用户不存在');
    if (target.id === admin.user_id) throw new AppError(422, 'cannot_flag_self', '不能标记当前登录账号所属用户');
    const body = await readJsonBody(ctx.req);
    const abnormal = body.abnormal === true || body.abnormal === 'true' || body.abnormal === 1 || body.abnormal === '1';
    const reason = abnormal ? requireString(body.reason, '异常标记原因', 2, 300) : optionalString(body.reason, '操作原因', 300);
    const settings = parseJson(target.settings_json, {});
    const previous = settings.abnormal && settings.abnormal.active ? settings.abnormal : null;
    settings.abnormal = { active: abnormal, reason: abnormal ? reason : '', byAdminId: admin.id, by: admin.display_name, at: nowIso() };
    db.prepare('UPDATE users SET settings_json=?, updated_at=? WHERE id=?').run(JSON.stringify(settings), nowIso(), target.id);
    addAudit(admin, abnormal ? '标记异常账号' : '取消异常账号标记', 'user', target.id, target.nickname,
      { abnormal: previous }, { abnormal: settings.abnormal }, reason || '管理员操作', ctx.req);
    notify(target.id, '系统', abnormal ? '账号已被标记为异常' : '异常账号标记已取消',
      abnormal ? `管理员将你的账号标记为异常，原因：${reason}` : '管理员已取消你账号上的异常标记。', 'settings.html');
    void sendKeyEmail(target.id, 'security', {
      action: abnormal ? `管理员已将你的账号标记为异常，原因：${reason}` : '管理员已取消你的账号异常标记。'
    }, { subject: abnormal ? 'Super Nature 账号安全提醒：账号状态异常' : 'Super Nature 账号安全提醒：异常标记已取消' });
    return sendJson(ctx.res, 200, { ok: true, abnormal: settings.abnormal });
  });

  router.add('POST', '/api/admin/users/:id/merge', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requireSuper(admin);
    const body = await readJsonBody(ctx.req);
    const targetId = requireString(body.targetId, '目标账号', 1, 100);
    const reason = requireString(body.reason, '合并原因', 2, 500);
    const confirmation = requireString(body.confirmation, '确认文本', 1, 30);
    if (confirmation !== '合并账号') throw new AppError(422, 'confirmation_required', '请输入“合并账号”确认合并');
    const source = db.prepare('SELECT * FROM users WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!source) throw new AppError(404, 'user_not_found', '源账号不存在');
    if (targetId === source.id) throw new AppError(422, 'cannot_merge_self', '不能把账号合并到自身');
    const target = db.prepare('SELECT * FROM users WHERE id=? AND deleted_at IS NULL').get(targetId);
    if (!target) throw new AppError(404, 'user_not_found', '目标账号不存在');
    if (source.status !== 'active') throw new AppError(422, 'source_unavailable', '源账号当前不是正常状态，请先处理其处罚后再合并');
    if (target.status !== 'active') throw new AppError(422, 'target_unavailable', '目标账号当前不是正常状态，请先恢复后再合并');
    if (db.prepare('SELECT 1 FROM admins WHERE user_id=?').get(source.id)) throw new AppError(422, 'source_admin', '源账号关联管理员身份，不能合并');
    if (db.prepare("SELECT 1 FROM sanctions WHERE user_id=? AND status='active'").get(source.id)) {
      throw new AppError(422, 'source_sanctions', '源账号存在生效中的处罚，请先撤销或等待到期后再合并');
    }
    const summary = mergeDuplicateAccounts(admin, source, target, reason, ctx);
    void sendKeyEmail(target.id, 'security', {
      action: '管理员已将另一个账号合并进你的账号，原有身份、文章、收藏与互动数据已转入。'
    }, { subject: 'Super Nature 账号安全提醒：账号已合并' });
    return sendJson(ctx.res, 200, { ok: true, sourceId: source.id, targetId: target.id, summary });
  });

  router.add('POST', '/api/admin/users/:id/sanctions', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    const body = await readJsonBody(ctx.req);
    const type = String(body.type || '');
    if (!moderation.SANCTION_TYPES.includes(type)) throw new AppError(422, 'validation_error', '处罚类型不合法');
    requirePermission(admin, 'community.write');
    const target = db.prepare('SELECT id, nickname, status FROM users WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!target) throw new AppError(404, 'user_not_found', '用户不存在');
    const permanent = !!body.permanent;
    if ((type === 'ban' || (type === 'mute' && permanent)) && admin.role_id !== 'role_super') {
      throw new AppError(403, 'forbidden', '永久禁言和封禁仅超级管理员可以执行');
    }
    if (type === 'freeze_identity' && !body.targetId) throw new AppError(422, 'validation_error', '冻结身份需要 targetId');
    let endAt = null;
    if (body.endAt) endAt = new Date(body.endAt).toISOString();
    else if (type === 'mute' && !permanent) {
      const days = Number(body.days) || 7;
      if (!Number.isFinite(days) || days <= 0) throw new AppError(422, 'validation_error', '限流天数不合法');
      endAt = new Date(Date.now() + days * 86400000).toISOString();
    } else if (type === 'ban' && !permanent) {
      const days = Number(body.days) || 7;
      endAt = new Date(Date.now() + days * 86400000).toISOString();
    }
    if (type === 'ban' && !endAt) endAt = null;
    const reason = optionalString(body.reason, '处罚原因', 1000) || '管理员处置';
    const before = { status: target.status };
    const sanction = transaction(() => {
      const s = issueSanction(admin, target.id, { type, reason, endAt, permanent, targetId: body.targetId || null, scope: body.scope || null });
      notifySanction(target.id, s, reason);
      addAudit(admin, type === 'ban' ? '封禁用户' : type === 'mute' ? '限流用户' : type === 'warn' ? '警告用户' : '冻结身份',
        'user', target.id, target.nickname, before, { type, permanent, endAt, reason }, reason, ctx.req);
      return s;
    });
    sendSanctionEmail(target.id, sanction, reason);
    const fresh = db.prepare('SELECT status FROM users WHERE id=?').get(target.id);
    return sendJson(ctx.res, 201, { ok: true, sanctionId: sanction.id, userId: target.id, status: fresh.status, sanction });
  });

  router.add('POST', '/api/admin/sanctions/:id/revoke', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    const body = await readJsonBody(ctx.req);
    requirePermission(admin, 'community.write');
    const sanction = db.prepare('SELECT * FROM sanctions WHERE id=?').get(ctx.params.id);
    if (!sanction) throw new AppError(404, 'sanction_not_found', '处罚记录不存在');
    if (sanction.type === 'ban' && admin.role_id !== 'role_super') throw new AppError(403, 'forbidden', '撤销封禁仅超级管理员可以执行');
    const note = optionalString(body.note, '撤销原因', 1000) || '';
    const result = transaction(() => {
      const s = moderationCall(() => moderation.revokeSanction(admin.id, sanction.id, note));
      const user = db.prepare('SELECT status FROM users WHERE id=?').get(sanction.user_id);
      notify(sanction.user_id, '社区', '一项社区处罚已被撤销', note ? `撤销说明：${note}` : '相关处罚已撤销。', 'settings.html');
      addAudit(admin, '撤销处罚', 'user', sanction.user_id, sanction.user_id, { sanctionId: sanction.id, status: sanction.status },
        { sanctionId: sanction.id, status: s.status, userStatus: user?.status }, note, ctx.req);
      return s;
    });
    void sendKeyEmail(sanction.user_id, 'moderation', {
      action: '社区处罚已撤销',
      detail: note ? `撤销说明：${note}` : '相关处罚已撤销。'
    });
    return sendJson(ctx.res, 200, { ok: true, sanctionId: result.id, userId: result.user_id });
  });

  router.add('POST', '/api/admin/rules', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requireSuper(admin);
    const body = await readJsonBody(ctx.req);
    const num = (key, fallback) => {
      const v = body[key] ?? body[key.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase())];
      const n = Number(v);
      return Number.isFinite(n) ? n : fallback;
    };
    const previous = currentRule();
    const rule = {
      k: num('k', previous.k), c: num('c', previous.c),
      featured_threshold: num('featuredThreshold', previous.featured_threshold),
      warning_threshold: num('warningThreshold', previous.warning_threshold),
      lock_threshold: num('lockThreshold', previous.lock_threshold),
      min_votes: Math.round(num('minVotes', previous.min_votes)),
      edit_window_hours: Math.round(num('editWindowHours', previous.edit_window_hours))
    };
    if (rule.k <= 0 || rule.c <= 0) throw new AppError(422, 'validation_error', 'K 与 C 必须大于 0');
    if (rule.min_votes < 1) throw new AppError(422, 'validation_error', '最小有效票数必须至少为 1');
    if (!(rule.featured_threshold > rule.warning_threshold && rule.warning_threshold > rule.lock_threshold)) {
      throw new AppError(422, 'validation_error', '阈值必须满足：精品 > 预警 > 锁定');
    }
    if (rule.edit_window_hours < 0) throw new AppError(422, 'validation_error', '编辑窗口不能为负数');
    const maxRow = db.prepare(`SELECT MAX(CAST(SUBSTR(version, 2) AS INTEGER)) AS n FROM rule_versions WHERE version LIKE 'v%'`).get();
    const version = 'v' + (Number(maxRow?.n || 0) + 1);
    const now = nowIso();
    const note = optionalString(body.changeNote, '版本说明', 500) || `K=${rule.k}，C=${rule.c}，精品>${rule.featured_threshold}，预警<${rule.warning_threshold}，锁定<${rule.lock_threshold}，最小票数=${rule.min_votes}`;
    const reason = optionalString(body.changeReason, '调整原因', 1000) || '后台评分参数调整';
    let newId = null;
    let changed = 0;
    transaction(() => {
      const result = db.prepare(`INSERT INTO rule_versions(version, k, c, featured_threshold, warning_threshold, lock_threshold,
          min_votes, edit_window_hours, author_votes_count, change_note, change_reason, created_by_admin_id, effective_at, created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(version, rule.k, rule.c, rule.featured_threshold, rule.warning_threshold,
        rule.lock_threshold, rule.min_votes, rule.edit_window_hours, 0, note, reason, admin.id, now, now);
      newId = result.lastInsertRowid;
      const stored = db.prepare('SELECT * FROM rule_versions WHERE id=?').get(newId);
      changed = recalcQualityForRule(stored, admin);
      addAudit(admin, '发布评分规则 ' + version, 'rules', String(newId), '评分规则 ' + version,
        { version: previous.version || null, k: previous.k, c: previous.c, featured: previous.featured_threshold, warning: previous.warning_threshold, lock: previous.lock_threshold, minVotes: previous.min_votes },
        { version, ...rule, changed }, note + (reason ? ' / ' + reason : ''), ctx.req);
    });
    const fresh = db.prepare('SELECT * FROM rule_versions WHERE id=?').get(newId);
    return sendJson(ctx.res, 201, { ok: true, rule: { id: fresh.id, version: fresh.version, k: fresh.k, c: fresh.c, featuredThreshold: fresh.featured_threshold, warningThreshold: fresh.warning_threshold, lockThreshold: fresh.lock_threshold, minVotes: fresh.min_votes }, changed });
  });

  router.add('POST', '/api/admin/admins', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requireSuper(admin);
    const body = await readJsonBody(ctx.req);
    const userId = requireString(body.userId || body.id, '用户 ID', 1, 120);
    const user = db.prepare('SELECT * FROM users WHERE id=? AND deleted_at IS NULL').get(userId);
    if (!user) throw new AppError(404, 'user_not_found', '用户不存在');
    const role = body.roleId
      ? db.prepare('SELECT * FROM admin_roles WHERE id=?').get(body.roleId)
      : db.prepare('SELECT * FROM admin_roles WHERE name=?').get(requireString(body.roleName || body.role, '角色', 1, 80));
    if (!role) throw new AppError(422, 'invalid_role', '角色不存在');
    if (role.id === 'role_system') throw new AppError(422, 'invalid_role', '系统模块不能分配给管理员');
    let existing = db.prepare('SELECT * FROM admins WHERE user_id=? OR id=?').get(user.id, user.id);
    if (existing && existing.role_id === 'role_super' && role.id !== 'role_super') {
      const supers = db.prepare(`SELECT COUNT(*) AS n FROM admins WHERE role_id='role_super' AND status='active' AND id<>?`).get(existing.id).n;
      if (!supers) throw new AppError(422, 'last_super_admin', '至少需要保留一名超级管理员');
    }
    const initialPassword = crypto.randomBytes(9).toString('base64url');
    const now = nowIso();
    let created = false;
    if (existing) {
      db.prepare('UPDATE admins SET role_id=?, status=?, display_name=?, email=?, updated_at=? WHERE id=?').run(role.id, 'active', user.nickname, user.email || null, now, existing.id);
    } else {
      const newId = user.id;
      if (db.prepare('SELECT 1 FROM admins WHERE id=? OR username=?').get(newId, user.id)) {
        throw new AppError(409, 'admin_conflict', '该用户 ID 已被其他管理员账号占用');
      }
      db.prepare(`INSERT INTO admins(id, user_id, username, display_name, email, password_hash, role_id, status, created_at, updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?)`).run(newId, user.id, user.id, user.nickname, user.email || null, hashPassword(initialPassword), role.id, 'active', now, now);
      existing = db.prepare('SELECT * FROM admins WHERE id=?').get(newId);
      created = true;
    }
    addAudit(admin, created ? '新建管理员' : '调整管理员角色', 'admin', existing.id, existing.display_name || user.nickname,
      { roleId: existing.role_id }, { roleId: role.id, roleName: role.name, created }, null, ctx.req);
    return sendJson(ctx.res, created ? 201 : 200, { ok: true, adminId: existing.id, role: role.name, created, initialPassword: created ? initialPassword : null });
  });

  router.add('POST', '/api/admin/admins/:id/status', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requireSuper(admin);
    const body = await readJsonBody(ctx.req);
    const status = String(body.status || '');
    if (!['active','disabled'].includes(status)) throw new AppError(422, 'validation_error', '管理员状态不合法');
    const target = db.prepare('SELECT * FROM admins WHERE id=?').get(ctx.params.id);
    if (!target) throw new AppError(404, 'admin_not_found', '管理员不存在');
    if (target.id === admin.id && status === 'disabled') throw new AppError(422, 'self_disable', '不能停用当前登录的管理员账号');
    if (status === 'disabled' && target.role_id === 'role_super') {
      const others = db.prepare(`SELECT COUNT(*) AS n FROM admins WHERE role_id='role_super' AND status='active' AND id<>?`).get(target.id).n;
      if (!others) throw new AppError(422, 'last_super_admin', '至少需要保留一名可用的超级管理员');
    }
    const now = nowIso();
    transaction(() => {
      db.prepare('UPDATE admins SET status=?, updated_at=? WHERE id=?').run(status, now, target.id);
      if (status === 'disabled') db.prepare('DELETE FROM admin_sessions WHERE admin_id=?').run(target.id);
      addAudit(admin, status === 'disabled' ? '停用管理员' : '启用管理员', 'admin', target.id, target.display_name,
        { status: target.status }, { status }, null, ctx.req);
    });
    return sendJson(ctx.res, 200, { ok: true, adminId: target.id, status });
  });

  router.add('PATCH', '/api/admin/roles/:id', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requireSuper(admin);
    const role = db.prepare('SELECT * FROM admin_roles WHERE id=?').get(ctx.params.id);
    if (!role) throw new AppError(404, 'role_not_found', '角色不存在');
    if (role.id === 'role_super' || role.id === 'role_system') {
      throw new AppError(422, 'role_locked', '超级管理员与系统模块的角色权限不可修改');
    }
    const body = await readJsonBody(ctx.req);
    const nextPermissions = normalizeRolePermissions(body.permissions);
    db.prepare('UPDATE admin_roles SET permissions_json=? WHERE id=?').run(JSON.stringify(nextPermissions), role.id);
    addAudit(admin, '更新角色权限', 'admin_role', role.id, role.name,
      { permissions: parseJson(role.permissions_json, []) }, { permissions: nextPermissions }, null, ctx.req);
    return sendJson(ctx.res, 200, { ok: true, roleId: role.id, permissions: nextPermissions });
  });

  router.add('POST', '/api/admin/roles', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requireSuper(admin);
    const body = await readJsonBody(ctx.req);
    const name = requireString(body.name, '角色名称', 2, 30);
    const description = optionalString(body.description, '角色说明', 300) || '';
    const permissions = normalizeRolePermissions(body.permissions == null ? [] : body.permissions);
    if (db.prepare('SELECT id FROM admin_roles WHERE lower(name)=lower(?)').get(name)) {
      throw new AppError(409, 'role_name_taken', '角色名称已被使用');
    }
    const maxLevel = db.prepare("SELECT COALESCE(MAX(level), 0) AS n FROM admin_roles WHERE id<>'role_system'").get().n;
    if (maxLevel >= 98) throw new AppError(422, 'role_level_limit', '自定义角色数量已达到上限');
    let id;
    do { id = randomId('role_custom_', 8); } while (db.prepare('SELECT 1 FROM admin_roles WHERE id=?').get(id));
    const now = nowIso();
    db.prepare('INSERT INTO admin_roles(id, name, level, description, permissions_json, created_at) VALUES(?,?,?,?,?,?)')
      .run(id, name, maxLevel + 1, description, JSON.stringify(permissions), now);
    addAudit(admin, '创建自定义角色', 'admin_role', id, name, null, { name, description, permissions }, null, ctx.req);
    return sendJson(ctx.res, 201, { ok: true, roleId: id, role: { id, name, level: maxLevel + 1, description, permissions, custom: true } });
  });

  router.add('DELETE', '/api/admin/roles/:id', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requireSuper(admin);
    const role = db.prepare('SELECT * FROM admin_roles WHERE id=?').get(ctx.params.id);
    if (!role) throw new AppError(404, 'role_not_found', '角色不存在');
    if (!role.id.startsWith('role_custom_')) throw new AppError(422, 'builtin_role', '预置角色不能删除');
    const members = db.prepare('SELECT COUNT(*) AS n FROM admins WHERE role_id=?').get(role.id).n;
    if (members) throw new AppError(422, 'role_has_members', '请先将该角色下的管理员调整到其他角色');
    db.prepare('DELETE FROM admin_roles WHERE id=?').run(role.id);
    addAudit(admin, '删除自定义角色', 'admin_role', role.id, role.name,
      { name: role.name, permissions: parseJson(role.permissions_json, []) }, null, null, ctx.req);
    return sendJson(ctx.res, 200, { ok: true, roleId: role.id });
  });

  router.add('POST', '/api/admin/announcements', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'notifications.write');
    const body = await readJsonBody(ctx.req);
    const type = String(body.type || '公告');
    if (!['公告','站内信','审核通知'].includes(type)) throw new AppError(422, 'validation_error', '消息类型不合法');
    const title = requireString(body.title, '标题', 2, 160);
    const content = announcementBody(body.body);
    if (!content) throw new AppError(422, 'validation_error', '消息正文不能为空');
    const status = body.status === 'draft' ? 'draft' : 'published';
    const now = nowIso();
    const id = randomId('m_', 8);
    const sender = optionalString(body.senderLabel, '发送方', 80) || (admin.display_name || 'Super Nature 编辑部');
    let reach = 0;
    transaction(() => {
      db.prepare(`INSERT INTO announcements(id, title, body, sender_label, audience_json, status, author_admin_id, published_at, created_at, updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?)`).run(id, title, content, sender, JSON.stringify({ type, audience: 'all' }), status,
        admin.id, status === 'published' ? now : null, now, now);
      if (status === 'published') reach = broadcastAnnouncement(db.prepare('SELECT * FROM announcements WHERE id=?').get(id));
      addAudit(admin, '创建消息', 'announcement', id, title, null, { type, status, reach }, null, ctx.req);
    });
    return sendJson(ctx.res, 201, { ok: true, announcementId: id, status, type, reach });
  });

  router.add('PATCH', '/api/admin/announcements/:id', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'notifications.write');
    const row = db.prepare('SELECT * FROM announcements WHERE id=?').get(ctx.params.id);
    if (!row) throw new AppError(404, 'announcement_not_found', '消息不存在');
    const body = await readJsonBody(ctx.req);
    const type = body.type == null ? (parseJson(row.audience_json, {}).type || '公告') : String(body.type);
    if (!['公告','站内信','审核通知'].includes(type)) throw new AppError(422, 'validation_error', '消息类型不合法');
    const title = body.title == null ? row.title : requireString(body.title, '标题', 2, 160);
    const content = body.body == null ? row.body : announcementBody(body.body);
    if (!content) throw new AppError(422, 'validation_error', '消息正文不能为空');
    const now = nowIso();
    db.prepare('UPDATE announcements SET title=?, body=?, audience_json=?, updated_at=? WHERE id=?').run(
      title, content, JSON.stringify({ ...parseJson(row.audience_json, {}), type, audience: 'all' }), now, row.id
    );
    const fresh = db.prepare('SELECT * FROM announcements WHERE id=?').get(row.id);
    if (fresh.status === 'published') syncAnnouncementNotifications(fresh);
    addAudit(admin, '编辑消息', 'announcement', row.id, title, { title: row.title, type: parseJson(row.audience_json, {}).type || '公告' }, { title, type }, null, ctx.req);
    return sendJson(ctx.res, 200, { ok: true, id: row.id, status: fresh.status, reach: db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE meta_json=?').get(announcementMeta(row.id)).n });
  });

  router.add('POST', '/api/admin/announcements/:id/withdraw', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'notifications.write');
    const row = db.prepare('SELECT * FROM announcements WHERE id=?').get(ctx.params.id);
    if (!row) throw new AppError(404, 'announcement_not_found', '消息不存在');
    if (row.status !== 'published') throw new AppError(422, 'invalid_status', '只有已发布的公告或消息可以撤回');
    const body = await readJsonBody(ctx.req);
    const reason = optionalString(body.reason || body.note, '撤回原因', 500) || '';
    const now = nowIso();
    const reach = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE meta_json=?').get(announcementMeta(row.id)).n;
    transaction(() => {
      db.prepare(`UPDATE announcements SET status='withdrawn', withdrawn_at=?, withdraw_reason=?, updated_at=? WHERE id=?`).run(now, reason || null, now, row.id);
      removeAnnouncementNotifications(row.id);
      addAudit(admin, '撤回消息', 'announcement', row.id, row.title, { status: row.status, reach }, { status: 'withdrawn', reason }, reason, ctx.req);
    });
    return sendJson(ctx.res, 200, { ok: true, id: row.id, status: 'withdrawn' });
  });

  router.add('POST', '/api/admin/announcements/:id/publish', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'notifications.write');
    const row = db.prepare('SELECT * FROM announcements WHERE id=?').get(ctx.params.id);
    if (!row) throw new AppError(404, 'announcement_not_found', '消息不存在');
    if (row.status === 'published') throw new AppError(422, 'invalid_status', '这条消息已经发布');
    const now = nowIso();
    let reach = 0;
    transaction(() => {
      db.prepare(`UPDATE announcements SET status='published', published_at=?, withdrawn_at=NULL, withdraw_reason=NULL, updated_at=? WHERE id=?`).run(now, now, row.id);
      const fresh = db.prepare('SELECT * FROM announcements WHERE id=?').get(row.id);
      reach = broadcastAnnouncement(fresh);
      addAudit(admin, row.status === 'draft' ? '发布消息' : '重新发送消息', 'announcement', row.id, row.title, { status: row.status }, { status: 'published', reach }, null, ctx.req);
    });
    return sendJson(ctx.res, 200, { ok: true, id: row.id, status: 'published', reach });
  });

  router.add('POST', '/api/admin/journals', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'journal.write');
    const body = await readJsonBody(ctx.req);
    const season = requireString(body.season, '季刊名称', 2, 120);
    const theme = requireString(body.theme, '主题', 2, 120);
    const issueNo = optionalString(body.issueNo, '期号', 40) || nextIssueNo();
    if (db.prepare('SELECT 1 FROM journals WHERE issue_no=?').get(issueNo)) throw new AppError(409, 'issue_exists', '期号已存在');
    const status = body.status === 'cfp' ? 'cfp' : 'editing';
    if (status === 'cfp' && db.prepare("SELECT 1 FROM journals WHERE status='cfp' AND deleted_at IS NULL").get()) {
      throw new AppError(422, 'cfp_exists', '已经有征稿中的期目；请先修改原期目的状态');
    }
    const deadline = parseDateInput(body.submissionDeadline);
    const expected = parseDateInput(body.expectedPublishAt);
    let editor = optionalString(body.editorIdentityId, '主编身份', 120) || db.prepare("SELECT editor_identity_id FROM journals WHERE status='cfp' AND deleted_at IS NULL ORDER BY sort_order DESC LIMIT 1").get()?.editor_identity_id || null;
    if (editor && !db.prepare('SELECT 1 FROM identities WHERE id=? AND deleted_at IS NULL').get(editor)) throw new AppError(422, 'invalid_editor', '主编身份不存在');
    const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS n FROM journals').get().n;
    const colors = Array.isArray(body.colors) && body.colors.length === 2 ? body.colors.map(String) : ['#274136', '#101a14'];
    const id = randomId('j_', 8);
    const now = nowIso();
    db.prepare(`INSERT INTO journals(id, issue_no, season, theme, en, intro, editor_note, cfp_text, editor_identity_id, status,
        submission_deadline, expected_publish_at, submissions_base, pages, cover_colors_json, sort_order, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      id, issueNo, season, theme, optionalString(body.en, '英文标题', 120) || 'CALL FOR PAPERS',
      optionalString(body.intro, '简介', 2000) || '', optionalString(body.editorNote, '编者序', 5000) || '',
      optionalString(body.cfpText, '征稿要求', 5000) || '', editor, status, deadline, expected,
      Number(body.submissionsBase) || 0, Number(body.pages) || null, JSON.stringify(colors), maxSort + 1, now, now
    );
    addAudit(admin, '新建季刊', 'journal', id, `${season} · ${theme}`, null, { issueNo, season, theme, status, deadline, expected }, null, ctx.req);
    return sendJson(ctx.res, 201, { ok: true, journalId: id, issueNo, status });
  });

  router.add('PATCH', '/api/admin/journals/:id', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'journal.write');
    const row = db.prepare('SELECT * FROM journals WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!row) throw new AppError(404, 'journal_not_found', '季刊不存在');
    const body = await readJsonBody(ctx.req);
    const pickStr = (key, fallback, label, min, max) => body[key] === undefined ? fallback : (body[key] == null ? null : requireString(body[key], label, min, max));
    const season = pickStr('season', row.season, '季刊名称', 2, 120);
    const theme = pickStr('theme', row.theme, '主题', 2, 120);
    const issueNo = pickStr('issueNo', row.issue_no, '期号', 1, 40) || row.issue_no;
    if (issueNo !== row.issue_no && db.prepare('SELECT 1 FROM journals WHERE issue_no=? AND id<>?').get(issueNo, row.id)) throw new AppError(409, 'issue_exists', '期号已存在');
    const nextStatus = body.status == null ? row.status : String(body.status);
    if (!['cfp','editing','published','archived'].includes(nextStatus)) throw new AppError(422, 'validation_error', '季刊状态不合法');
    if (nextStatus === 'cfp' && row.status !== 'cfp' && db.prepare("SELECT 1 FROM journals WHERE status='cfp' AND deleted_at IS NULL AND id<>?").get(row.id)) {
      throw new AppError(422, 'cfp_exists', '已经有征稿中的期目；请先归档或调整原征稿');
    }
    const deadline = body.submissionDeadline === undefined ? row.submission_deadline : parseDateInput(body.submissionDeadline);
    const expected = body.expectedPublishAt === undefined ? row.expected_publish_at : parseDateInput(body.expectedPublishAt);
    let editor = body.editorIdentityId === undefined ? row.editor_identity_id : optionalString(body.editorIdentityId, '主编身份', 120);
    if (editor && !db.prepare('SELECT 1 FROM identities WHERE id=? AND deleted_at IS NULL').get(editor)) throw new AppError(422, 'invalid_editor', '主编身份不存在');
    if (!editor) editor = row.editor_identity_id;
    const intro = body.intro === undefined ? row.intro : (optionalString(body.intro, '简介', 2000) || '');
    const editorNote = body.editorNote === undefined ? row.editor_note : (optionalString(body.editorNote, '编者序', 5000) || '');
    const cfpText = body.cfpText === undefined ? row.cfp_text : (optionalString(body.cfpText, '征稿要求', 5000) || '');
    const en = body.en === undefined ? row.en : (optionalString(body.en, '英文标题', 120) || 'CALL FOR PAPERS');
    const pages = body.pages === undefined ? row.pages : (Number(body.pages) || null);
    const submissionsBase = body.submissionsBase === undefined ? row.submissions_base : (Number(body.submissionsBase) || 0);
    const colors = Array.isArray(body.colors) && body.colors.length === 2 ? body.colors.map(String) : parseJson(row.cover_colors_json, ['#274136','#101a14']);
    const now = nowIso();
    const publishing = nextStatus === 'published' && row.status !== 'published';
    const publishedAt = publishing ? now : row.published_at;
    transaction(() => {
      db.prepare(`UPDATE journals SET issue_no=?, season=?, theme=?, en=?, intro=?, editor_note=?, cfp_text=?, editor_identity_id=?,
          status=?, submission_deadline=?, expected_publish_at=?, submissions_base=?, pages=?, cover_colors_json=?, published_at=?, updated_at=?
        WHERE id=?`).run(issueNo, season, theme, en, intro, editorNote, cfpText, editor, nextStatus, deadline, expected,
        submissionsBase, pages, JSON.stringify(colors), publishedAt, now, row.id);
      if (publishing) journalPublishNotify({ ...row, ...{ id: row.id, season, theme, issue_no: issueNo } });
      addAudit(admin, publishing ? '发布季刊' : '编辑季刊', 'journal', row.id, `${season} · ${theme}`,
        { issueNo: row.issue_no, season: row.season, theme: row.theme, status: row.status, pages: row.pages },
        { issueNo, season, theme, status: nextStatus, pages, publishing }, null, ctx.req);
    });
    return sendJson(ctx.res, 200, { ok: true, journalId: row.id, status: nextStatus });
  });

  router.add('POST', '/api/admin/journals/:id/submissions/:submissionId/review', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'journal.write');
    const body = await readJsonBody(ctx.req);
    const action = String(body.action || '');
    if (!['accept','reject'].includes(action)) throw new AppError(422, 'validation_error', '审稿动作不合法');
    const journal = db.prepare('SELECT * FROM journals WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!journal) throw new AppError(404, 'journal_not_found', '季刊不存在');
    const sub = db.prepare(`SELECT js.*, a.title AS article_title, a.status AS article_status, a.article_no,
        i.owner_id AS owner_user_id, i.name AS author_name
      FROM journal_submissions js JOIN articles a ON a.id=js.article_id JOIN identities i ON i.id=a.author_identity_id
      WHERE js.id=? AND js.journal_id=?`).get(ctx.params.submissionId, journal.id);
    if (!sub) throw new AppError(404, 'submission_not_found', '应征稿件不存在');
    if (['accepted','rejected'].includes(sub.status)) throw new AppError(422, 'submission_closed', '这篇应征稿已经处理完毕');
    const note = optionalString(body.note, '审稿意见', 1000) || '';
    const now = nowIso();
    if (action === 'accept') {
      if (sub.article_status !== 'published') throw new AppError(422, 'not_published', '文章尚未通过常规审核，不能收录季刊');
      if (!['cfp','editing'].includes(journal.status)) throw new AppError(422, 'journal_closed', '只有征稿中或编校中的季刊可以收录文章');
      const existing = db.prepare(`SELECT ja.journal_id, j.season FROM journal_articles ja JOIN journals j ON j.id=ja.journal_id WHERE ja.article_id=?`).get(sub.article_id);
      if (existing) throw new AppError(existing.journal_id === journal.id ? 422 : 409, 'already_in_journal', `这篇文章已被 ${existing.season} 收录`);
      const position = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM journal_articles WHERE journal_id=?').get(journal.id).n;
      transaction(() => {
        db.prepare('INSERT INTO journal_articles(journal_id, article_id, position, added_at) VALUES(?,?,?,?)').run(journal.id, sub.article_id, position, now);
        db.prepare(`UPDATE journal_submissions SET status='accepted', reviewed_by_admin_id=?, reviewed_at=?, review_reason=?, updated_at=? WHERE id=?`)
          .run(admin.id, now, note || null, now, sub.id);
        db.prepare(`UPDATE journal_submissions SET status='rejected', reviewed_by_admin_id=?, reviewed_at=?, review_reason=?, updated_at=?
          WHERE article_id=? AND id<>? AND status IN ('pending','submitted')`).run(admin.id, now, '已入选其他季刊', now, sub.article_id, sub.id);
        notify(sub.submitted_by_user_id || sub.owner_user_id, '季刊', `《${sub.article_title}》已入选《${journal.theme}》`,
          `${journal.season} 编辑部已收录你的文章。${note ? '审稿意见：' + note : ''}`, `journal.html?id=${journal.id}`);
        addAudit(admin, '季刊收录', 'journal_submission', sub.id, sub.article_title, { status: sub.status },
          { status: 'accepted', journalId: journal.id, position }, note, ctx.req);
      });
      void sendKeyEmail(sub.submitted_by_user_id || sub.owner_user_id, 'journal', {
        articleTitle: sub.article_title,
        journalName: journal.theme,
        result: `${journal.season} 编辑部已收录进本期目录`,
        note: note || '无'
      });
      return sendJson(ctx.res, 200, { ok: true, status: 'accepted', articleId: sub.article_id, journalId: journal.id });
    }
    transaction(() => {
      db.prepare(`UPDATE journal_submissions SET status='rejected', reviewed_by_admin_id=?, reviewed_at=?, review_reason=?, updated_at=? WHERE id=?`)
        .run(admin.id, now, note || null, now, sub.id);
      notify(sub.submitted_by_user_id || sub.owner_user_id, '季刊', `《${sub.article_title}》本期未入选`, `${journal.season} 编辑部本期未收录这篇文章。${note ? '审稿意见：' + note : ''}`, 'journals.html');
      addAudit(admin, '季刊退稿', 'journal_submission', sub.id, sub.article_title, { status: sub.status }, { status: 'rejected', journalId: journal.id }, note, ctx.req);
    });
    void sendKeyEmail(sub.submitted_by_user_id || sub.owner_user_id, 'journal', {
      articleTitle: sub.article_title,
      journalName: journal.theme,
      result: `${journal.season} 编辑部本期未收录`,
      note: note || '无'
    });
    return sendJson(ctx.res, 200, { ok: true, status: 'rejected', articleId: sub.article_id, journalId: journal.id });
  });

  router.add('POST', '/api/admin/journals/:id/articles', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'journal.write');
    const body = await readJsonBody(ctx.req);
    const articleId = requireString(body.articleId, '文章', 1, 120);
    const journal = db.prepare('SELECT * FROM journals WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!journal) throw new AppError(404, 'journal_not_found', '季刊不存在');
    if (!['cfp','editing'].includes(journal.status)) throw new AppError(422, 'journal_closed', '只有征稿中或编校中的季刊可以手动添加文章');
    const article = db.prepare(`SELECT a.id, a.title, a.article_no, a.status, i.owner_id, i.name AS author_name
      FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=? AND a.deleted_at IS NULL`).get(articleId);
    if (!article) throw new AppError(404, 'article_not_found', '文章不存在');
    if (article.status !== 'published') throw new AppError(422, 'not_published', '只有已发布的文章可以加入季刊');
    const existing = db.prepare('SELECT journal_id FROM journal_articles WHERE article_id=?').get(articleId);
    if (existing) throw new AppError(existing.journal_id === journal.id ? 422 : 409, 'already_in_journal', '这篇文章已经被季刊收录');
    const position = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM journal_articles WHERE journal_id=?').get(journal.id).n;
    const now = nowIso();
    transaction(() => {
      db.prepare('INSERT INTO journal_articles(journal_id, article_id, position, added_at) VALUES(?,?,?,?)').run(journal.id, article.id, position, now);
      const sub = db.prepare('SELECT * FROM journal_submissions WHERE journal_id=? AND article_id=?').get(journal.id, article.id);
      if (sub) {
        db.prepare(`UPDATE journal_submissions SET status='accepted', reviewed_by_admin_id=?, reviewed_at=?, review_reason=?, updated_at=? WHERE id=?`)
          .run(admin.id, now, '编辑手动收录', now, sub.id);
      } else {
        db.prepare(`INSERT INTO journal_submissions(id, journal_id, article_id, submitted_by_user_id, note, status, reviewed_by_admin_id,
            reviewed_at, review_reason, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
          randomId('js_', 8), journal.id, article.id, article.owner_id, '编辑手动收录', 'accepted', admin.id, now, '编辑手动收录', now, now
        );
      }
      db.prepare(`UPDATE journal_submissions SET status='rejected', reviewed_by_admin_id=?, reviewed_at=?, review_reason=?, updated_at=?
        WHERE article_id=? AND journal_id<>? AND status IN ('pending','submitted')`).run(admin.id, now, '已入选其他季刊', now, article.id, journal.id);
      notify(article.owner_id, '季刊', `《${article.title}》已入选《${journal.theme}》`,
        `${journal.season} 编辑部已将你的文章加入本期目录。`, `journal.html?id=${journal.id}`);
      addAudit(admin, '手动加入季刊目录', 'journal_article', `${journal.id}:${article.id}`, article.title, { journalId: journal.id },
        { accepted: true, position }, '编辑手动收录', ctx.req);
    });
    void sendKeyEmail(article.owner_id, 'journal', {
      articleTitle: article.title,
      journalName: journal.theme,
      result: `${journal.season} 编辑部已将文章加入本期目录（编辑手动收录）`,
      note: '无'
    });
    return sendJson(ctx.res, 201, { ok: true, journalId: journal.id, articleId: article.id });
  });

  router.add('DELETE', '/api/admin/journals/:id/articles/:articleId', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'journal.write');
    const journal = db.prepare('SELECT * FROM journals WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!journal) throw new AppError(404, 'journal_not_found', '季刊不存在');
    const article = db.prepare(`SELECT a.id, a.title, i.owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=?`).get(ctx.params.articleId);
    const link = db.prepare('SELECT 1 FROM journal_articles WHERE journal_id=? AND article_id=?').get(journal.id, ctx.params.articleId);
    if (!link) throw new AppError(404, 'journal_article_not_found', '这篇文章不在该期季刊目录中');
    const now = nowIso();
    transaction(() => {
      db.prepare('DELETE FROM journal_articles WHERE journal_id=? AND article_id=?').run(journal.id, ctx.params.articleId);
      db.prepare('DELETE FROM journal_submissions WHERE journal_id=? AND article_id=?').run(journal.id, ctx.params.articleId);
      const remaining = db.prepare('SELECT article_id FROM journal_articles WHERE journal_id=? ORDER BY position, added_at').all(journal.id);
      remaining.forEach((row, index) => db.prepare('UPDATE journal_articles SET position=? WHERE journal_id=? AND article_id=?').run(index, journal.id, row.article_id));
      notify(article?.owner_id, '季刊', `《${article?.title || ctx.params.articleId}》已从《${journal.theme}》目录移除`,
        `${journal.season} 的目录已更新。`, 'journals.html');
      if (journal.status === 'published') {
        for (const sub of db.prepare('SELECT user_id FROM journal_subscribers WHERE journal_id=?').all(journal.id)) {
          notify(sub.user_id, '季刊', `${journal.season}目录已更新`, '本期季刊的一篇文章已从目录移除。', `journal.html?id=${journal.id}`);
        }
      }
      addAudit(admin, '移除季刊目录文章', 'journal_article', `${journal.id}:${ctx.params.articleId}`, article?.title || ctx.params.articleId,
        { journalId: journal.id, accepted: true }, { accepted: false }, '目录调整', ctx.req);
    });
    if (article?.owner_id) {
      void sendKeyEmail(article.owner_id, 'journal', {
        articleTitle: article.title,
        journalName: journal.theme,
        result: '已从本期目录移除',
        note: `${journal.season} 的目录已更新。`
      });
    }
    return sendJson(ctx.res, 200, { ok: true, journalId: journal.id, articleId: ctx.params.articleId });
  });

  router.add('POST', '/api/admin/journals/:id/articles/reorder', async (ctx) => {
    const admin = requireAdmin(ctx.req);
    requirePermission(admin, 'journal.write');
    const body = await readJsonBody(ctx.req);
    const journal = db.prepare('SELECT * FROM journals WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!journal) throw new AppError(404, 'journal_not_found', '季刊不存在');
    const current = db.prepare('SELECT article_id FROM journal_articles WHERE journal_id=? ORDER BY position, added_at').all(journal.id).map((r) => r.article_id);
    const requested = Array.isArray(body.articleIds) ? body.articleIds.map(String) : null;
    if (!requested || requested.length !== current.length || new Set(requested).size !== requested.length || requested.some((id) => !current.includes(id))) {
      throw new AppError(422, 'invalid_order', '文章目录顺序数据与当前期目不一致，请刷新后重试');
    }
    transaction(() => {
      requested.forEach((articleId, index) => db.prepare('UPDATE journal_articles SET position=? WHERE journal_id=? AND article_id=?').run(index, journal.id, articleId));
      addAudit(admin, '调整季刊目录顺序', 'journal', journal.id, `${journal.season} · ${journal.theme}`, null, { articleIds: requested }, null, ctx.req);
    });
    return sendJson(ctx.res, 200, { ok: true, journalId: journal.id, articleIds: requested });
  });
}

module.exports = { register, adminBootstrap };
