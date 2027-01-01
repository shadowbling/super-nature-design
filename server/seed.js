'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, nowIso, transaction, SERVER_DIR } = require('./db');
const { hashPassword } = require('./auth');

const SEED_FILE = path.join(SERVER_DIR, 'seed-data.json');

function cnToUtc(value) {
  if (!value) return nowIso();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(value + 'T00:00:00+08:00').toISOString();
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(value)) return new Date(value.replace(' ', 'T') + (value.includes('+') ? '' : '+08:00')).toISOString();
  return value;
}

function relativeHours(hours) {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

function insert(table, data) {
  const keys = Object.keys(data);
  const sql = `INSERT INTO ${table}(${keys.map((k) => '"' + k + '"').join(',')}) VALUES(${keys.map(() => '?').join(',')})`;
  db.prepare(sql).run(...keys.map((k) => data[k] === undefined ? null : data[k]));
}

function tagId(name) {
  return 'tag_' + crypto.createHash('sha1').update(String(name)).digest('hex').slice(0, 12);
}

function seedDatabase(options = {}) {
  const already = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (already > 0 && !options.force) return { skipped: true, reason: 'users already exist' };
  if (options.force) {
    throw new Error('Force reseed is not implemented; remove the database file for a fresh seed.');
  }
  const d = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
  const now = nowIso();
  const seedPassword = hashPassword(process.env.SN_SEED_USER_PASSWORD || '123456');
  const seedAdminPassword = hashPassword(process.env.SN_SEED_ADMIN_PASSWORD || process.env.SN_SEED_USER_PASSWORD || '123456');

  transaction(() => {
    const userIds = new Set();
    const userByName = new Map();
    const userIdByHandle = new Map();
    const allUserInputs = [];
    const adminEmailByName = new Map((d.admin?.admins || []).map((a) => [a.name, a.email]));

    Object.values(d.users || {}).forEach((u) => allUserInputs.push({ ...u, _people: false }));
    (d.people || []).forEach((p) => allUserInputs.push({ ...p, _people: true }));

    for (const u of allUserInputs) {
      if (!u.id || userIds.has(u.id)) continue;
      userIds.add(u.id);
      const handle = u.handle || u.id;
      const email = u.email || adminEmailByName.get(u.name) || null;
      insert('users', {
        id: u.id,
        handle,
        nickname: u.name,
        email,
        phone: u.phone || null,
        password_hash: seedPassword,
        avatar: String(u.avatar || '') || null,
        color: u.color || 'c1',
        bio: u.bio || '',
        role_label: u.role || '读者',
        status: 'active',
        privacy_json: JSON.stringify({ show_favorites: true, show_following: true, hide_profile: false }),
        settings_json: JSON.stringify({}),
        titles_json: JSON.stringify([]),
        followers_base: Number(u.followers) || 0,
        following_base: Number(u.following) || 0,
        works_base: Number(u.works) || 0,
        joined_at: cnToUtc(u.joined),
        created_at: now,
        updated_at: now
      });
      userByName.set(u.name, u.id);
      userIdByHandle.set(handle, u.id);
    }

    // Self identities for every user (seed identities provide most of the original accounts).
    const userInputById = new Map(allUserInputs.map((u) => [u.id, u]));
    const virtualAvatar = new Map();
    for (const a of d.articles || []) {
      if (a.author?.kind === 'virtual' && a.author?.id) {
        virtualAvatar.set(a.author.id, { avatar: a.author.avatar, color: a.author.color });
      }
    }
    const identityById = new Map();
    const identityByName = new Map();
    for (const i of d.identities || []) {
      if (!userIds.has(i.owner)) continue;
      const ownerInput = userInputById.get(i.owner);
      const virtualAuthor = i.kind === 'virtual' ? virtualAvatar.get(i.id) : null;
      const row = {
        id: i.id,
        owner_id: i.owner,
        name: i.name,
        kind: i.kind === 'virtual' ? 'virtual' : 'self',
        bio: i.desc || '',
        avatar: i.avatar || virtualAuthor?.avatar || (i.kind === 'virtual' ? String(i.name || '').slice(0, 1) : ownerInput?.avatar) || String(i.name || '').slice(0, 1) || null,
        color: i.color || virtualAuthor?.color || ownerInput?.color || 'c1',
        role_label: i.role || null,
        works_base: Number(i.works) || 0,
        joined_at: cnToUtc(i.since || d.users?.[i.owner]?.joined || new Date().toISOString().slice(0, 10)),
        created_at: now,
        updated_at: now
      };
      insert('identities', row);
      identityById.set(row.id, row);
      if (!identityByName.has(row.name)) identityByName.set(row.name, row);
    }
    // Ensure each account has its self identity.
    for (const u of allUserInputs) {
      if (!userIds.has(u.id)) continue;
      const self = Array.from(identityById.values()).find((x) => x.owner_id === u.id && x.kind === 'self');
      if (!self) {
        const row = {
          id: 'i_self_' + u.id,
          owner_id: u.id,
          name: u.name,
          kind: 'self',
          bio: u.bio || '',
          avatar: u.avatar || String(u.name || '').slice(0, 1) || null,
          color: u.color || 'c1',
          role_label: '本尊',
          works_base: 0,
          joined_at: cnToUtc(u.joined),
          created_at: now,
          updated_at: now
        };
        insert('identities', row);
        identityById.set(row.id, row);
        if (!identityByName.has(row.name)) identityByName.set(row.name, row);
      }
    }
    const selfIdentityOf = (userId) => Array.from(identityById.values()).find((x) => x.owner_id === userId && x.kind === 'self');
    const identityByNameSafe = (name) => {
      const exact = Array.from(identityById.values()).filter((x) => x.name === name);
      return exact[0] || identityByName.get(name) || null;
    };

    // Admin roles and accounts.
    const roles = [
      { id: 'role_super', name: '超级管理员', level: 1, description: '全部权限，包含管理员管理与规则配置。', permissions: ['*'] },
      { id: 'role_admin', name: '管理员', level: 2, description: '内容、社区、季刊与公告管理。', permissions: ['review.read','review.write','content.read','content.write','community.read','community.write','journal.read','journal.write','notifications.write','users.read'] },
      { id: 'role_reviewer', name: '审核员', level: 3, description: '审核队列与复核，不可删除/封禁/修改规则。', permissions: ['review.read','review.write'] },
      { id: 'role_content_editor', name: '内容编辑', level: 4, description: '文章审核、内容管理、季刊评审与消息。', permissions: ['review.read','review.write','content.read','content.write','journal.read','journal.write','notifications.write'] },
      { id: 'role_community', name: '社区管理员', level: 5, description: '举报、申诉、评论、频道与限时禁言。', permissions: ['community.read','community.write','review.read','review.write','journal.read'] },
      { id: 'role_journal', name: '季刊编辑', level: 6, description: '季刊、征稿、收录与季刊消息。', permissions: ['journal.read','journal.write','notifications.write'] },
      { id: 'role_observer', name: '数据观察员', level: 7, description: '只读访问统计、审计与评分记录。', permissions: ['stats.read','audit.read','scoring.read'] },
      { id: 'role_intern', name: '实习审核', level: 8, description: '只读审核队列，不可终审。', permissions: ['review.read'] },
      { id: 'role_system', name: '审核模块', level: 99, description: '系统模块，不对应登录账号。', permissions: [] }
    ];
    const roleIdByName = new Map();
    for (const role of roles) {
      insert('admin_roles', {
        id: role.id, name: role.name, level: role.level, description: role.description,
        permissions_json: JSON.stringify(role.permissions), created_at: now
      });
      roleIdByName.set(role.name, role.id);
    }
    const adminByName = new Map();
    for (const a of d.admin?.admins || []) {
      if (a.special || a.id === 'system') continue;
      const roleId = roleIdByName.get(a.role) || 'role_admin';
      const admin = {
        id: a.id, user_id: userIds.has(a.id) ? a.id : null, username: a.id, display_name: a.name,
        email: a.email || null, password_hash: seedAdminPassword, role_id: roleId,
        status: a.status === '正常' ? 'active' : 'active', created_at: cnToUtc(a.since), updated_at: now,
        last_login_at: a.lastLogin ? cnToUtc(a.lastLogin) : null
      };
      insert('admins', admin);
      adminByName.set(a.name, { id: admin.id, username: admin.username });
    }

    // Journals and the current CFP.
    const journalRows = [];
    for (const j of d.journals || []) {
      const editor = identityByNameSafe(j.editor);
      insert('journals', {
        id: j.id, issue_no: j.issue, season: j.season, theme: j.theme, en: j.en || '',
        intro: j.intro || '', editor_note: '', cfp_text: '', editor_identity_id: editor?.id || null,
        status: 'published', published_at: cnToUtc(j.date), pages: Number(j.pages) || null,
        cover_colors_json: JSON.stringify(j.colors || ['#274136','#101a14']),
        sort_order: Number(String(j.id).replace(/\D/g, '')) || 0, created_at: now, updated_at: now
      });
      journalRows.push(j);
    }
    if (d.currentCall) {
      const c = d.currentCall;
      const editor = identityByNameSafe(c.editor);
      insert('journals', {
        id: 'j13', issue_no: c.issue, season: c.season, theme: c.theme, en: c.en || '',
        intro: c.intro || '', editor_note: '', cfp_text: c.intro || '',
        editor_identity_id: editor?.id || null, status: 'cfp', submission_deadline: cnToUtc(c.deadline),
        expected_publish_at: null, published_at: null, submissions_base: Number(c.submitted) || 0,
        cover_colors_json: JSON.stringify(c.colors || ['#3b3420','#141008']),
        sort_order: 13, created_at: now, updated_at: now
      });
    }
    // Users' seeded social relationships.
    for (const followee of ['palala', 'heimao', 'jingling']) {
      if (userIds.has('u10086') && userIds.has(followee)) {
        insert('follows', { follower_id: 'u10086', followee_id: followee, created_at: now });
      }
    }

    // Users' displayed activity/works/follow counts are imported from the prototype as base plus real rows.
    const actualFollowing = new Map();
    const actualFollowers = new Map();
    for (const f of db.prepare('SELECT follower_id, followee_id FROM follows').all()) {
      actualFollowing.set(f.follower_id, (actualFollowing.get(f.follower_id) || 0) + 1);
      actualFollowers.set(f.followee_id, (actualFollowers.get(f.followee_id) || 0) + 1);
    }

    // Articles, tags, authors, references.
    const articlesById = new Map();
    const articlesByNo = new Map();
    const originalWorks = new Map();
    for (const a of d.articles || []) {
      articlesById.set(a.id, a);
      articlesByNo.set(a.no, a.id);
    }

    for (const a of d.articles || []) {
      const author = a.author || {};
      let identity = null;
      if (author.kind === 'virtual') {
        identity = identityById.get(author.id) || identityByNameSafe(author.name);
      } else {
        const ownerId = userIds.has(author.id) ? author.id : userByName.get(author.name);
        identity = ownerId ? selfIdentityOf(ownerId) : identityByNameSafe(author.name);
      }
      if (!identity) throw new Error('无法为文章找到作者身份: ' + a.id + ' ' + JSON.stringify(author));
      const map = {
        '精品': { status: 'published', quality: 'featured' },
        '正常': { status: 'published', quality: 'normal' },
        '预警': { status: 'published', quality: 'warning' },
        '锁定': { status: 'published', quality: 'locked' },
        '待审核': { status: 'pending', quality: 'new' }
      };
      const mapped = map[a.status] || { status: 'published', quality: 'normal' };
      const bodyText = Array.isArray(a.body) ? a.body.map((b) => b.x || '').join('\n') : (a.abstract || '');
      const wordCount = bodyText.replace(/\s/g, '').length;
      const date = a.date ? cnToUtc(a.date) : now;
      insert('articles', {
        id: a.id, article_no: a.no, zone: a.zone, title: a.title, subtitle: a.subtitle || '',
        abstract: a.abstract || '', author_identity_id: identity.id,
        body_json: a.body ? JSON.stringify(a.body) : null,
        body_text: bodyText,
        references_text_json: JSON.stringify(a.refs || []),
        source_url: null, source_file_id: null, watermark: 1,
        download_allowed: a.download ? 1 : 0, is_original: a.original === false ? 0 : 1,
        status: mapped.status, quality_state: mapped.quality,
        editor_featured: a.featured ? 1 : 0, pinned: 0, allow_debate: 1,
        up_base: Number(a.up) || 0, down_base: Number(a.down) || 0,
        up_count: Number(a.up) || 0, down_count: Number(a.down) || 0,
        views: Number(a.views) || 0, comment_count: Number(a.comments) || 0,
        score: 12.5 * ((Number(a.up) || 0) - (Number(a.down) || 0)) / ((Number(a.up) || 0) + (Number(a.down) || 0) + 15),
        published_at: mapped.status === 'published' ? date : null,
        created_at: date, updated_at: now,
        last_reviewed_at: mapped.status === 'published' ? date : null,
        word_count: wordCount,
        cover_color: '#f6f4ee'
      });
      insert('article_authors', {
        article_id: a.id, identity_id: identity.id, role: 'primary', status: 'accepted',
        contribution: null, invited_by_user_id: identity.owner_id, created_at: date, updated_at: now
      });
      let tagPos = 0;
      for (const tag of a.tags || []) {
        const id = tagId(tag);
        db.prepare('INSERT OR IGNORE INTO tags(id,name,created_at) VALUES(?,?,?)').run(id, tag, now);
        db.prepare('INSERT OR IGNORE INTO article_tags(article_id,tag_id,position) VALUES(?,?,?)').run(a.id, id, tagPos++);
      }
      originalWorks.set(identity.id, (originalWorks.get(identity.id) || 0) + 1);
    }

    // Default demo favorites can only be inserted after the article rows exist.
    for (const articleId of ['a1', 'a4', 'a7', 'a9', 'a14']) {
      if (articlesById.has(articleId) && userIds.has('u10086')) {
        insert('favorites', { user_id: 'u10086', article_id: articleId, folder_id: null, created_at: now });
      }
    }

    for (const j of journalRows) {
      let pos = 0;
      for (const articleId of j.articles || []) {
        if (!articlesById.has(articleId)) continue;
        insert('journal_articles', { journal_id: j.id, article_id: articleId, position: pos++, added_at: now });
      }
    }

    // Article citation / debate relations. Deduplicate by source, target, relation.
    const relationKeys = new Set();
    function addRelation(sourceId, targetRef, relation) {
      const targetId = articlesById.has(targetRef) ? targetRef : (articlesByNo.get(targetRef) || null);
      const target = targetId ? articlesById.get(targetId) : null;
      const key = `${sourceId}|${targetId || targetRef}|${relation}`;
      if (relationKeys.has(key)) return;
      relationKeys.add(key);
      const source = articlesById.get(sourceId);
      if (!source) return;
      insert('article_references', {
        article_id: sourceId, relation, target_article_id: targetId,
        target_article_no: target ? target.no : String(targetRef), target_title_snapshot: target ? target.title : null,
        target_version_no: target ? 1 : null,
        created_at: cnToUtc(source.date)
      });
    }
    for (const a of d.articles || []) {
      const relation = a.zone === 'D' ? 'debate' : 'cite';
      for (const ref of a.cited || []) addRelation(a.id, ref, relation);
      for (const ref of a.citedBy || []) {
        const sourceId = articlesById.has(ref) ? ref : articlesByNo.get(ref);
        if (sourceId) {
          const sourceDoc = articlesById.get(sourceId);
          addRelation(sourceId, a.id, sourceDoc?.zone === 'D' ? 'debate' : 'cite');
        }
      }
    }

    // Seed fallback article comments to match the prototype's reading pages.
    const fallbackComments = [
      { name: '帕拉拉', color: 'c2', time: '2 小时前', text: '“可引用性不是学术化的装饰，而是让后来者能够安全误读的基础设施”——这句我想抄进下一期编辑手记。', likes: 12, replies: [{ name: '用户10086', color: 'c1', time: '1 小时前', text: '抄，记得标注来源。', likes: 2 }] },
      { name: '黑猫不睡', color: 'c3', time: '3 小时前', text: '有一个小问题：如果作者本人后来修改了设定，旧文章的引用关系要不要保留？现在的编号体系好像没有版本号。', likes: 8, replies: [] },
      { name: '绿叶教授', color: 'c3', time: '5 小时前', text: '同意代价那一段，但“灵力像体力、魔力像信用”这个二分有点太干净了。西幻里也有把魔力写成天赋血脉的。', likes: 5, replies: [{ name: '用户10086', color: 'c1', time: '4 小时前', text: '是的，文中是理想型，不是历史分期。后面会补一段边界说明。', likes: 3 }] },
      { name: '某位炼金学者', color: 'c4', time: '昨天 22:14', text: '从实验记录的角度看，“代价”最好能被计量，否则读者无法判断一次选择到底有多重。', likes: 3, replies: [] }
    ];
    function addComment({ scopeType, scopeId, parentId, name, color, text, likes = 0, createdAt }) {
      const identity = identityByNameSafe(name);
      const id = 'c_' + crypto.randomBytes(8).toString('base64url').replace(/[-_]/g, 'x');
      insert('comments', {
        id, scope_type: scopeType, scope_id: scopeId, parent_id: parentId || null,
        author_user_id: identity?.owner_id || null, author_identity_id: identity?.id || null,
        author_name_snapshot: name, content: text, like_count: Number(likes) || 0,
        dislike_count: 0, status: 'visible', created_at: createdAt, updated_at: createdAt
      });
      return id;
    }
    for (const a of d.articles || []) {
      for (const c of fallbackComments) {
        const parentId = addComment({ scopeType: 'article', scopeId: a.id, parentId: null, name: c.name, color: c.color, text: c.text, likes: c.likes, createdAt: relativeHours(6) });
        for (const r of c.replies || []) {
          addComment({ scopeType: 'article', scopeId: a.id, parentId, name: r.name, color: r.color, text: r.text, likes: r.likes, createdAt: relativeHours(4) });
        }
      }
    }

    // Channel posts and their comments.
    for (const p of d.posts || []) {
      const authorName = p.author?.name || '';
      const identity = identityByNameSafe(authorName);
      insert('posts', {
        id: p.id, title: p.title, body_json: JSON.stringify(p.content || []), excerpt: p.excerpt || '',
        author_user_id: identity?.owner_id || null, author_identity_id: identity?.id || null,
        linked_article_id: p.linked && articlesById.has(p.linked) ? p.linked : null,
        status: 'published', pinned: 0, locked: 0, view_count: Number(p.views) || 0,
        like_count: Number(p.likes) || 0, comment_count: Number(p.comments) || 0,
        created_at: cnToUtc(p.date), updated_at: now
      });
    }
    for (const group of d.channelReplies || []) {
      for (const r of group.replies || []) {
        const identity = identityByNameSafe(r.name);
        insert('comments', {
          id: 'c_' + crypto.randomBytes(8).toString('base64url').replace(/[-_]/g, 'x'),
          scope_type: 'post', scope_id: group.postId, parent_id: null,
          author_user_id: identity?.owner_id || null, author_identity_id: identity?.id || null,
          author_name_snapshot: r.name, content: r.text, like_count: Number(r.likes) || 0,
          dislike_count: 0, status: 'visible', created_at: relativeHours(2), updated_at: relativeHours(2)
        });
      }
    }

    // Notifications for the demo account.
    for (const n of d.notifications || []) {
      insert('notifications', {
        id: n.id, user_id: 'u10086', kind: n.kind || '系统', title: n.title, body: n.body || '',
        link: null, from_label: n.from || null, severity: 'info',
        read_at: n.unread ? null : relativeHours(24), created_at: cnToUtc(n.date), meta_json: '{}'
      });
    }

    // Direct-message conversations.
    for (const c of d.conversations || []) {
      const other = c.userId;
      if (!userIds.has('u10086') || !userIds.has(other)) continue;
      insert('conversations', { id: c.id, kind: 'dm', created_at: now, updated_at: now });
      insert('conversation_members', { conversation_id: c.id, user_id: 'u10086', last_read_at: c.unread ? relativeHours(1) : now, created_at: now });
      insert('conversation_members', { conversation_id: c.id, user_id: other, last_read_at: now, created_at: now });
      let offset = 10;
      for (const m of c.messages || []) {
        insert('messages', {
          id: 'm_' + crypto.randomBytes(8).toString('base64url').replace(/[-_]/g, 'x'), conversation_id: c.id,
          sender_id: m.from === 'me' ? 'u10086' : other, body: m.text, created_at: relativeHours(offset--),
          read_at: null, status: 'sent'
        });
      }
    }

    // Admin reports, appeals, messages and audit samples for the administration pages.
    for (const r of d.admin?.reports || []) {
      const reporterIdentity = identityByNameSafe(r.reporter || '');
      const target = r.target || '';
      const targetType = target.startsWith('评论') ? 'comment' : target.startsWith('帖子') ? 'post' : 'article';
      const status = r.status === '待处理' ? 'open' : r.status === '处理中' ? 'assigned' : 'resolved';
      insert('reports', {
        id: r.id, target_type: targetType, target_id: target, target_label_snapshot: target,
        reporter_user_id: reporterIdentity?.owner_id || null, reporter_label_snapshot: r.reporter || null,
        reason_code: r.type || '其他', reason_text: r.reason || '', evidence_url: null,
        status, priority: r.priority || '中', assignee_admin_id: null, snapshot_json: '{}',
        resolution: status === 'resolved' ? '已处理' : null, handled_by_admin_id: null,
        created_at: cnToUtc('2026-' + (r.time || '12-13 10:00')), updated_at: now,
        resolved_at: status === 'resolved' ? now : null
      });
    }
    for (const a of d.admin?.appeals || []) {
      const identity = identityByNameSafe(a.user || '');
      const status = a.status === '待复核' ? 'open' : a.status === '处理中' ? 'reviewing' : a.status === '已通过' ? 'accepted' : 'dismissed';
      insert('appeals', {
        id: a.id, user_id: identity?.owner_id || 'u10086', sanction_id: null, target_type: 'article',
        target_id: a.target || '', target_label_snapshot: a.target || '', reason: a.reason || '', evidence_url: null,
        status, rule_version: 'v3', resolution: a.status === '已通过' ? '通过' : null,
        handled_by_admin_id: null, created_at: cnToUtc('2026-' + (a.time || '12-12 12:00')), updated_at: now,
        resolved_at: status === 'accepted' || status === 'dismissed' ? now : null
      });
    }
    for (const m of d.admin?.messages || []) {
      const status = m.status === '草稿' ? 'draft' : 'published';
      const author = m.author ? adminByName.get(m.author) : null;
      insert('announcements', {
        id: m.id, title: m.title, body: Array.isArray(m.body) ? m.body.join('\n\n') : String(m.body || ''),
        sender_label: m.author || 'Super Nature编辑部', audience_json: '{"type":"all"}', status,
        author_admin_id: author ? author.id : null, published_at: status === 'published' ? cnToUtc(m.date) : null,
        created_at: cnToUtc(m.date), updated_at: now
      });
    }

    for (const l of d.admin?.audit || []) {
      const actorId = identityByNameSafe(l.actor || '')?.owner_id || null;
      insert('audit_logs', {
        actor_type: l.actor === '系统' ? 'system' : 'admin', actor_id: actorId, actor_name: l.actor,
        actor_role: null, action: l.action || '操作', target_type: null, target_id: l.target || null,
        target_label: l.target || null, before_json: null, after_json: null,
        basis: l.detail || null, ip: null, created_at: cnToUtc('2026-' + (l.time || '12-13 10:00'))
      });
    }
    for (const l of d.admin?.loginRecords || []) {
      const admin = adminByName.get(l.name) || (l.adminId ? { id: l.adminId } : null);
      if (!admin) continue;
      insert('admin_login_records', {
        admin_id: admin.id, username: admin.username, success: l.result === '成功' ? 1 : 0,
        reason: l.result === '成功' ? null : l.result, ip: l.ip || null, user_agent: l.device || null,
        created_at: cnToUtc(l.time)
      });
    }

    // Scoring rule version and baseline settings.
    insert('rule_versions', {
      version: 'v3', k: 12.5, c: 15, featured_threshold: 8, warning_threshold: -5, lock_threshold: -8,
      min_votes: 5, edit_window_hours: 72, author_votes_count: 0,
      change_note: '原型期评分公式', change_reason: '初始版本', created_by_admin_id: null,
      effective_at: cnToUtc('2026-12-08 12:00'), created_at: now
    });
    insert('settings', { key: 'current_rule_version', value: JSON.stringify('v3'), updated_at: now });
    insert('settings', { key: 'site', value: JSON.stringify({ name: 'Super Nature', title: '虚构设定文献库', seededAt: now }), updated_at: now });
    insert('settings', { key: 'registration', value: JSON.stringify({ requireEmail: false, requirePhone: false, allowOffline: true }), updated_at: now });

    // Adjust base counters so the imported prototype totals remain stable while real relation rows still count.
    const actualWorks = new Map();
    for (const row of db.prepare(`SELECT i.id AS identity_id, i.owner_id, COUNT(a.id) AS n
      FROM identities i LEFT JOIN article_authors aa ON aa.identity_id=i.id AND aa.status='accepted'
      LEFT JOIN articles a ON a.id=aa.article_id AND a.deleted_at IS NULL
      WHERE i.deleted_at IS NULL GROUP BY i.id`).all()) {
      actualWorks.set(row.identity_id, Number(row.n) || 0);
    }
    const userIdentity = db.prepare(`SELECT owner_id, SUM(CASE WHEN aa.article_id IS NOT NULL THEN 1 ELSE 0 END) AS n
      FROM identities i LEFT JOIN article_authors aa ON aa.identity_id=i.id AND aa.status='accepted'
      LEFT JOIN articles a ON a.id=aa.article_id AND a.deleted_at IS NULL
      WHERE i.deleted_at IS NULL GROUP BY i.owner_id`).all();
    const userWorksMap = new Map(userIdentity.map((r) => [r.owner_id, Number(r.n) || 0]));

    for (const u of allUserInputs) {
      if (!userIds.has(u.id)) continue;
      const targetWorks = Number(u.works) || 0;
      const actual = userWorksMap.get(u.id) || 0;
      const actualFollowingCount = actualFollowing.get(u.id) || 0;
      const actualFollowerCount = actualFollowers.get(u.id) || 0;
      db.prepare(`UPDATE users SET works_base=?, following_base=?, followers_base=? WHERE id=?`).run(
        Math.max(0, targetWorks - actual),
        Math.max(0, Number(u.following || 0) - actualFollowingCount),
        Math.max(0, Number(u.followers || 0) - actualFollowerCount),
        u.id
      );
    }
    for (const i of d.identities || []) {
      if (!identityById.has(i.id)) continue;
      const target = Number(i.works) || 0;
      const actual = actualWorks.get(i.id) || 0;
      db.prepare('UPDATE identities SET works_base=? WHERE id=?').run(Math.max(0, target - actual), i.id);
    }
  });

  return {
    seeded: true,
    users: db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
    identities: db.prepare('SELECT COUNT(*) AS n FROM identities').get().n,
    articles: db.prepare('SELECT COUNT(*) AS n FROM articles').get().n,
    admins: db.prepare('SELECT COUNT(*) AS n FROM admins').get().n,
    journals: db.prepare('SELECT COUNT(*) AS n FROM journals').get().n
  };
}

if (require.main === module) {
  const result = seedDatabase();
  console.log(JSON.stringify(result, null, 2));
}

module.exports = { seedDatabase };
