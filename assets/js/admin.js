/* ============================================================
   Admin console — shell + ten modules
   ============================================================ */
(function () {
  const SN = window.SN;
  const d = SN.data;
  const admin = d.admin;

  // 原型层的“后台数据库”：管理员账号与登录记录的本地持久化
  function loadAdminStore() {
    if (SN.adminServerMode) return;
    try {
      const savedAdmins = JSON.parse(localStorage.getItem('sn_admin_admins') || 'null');
      if (Array.isArray(savedAdmins) && savedAdmins.length) admin.admins = savedAdmins;
      const savedLogins = JSON.parse(localStorage.getItem('sn_admin_logins') || 'null');
      if (Array.isArray(savedLogins) && savedLogins.length) {
        const base = admin.loginRecords || [];
        const seen = new Set(savedLogins.map((x) => x.adminId + x.time));
        admin.loginRecords = savedLogins.concat(base.filter((x) => !seen.has(x.adminId + x.time)));
      }
    } catch (e) { /* 原型环境忽略持久化错误 */ }
  }
  function saveAdminStore() {
    try { localStorage.setItem('sn_admin_admins', JSON.stringify(admin.admins)); } catch (e) { /* ignore */ }
  }
  function saveLoginRecords() {
    try { localStorage.setItem('sn_admin_logins', JSON.stringify(admin.loginRecords)); } catch (e) { /* ignore */ }
  }
  function readAdminSession() {
    if (SN.adminServerMode) return SN.adminBoot && SN.adminBoot.admin ? SN.adminBoot.admin : null;
    try { return JSON.parse(sessionStorage.getItem('sn_admin_auth') || 'null'); } catch (e) { return null; }
  }
  function writeAdminSession(adminUser) {
    if (SN.adminServerMode) return;
    try { sessionStorage.setItem('sn_admin_auth', JSON.stringify(adminUser)); } catch (e) { /* ignore */ }
  }
  function clearAdminSession() {
    if (SN.adminServerMode) return;
    try { sessionStorage.removeItem('sn_admin_auth'); } catch (e) { /* ignore */ }
  }
  loadAdminStore();

  const pages = {
    dashboard: { title: '仪表盘', kicker: 'OVERVIEW', desc: '今日站点概况与待处理事项。' },
    review: { title: '审核队列', kicker: 'REVIEW QUEUE', desc: '待审核文章预览、通过、打回与分区调整。' },
    articles: { title: '文章管理', kicker: 'CONTENT', desc: '全部文章、状态与筛选。' },
    users: { title: '用户与身份', kicker: 'MEMBERS', desc: '账号、身份、封禁与限流。' },
    community: { title: '举报与申诉', kicker: 'COMMUNITY', desc: '举报工单、申诉复核与社区处置。' },
    journals: { title: '季刊管理', kicker: 'QUARTERLY', desc: '期目、征稿、收录与发布。' },
    scoring: { title: '评分与规则', kicker: 'SCORING', desc: '评分参数、阈值与版本记录。' },
    messages: { title: '消息公告', kicker: 'MESSAGES', desc: '站内信、公告与审核通知。' },
    audit: { title: '审计日志', kicker: 'AUDIT', desc: '所有管理操作的不可变记录。' },
    roles: { title: '管理员与权限', kicker: 'PERMISSIONS', desc: '角色、权限矩阵与成员。' },
    detail: { title: '管理员详情', kicker: 'ADMIN DETAIL', desc: '查看目标管理员的审计日志与登录记录。' }
  };

  const navGroups = [
    { label: '概览', items: [['dashboard', '仪表盘', 'chart']] },
    { label: '内容', items: [['review', '审核队列', 'file'], ['articles', '文章管理', 'layers'], ['journals', '季刊管理', 'folder']] },
    { label: '社区', items: [['community', '举报与申诉', 'flag'], ['users', '用户与身份', 'users']] },
    { label: '系统', items: [['scoring', '评分与规则', 'chart'], ['messages', '消息公告', 'message'], ['audit', '审计日志', 'audit'], ['roles', '管理员与权限', 'role']] }
  ];

  function navBadge(key) {
    if (key === 'review') return (admin.queue || []).length;
    if (key === 'community') {
      const reports = (admin.reports || []).filter((r) => !['已处理', '已驳回', '已关闭'].includes(r.status)).length;
      const appeals = (admin.appeals || []).filter((a) => !['已通过', '已维持'].includes(a.status)).length;
      return reports + appeals;
    }
    return 0;
  }

  const PAGE_PERMISSIONS = {
    review: ['review.read', 'review.write'],
    articles: ['content.read', 'content.write'],
    journals: ['journal.read', 'journal.write'],
    community: ['community.read', 'community.write'],
    users: ['users.read'],
    scoring: ['scoring.read'],
    messages: ['notifications.write'],
    audit: ['audit.read']
  };

  function adminIsSuper() {
    const me = SN.adminUser || {};
    const perms = me.permissions || [];
    return me.roleId === 'role_super' || me.role === '超级管理员' || perms.includes('*');
  }

  function hasAdminPermission(...keys) {
    if (!SN.adminServerMode || adminIsSuper()) return true;
    const perms = (SN.adminUser && SN.adminUser.permissions) || [];
    return keys.some((key) => perms.includes(key));
  }

  function canManageUsers() {
    if (!SN.adminServerMode) return false;
    if (adminIsSuper()) return true;
    const perms = (SN.adminUser && SN.adminUser.permissions) || [];
    return perms.includes('users.read') && perms.includes('community.write');
  }

  function pageAllowed(key) {
    if (!SN.adminServerMode) return true;
    if (key === 'dashboard') return true;
    if (key === 'roles' || key === 'detail') return adminIsSuper();
    const need = PAGE_PERMISSIONS[key] || [];
    return !need.length || hasAdminPermission(...need);
  }

  const visibleNavGroups = () => navGroups.map((g) => ({
    label: g.label,
    items: g.items.filter(([key]) => pageAllowed(key))
  })).filter((g) => g.items.length);

  const sidebar = () => `
    <aside class="admin-side" id="admin-side">
      <a class="admin-brand" href="../index.html"><span class="seal">SN</span><div><strong>SUPER NATURE</strong><span>ADMIN CONSOLE</span></div></a>
      <nav class="admin-nav" aria-label="后台导航">
        ${visibleNavGroups().map((g) => `<div class="nav-group"><div class="nav-group__label">${g.label}</div>${g.items.map(([k, label, icon]) => { const n = navBadge(k); return `<a class="side-link${k === current ? ' is-active' : ''}" href="${k === 'dashboard' ? 'index.html' : k + '.html'}">${SN.icon(icon)}<span>${label}</span>${n ? `<span class="n">${n}</span>` : ''}</a>`; }).join('')}</div>`).join('')}
      </nav>
      <div class="admin-side__foot">${SN.avatar(SN.adminUser ? SN.adminUser.name : '用户10086', 'c1', 'sm')}<div class="who"><strong>${SN.esc(SN.adminUser ? SN.adminUser.name : '用户10086')}</strong><span>${SN.esc(String(SN.adminUser ? SN.adminUser.role : 'SUPER ADMIN').toUpperCase())}</span></div><a href="../index.html">前台</a><button class="admin-logout" type="button" data-admin-password>改密</button><button class="admin-logout" type="button" data-admin-logout>退出</button></div>
    </aside>`;

  const topbar = () => `
    <header class="admin-top">
      <button class="icon-btn admin-menu-btn" type="button" data-admin-menu aria-label="打开菜单">${SN.icon('menu')}</button>
      <div class="admin-crumb"><span>管理后台</span><span>/</span><b>${pages[current].title}</b></div>
      <label class="admin-top__search">${SN.icon('search')}<input placeholder="搜索文章、用户、工单…" aria-label="后台搜索"></label>
      <div class="admin-top__actions">
        <a class="icon-btn" href="../index.html" title="返回前台">${SN.icon('external')}</a>
        ${pageAllowed('messages') ? `<a class="icon-btn" href="messages.html" title="消息">${SN.icon('bell')}<span class="badge-dot"></span></a>` : ''}
        ${SN.avatar(SN.adminUser ? SN.adminUser.name : '用户10086', 'c1', 'sm')}
      </div>
    </header>`;

  const pageHead = (actions) => `<div class="admin-page-head"><div><div class="kicker">${pages[current].kicker}</div><h1>${pages[current].title}</h1><p>${pages[current].desc}</p></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;

  const card = (title, sub, body, actions, flush) => `<section class="a-card"><div class="a-card__head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</div><div class="a-card__body${flush ? ' a-card__body--flush' : ''}">${body}</div></section>`;

  const kpi = (label, num, foot, icon) => `<div class="kpi"><div class="kpi__label"><span>${label}</span>${SN.icon(icon)}</div><div class="kpi__num">${num}</div><div class="kpi__foot">${foot}</div></div>`;

  const statusBadge = (s) => {
    if (s === '精品') return '<span class="badge badge--gold">精品</span>';
    if (s === '预警') return '<span class="badge">预警</span>';
    if (s === '锁定') return '<span class="badge">锁定</span>';
    if (s === '待审核') return '<span class="badge badge--ink">待审核</span>';
    if (s === '正常') return '<span class="badge badge--pine">正常</span>';
    return `<span class="badge badge--ink">${s}</span>`;
  };

  function renderDashboard() {
    const weekStart = (value) => {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return null;
      const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      return start;
    };
    const thisWeek = weekStart(new Date());
    const weekly = Array(12).fill(0);
    const zoneWeek = {};
    for (const article of (d.articles || [])) {
      const week = weekStart(article.createdAt || article.dateAdded || article.date);
      if (!week) continue;
      const diff = Math.round((thisWeek - week) / (7 * 86400000));
      const index = 11 - diff;
      if (index >= 0 && index < 12) weekly[index]++;
      if (diff === 0) zoneWeek[article.zone] = (zoneWeek[article.zone] || 0) + 1;
    }
    const weekMax = Math.max(1, ...weekly);
    const zoneMax = Math.max(1, ...Object.values(zoneWeek), 0);
    const overdueCount = (admin.queue || []).filter((q) => overdueDays(q) > 0).length;
    return `${pageHead(`${pageAllowed('review') ? `<a class="btn btn--ghost btn--sm" href="review.html">${SN.icon('file')}进入审核队列</a>` : ''}`)}
      <div class="kpi-grid">
        ${kpi('待审核', admin.metrics.pending, `${overdueCount ? `<b class="danger">${overdueCount}</b> 超期未审 · ` : ''}<b>${admin.metrics.pendingDelta}</b> 较昨日`, 'file')}
        ${kpi('今日投稿', admin.metrics.today, `<b>${admin.metrics.todayDelta}</b> 较上周同期`, 'upload')}
        ${kpi('待处理举报', admin.metrics.reports, `<b class="danger">${admin.metrics.reportsDelta}</b> 较昨日`, 'flag')}
        ${kpi('今日活跃', SN.num(admin.metrics.active), `<b>${admin.metrics.activeDelta}</b> 较上周`, 'users')}
      </div>
      <div class="dash-grid">
        ${card('近 12 周投稿', '按自然周统计', `<div class="chart">${weekly.map((v, i) => `<div class="chart__col" title="${v} 篇"><div class="chart__bars"><span class="chart__bar" style="height:${v / weekMax * 100}%"></span></div><span class="chart__x">W${i + 1}</span></div>`).join('')}</div><div class="chart-legend"><span><i style="background:var(--pine)"></i>投稿</span></div>`, `<span class="status status--ok">实时</span>`)}
        ${card('审核队列', '按等待时长排序', `<div class="queue-mini">${admin.queue.slice(0, 5).map((q) => `<a class="queue-mini__item" href="review.html">${SN.zoneTag(q.zone)}<div class="t"><strong>${SN.esc(q.title)}</strong><span>${SN.esc(q.no)} · ${SN.esc(q.author)}</span></div><span class="time">${q.time}</span></a>`).join('')}</div>`, `<a class="text-link" href="review.html">全部 ${SN.icon('arrow')}</a>`, true)}
      </div>
      <div class="dash-grid">
        ${card('最近操作', '来自审计日志', `<div class="activity">${admin.audit.slice(0, 6).map((l) => `<div class="activity__item"><span class="activity__dot ${l.type === 'ok' ? 'ok' : l.type === 'danger' ? 'accent' : ''}"></span><div><p>${SN.esc(l.actor)} · ${SN.esc(l.action)} <strong style="font-weight:500">${SN.esc(l.target)}</strong></p><span>${l.time} · ${SN.esc(l.detail)}</span></div></div>`).join('')}</div>`, `<a class="text-link" href="audit.html">审计日志 ${SN.icon('arrow')}</a>`, true)}
        ${card('分区分布', '本周新增投稿', `<div>${d.zones.map((z) => { const count = zoneWeek[z.key] || 0; return `<div style="padding:7px 0"><div class="row-between" style="font-size:10px;margin-bottom:4px"><span>${z.key} · ${z.name}</span><span class="mono" style="color:var(--ink-3)">${count}</span></div><div class="progress"><span style="width:${Math.round(count / zoneMax * 100)}%;background:var(--${z.color})"></span></div></div>`; }).join('')}</div>`)}
      </div>`;
  }

  function waitText(value) {
    const time = new Date(value).getTime();
    if (!Number.isFinite(time)) return '待审核';
    const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
    if (minutes < 60) return minutes + ' 分钟';
    const hours = Math.floor(minutes / 60);
    if (hours < 48) return hours + ' 小时';
    return Math.floor(hours / 24) + ' 天';
  }

  const ZONE_SLA_DAYS = { A: 7, B: 5, C: 3, D: 5, E: 3 };
  function overdueDays(item) {
    if (!item || !item.createdAt) return 0;
    const age = (Date.now() - new Date(item.createdAt).getTime()) / 86400000;
    const sla = ZONE_SLA_DAYS[item.zone] || 3;
    return Number.isFinite(age) && age > sla ? Math.floor(age - sla) || 1 : 0;
  }

  function renderReview() {
    const canWrite = hasAdminPermission('review.write');
    const canContent = hasAdminPermission('content.write');
    const q = admin.queue[selectedQueue];
    if (!q) {
      return `${pageHead(`<button class="btn btn--ghost btn--sm" data-refresh>${SN.icon('refresh')}刷新</button>`)}
        <section class="a-card"><div class="a-card__body"><div class="empty"><b>当前没有待审核文章</b><span>新的投稿会出现在这里。</span></div></div></section>`;
    }
    const hasContent = !!(q.body && q.body.length) || !!q.file;
    const zoneOptions = ['A', 'B', 'C', 'D', 'E'].map((zone) => `<option value="${zone}"${zone === q.zone ? ' selected' : ''}>${zone} 区 · ${SN.zone(zone).name}</option>`).join('');
    return `${pageHead(`<button class="btn btn--ghost btn--sm" data-refresh>${SN.icon('refresh')}刷新</button>`)}
      <div class="review-layout">
        <section class="a-card">
          <div class="a-tabs"><button class="a-tab is-active">待审核 <span class="n">${admin.queue.length}</span></button></div>
          <div class="a-toolbar"><label class="a-search">${SN.icon('search')}<input placeholder="搜索编号、标题…" id="review-search"></label><span class="grow"></span><span class="tiny muted">按等待时长</span></div>
          <div class="review-queue" id="review-queue">${admin.queue.map((it, i) => `<button class="queue-item${i === selectedQueue ? ' is-active' : ''}" data-queue="${i}"><div class="queue-item__top">${SN.zoneTag(it.zone)}<span class="no">${it.no}</span></div><h3>${SN.esc(it.title)}</h3><p>${SN.esc(it.author)} · ${it.kind} · ${it.words} 字${!it.file && !(it.body && it.body.length) ? ' · <span style="color:var(--danger)">缺正文</span>' : ''}${overdueDays(it) ? ` · <span style="color:var(--danger)">超期 ${overdueDays(it)} 天</span>` : ''}</p><div class="queue-item__foot"><span>${it.tags.join(' / ')}</span><span>${it.time}</span></div></button>`).join('')}</div>
        </section>
        <section class="a-card review-doc">
          <div class="review-doc__head">
            <div class="top">${SN.zoneTag(q.zone)}<span class="badge badge--ink">${q.kind}身份</span><span class="status ${overdueDays(q) ? 'status--danger' : 'status--warn'}">已等待 ${waitText(q.createdAt)}${overdueDays(q) ? ` · 超期 ${overdueDays(q)} 天` : ''}</span><span class="tiny muted">SLA ${ZONE_SLA_DAYS[q.zone] || 3} 天</span><span class="mono tiny" style="margin-left:auto">${q.no}</span></div>
            <h2>${SN.esc(q.title)}</h2>
            <div class="meta"><span>${SN.esc(q.author)}</span><span>·</span><span>${q.words} 字</span><span>·</span><span>${q.tags.join(' / ')}</span></div>
          </div>
          <div class="review-doc__body">
            <h3>摘要</h3><p>${SN.esc(q.abstract || '该稿件未填写摘要。')}</p>
            <h3>正文</h3>${q.body && q.body.length ? SN.articleBody({ body: q.body, abstract: q.abstract }) : '<div class="notice">该稿件没有提交正文内容，只能查看摘要。</div>'}
            ${!hasContent ? '<div class="notice" style="border-color:var(--danger);margin-top:12px">缺正文文件与正文内容：稿件不能通过发布。请退回作者补充，或在文章管理中由有权限的管理员补录正文后再审。</div>' : ''}
          </div>
          <div class="review-side">
            <dl class="data-list"><div class="data-row"><dt>投稿分区</dt><dd>${q.zone} 区 · ${SN.zone(q.zone).name}</dd></div><div class="data-row"><dt>身份类别</dt><dd>${q.kind} 身份</dd></div><div class="data-row"><dt>原创声明</dt><dd>${q.original ? '原创' : '转载 / 翻译'}${q.sourceUrl ? ` · <a class="text-link" href="${SN.esc(q.sourceUrl)}" target="_blank" rel="noopener">原文链接</a>` : ''}</dd></div><div class="data-row"><dt>引用</dt><dd>${q.cited && q.cited.length ? q.cited.map((r) => r.article_no ? `<a class="text-link" href="${SN.articleHref({ id: r.target_article_id })}" target="_blank" rel="noopener">${SN.esc(r.article_no)}</a>` : SN.esc(r.target_article_id || '已消失')).join(' · ') : '无'}</dd></div><div class="data-row"><dt>文件</dt><dd>${q.file ? `${SN.esc(q.file.name || '正文文件')} · ${(q.file.size / 1024).toFixed(1)} KB` : '未上传正文文件'}</dd></div>${canContent ? `<div class="data-row"><dt>调整分区</dt><dd><div class="row" style="gap:6px"><select class="a-select" id="review-zone" aria-label="调整稿件分区">${zoneOptions}</select><button class="btn btn--ghost btn--sm" type="button" data-review-zone>应用</button></div></dd></div>` : ''}</dl>
          </div>
          ${canWrite ? `<div style="padding:0 24px 14px"><textarea class="textarea" id="review-note" placeholder="审核意见（会通过站内信发送给作者；打回、退回、改区时必填）" style="min-height:64px;font-size:11px"></textarea></div>
          <div class="review-doc__foot" style="flex-wrap:wrap"><button class="btn btn--ghost btn--sm" data-review-action="reject">拒绝</button><button class="btn btn--ghost btn--sm" data-review-action="return">退回修改</button>${canContent ? `<button class="btn btn--ghost btn--sm" type="button" data-edit-article="${SN.esc(q.id)}">编辑稿件</button>` : ''}<span class="grow"></span>${!hasContent ? '<span class="tiny" style="color:var(--danger)">缺正文，补充后才能通过</span>' : ''}<button class="btn btn--sm" type="button" data-review-action="pass"${hasContent ? '' : ' disabled title="缺少正文文件或正文内容，不能通过发布"'}>通过并发布</button></div>` : '<div class="review-doc__foot"><span class="small muted">当前角色仅有查看审核队列的权限。</span></div>'}
        </section>
      </div>`;
  }

  function renderArticles() {
    const all = d.articles || [];
    const isPosted = (a) => a.statusKey === 'published' && !['预警', '锁定'].includes(a.status);
    const tabs = [
      ['all', '全部', all.length],
      ['published', '已发布', all.filter(isPosted).length],
      ['pending', '待审核', all.filter((a) => a.statusKey === 'pending').length],
      ['warning', '预警', all.filter((a) => a.status === '预警').length],
      ['locked', '锁定', all.filter((a) => a.status === '锁定').length]
    ];
    const preferred = ['待审核', '新稿', '正常', '精品', '预警', '锁定', '已退回', '已撤回', '已隐藏', '草稿', '已删除'];
    const statuses = Array.from(new Set(all.map((a) => a.status).filter(Boolean)));
    statuses.sort((a, b) => {
      const ia = preferred.indexOf(a); const ib = preferred.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || String(a).localeCompare(String(b));
    });
    const rows = all.map((a) => {
      const st = SN.statusOf(a.up, a.down);
      const search = [a.id, a.no, a.title, a.author && a.author.name, a.zone, a.status].join(' ').toLowerCase();
      const missingContent = a.hasBody === false && a.hasFile === false;
      const canEdit = hasAdminPermission('content.write');
      return `<tr data-article-row data-search="${SN.esc(search)}" data-zone="${SN.esc(a.zone || '')}" data-status="${SN.esc(a.status || '')}" data-status-key="${SN.esc(a.statusKey || '')}"><td class="mono" style="font-size:9px;white-space:nowrap">${SN.esc(a.no)}</td><td><span class="strong">${SN.esc(a.title)}</span>${missingContent ? '<span class="badge badge--ink" style="margin-left:6px;color:var(--danger)">缺正文</span>' : ''}<span class="sub">${SN.esc(a.author.name)} · ${a.views} 阅读</span></td><td>${SN.zoneTag(a.zone)}</td><td>${SN.esc(a.author.name)}</td><td class="num">${st.score.toFixed(1)}</td><td>${statusBadge(a.status)}</td><td class="mono" style="font-size:9px;color:var(--ink-4)">${SN.date(a.date)}</td><td class="actions"><button class="btn btn--quiet btn--sm" type="button" data-view-article="${SN.esc(a.id)}">查看</button>${canEdit ? `<button class="btn btn--quiet btn--sm" type="button" data-edit-article="${SN.esc(a.id)}">编辑</button>` : ''}</td></tr>`;
    }).join('');
    return `${pageHead('')}
      <section class="a-card">
        <div class="a-tabs">${tabs.map(([key, label, count]) => `<button class="a-tab${key === 'all' ? ' is-active' : ''}" type="button" data-article-tab="${key}">${label} <span class="n">${count}</span></button>`).join('')}</div>
        <div class="a-table-toolbar"><div class="left"><label class="a-search">${SN.icon('search')}<input placeholder="搜索标题或编号…" id="article-search"></label><select class="a-select" id="article-zone"><option value="all">全部分区</option>${['A','B','C','D','E'].map((z) => `<option value="${z}">${z} 区</option>`).join('')}</select><select class="a-select" id="article-status"><option value="all">全部状态</option>${statuses.map((s) => `<option value="${SN.esc(s)}">${SN.esc(s)}</option>`).join('')}</select><button class="btn btn--quiet btn--sm" type="button" data-article-reset>重置筛选</button></div><div class="right"><span class="tiny muted">筛选实时生效</span></div></div>
        <div class="a-table table-wrap"><table class="table"><thead><tr><th>编号</th><th>标题</th><th>分区</th><th>作者</th><th class="num">评分</th><th>状态</th><th>更新</th><th class="actions">操作</th></tr></thead><tbody id="article-rows">${rows}${rows ? '' : '<tr><td colspan="8"><span class="tiny muted">暂无文章。</span></td></tr>'}<tr id="article-empty-row" hidden><td colspan="8"><span class="tiny muted">没有符合条件的文章。</span></td></tr></tbody></table></div>
        <div class="a-pagination"><span>共 ${all.length} 条 · 当前显示 <span id="article-visible-count">${all.length}</span> 条</span></div>
      </section>`;
  }

  function applyArticleFilters() {
    const rows = SN.qsa('[data-article-row]');
    if (!rows.length) return;
    const activeTab = SN.qs('[data-article-tab].is-active');
    const tab = activeTab ? activeTab.dataset.articleTab : 'all';
    const q = ((document.getElementById('article-search') || {}).value || '').trim().toLowerCase();
    const zone = (document.getElementById('article-zone') || {}).value || 'all';
    const status = (document.getElementById('article-status') || {}).value || 'all';
    let visible = 0;
    rows.forEach((row) => {
      let match = !q || String(row.dataset.search || '').includes(q);
      if (match && zone !== 'all') match = row.dataset.zone === zone;
      if (match && status !== 'all') match = row.dataset.status === status;
      if (match && tab === 'published') match = row.dataset.statusKey === 'published' && !['预警', '锁定'].includes(row.dataset.status);
      else if (match && tab === 'pending') match = row.dataset.statusKey === 'pending';
      else if (match && tab === 'warning') match = row.dataset.status === '预警';
      else if (match && tab === 'locked') match = row.dataset.status === '锁定';
      row.hidden = !match;
      if (match) visible++;
    });
    const count = document.getElementById('article-visible-count');
    if (count) count.textContent = String(visible);
    const empty = document.getElementById('article-empty-row');
    if (empty) empty.hidden = visible > 0;
  }

  function initArticlesPage() {
    const search = document.getElementById('article-search');
    if (!search) return;
    const apply = () => applyArticleFilters();
    search.addEventListener('input', apply);
    ['article-zone', 'article-status'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', apply);
    });
    SN.qsa('[data-article-tab]').forEach((button) => button.addEventListener('click', () => {
      SN.qsa('[data-article-tab]').forEach((x) => x.classList.toggle('is-active', x === button));
      const statusEl = document.getElementById('article-status');
      if (statusEl) statusEl.value = 'all';
      apply();
    }));
    const reset = SN.qs('[data-article-reset]');
    if (reset) reset.addEventListener('click', () => {
      search.value = '';
      ['article-zone', 'article-status'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = 'all'; });
      SN.qsa('[data-article-tab]').forEach((x) => x.classList.toggle('is-active', x.dataset.articleTab === 'all'));
      apply();
    });
    apply();
  }

  function renderUsers() {
    const rows = admin.usersAdmin || [];
    const flags = (u) => {
      const role = String(u.role || '');
      return {
        admin: !!(u.isAdmin || /管理员/.test(role)), editor: /编辑/.test(role),
        author: /作者/.test(role), reader: /读者/.test(role)
      };
    };
    const authorCount = rows.filter((u) => Number(u.works) > 0).length;
    const adminCount = rows.filter((u) => flags(u).admin).length;
    const restrictedCount = rows.filter((u) => u.status !== '正常').length;
    const abnormalCount = rows.filter((u) => u.abnormal).length;
    const identityCount = rows.reduce((n, u) => n + Number(u.identities || 0), 0);
    const tabs = [
      ['all', '全部用户', rows.length], ['authors', '作者', authorCount], ['admins', '管理员', adminCount],
      ['restricted', '限流 / 封禁', restrictedCount], ['abnormal', '异常账号', abnormalCount]
    ];
    const canManage = canManageUsers();
    const canMerge = SN.adminServerMode && adminIsSuper();
    const rowsHtml = rows.map((u) => {
      const f = flags(u);
      const search = [u.id, u.name, u.handle, u.email || '', u.phone || '', u.role || ''].join(' ').toLowerCase();
      return `<tr data-user-row data-search="${SN.esc(search)}" data-is-admin="${f.admin ? '1' : '0'}" data-works="${Number(u.works) || 0}" data-status="${SN.esc(u.status || '')}" data-abnormal="${u.abnormal ? '1' : '0'}" data-role-admin="${f.admin ? '1' : '0'}" data-role-editor="${f.editor ? '1' : '0'}" data-role-author="${f.author ? '1' : '0'}" data-role-reader="${f.reader ? '1' : '0'}" data-joined="${SN.esc(String(u.joinedAt || '').slice(0, 10))}" data-last="${SN.esc(u.lastLoginAt || '')}">
        <td><div class="row" style="gap:8px">${SN.avatar(u.name, 'c1', 'sm')}<span class="strong">${SN.esc(u.name)}</span>${u.abnormal ? '<span class="badge badge--gold">异常</span>' : ''}</div></td>
        <td class="mono" style="font-size:9px">@${SN.esc(u.handle)}</td><td>${SN.esc(u.role)}</td><td class="num">${u.identities}</td><td class="num">${u.works}</td>
        <td>${u.status === '正常' ? '<span class="status status--ok">正常</span>' : u.status === '封禁' ? '<span class="status status--danger">封禁</span>' : '<span class="status status--warn">限流</span>'}</td>
        <td class="mono" style="font-size:9px;color:var(--ink-4)">${u.joined}</td><td class="mono" style="font-size:9px;color:var(--ink-4)">${u.last}</td>
        <td class="actions"><button class="btn btn--quiet btn--sm" data-user="${SN.esc(u.id)}">详情</button>${canManage ? `<button class="btn btn--quiet btn--sm" data-sanction-user="${SN.esc(u.id)}">处置</button>` : ''}</td></tr>`;
    }).join('');
    return `${pageHead(canMerge ? `<button class="btn btn--sm" type="button" data-merge-users>${SN.icon('layers')}合并重复账号</button>` : '')}
      <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:12px">
        ${kpi('注册用户', String(rows.length), '真实账号数据', 'users')}
        ${kpi('作者', String(authorCount), '有已通过文章', 'edit')}
        ${kpi('身份总数', String(identityCount), '含本尊与虚拟身份', 'layers')}
        ${kpi('限流 / 封禁', String(restrictedCount), '当前限制状态', 'shield')}
      </div>
      <section class="a-card">
        <div class="a-tabs">${tabs.map(([key, label, count]) => `<button class="a-tab ${key === 'all' ? 'is-active' : ''}" type="button" data-user-tab="${key}">${label} <span class="n">${count}</span></button>`).join('')}</div>
        <div class="a-table-toolbar"><div class="left"><label class="a-search">${SN.icon('search')}<input id="user-search" placeholder="搜索昵称、用户名、邮箱、手机或用户 ID…"></label><select class="a-select" id="user-role-filter"><option value="all">全部角色</option><option value="admin">管理员</option><option value="editor">编辑</option><option value="author">作者</option><option value="reader">读者</option></select><select class="a-select" id="user-status-filter"><option value="all">全部状态</option><option value="正常">正常</option><option value="限流">限流</option><option value="封禁">封禁</option></select></div><div class="right"><span class="tiny muted">按账号加入时间排序</span></div></div>
        <div class="audit-filter" style="border-top:1px solid var(--rule)"><span class="tiny muted">注册时间</span><input class="input" id="user-joined-from" type="date" style="height:30px;font-size:10px;max-width:140px"><span class="tiny muted">至</span><input class="input" id="user-joined-to" type="date" style="height:30px;font-size:10px;max-width:140px"><select class="a-select" id="user-last-filter"><option value="all">最近登录不限</option><option value="week">近 7 天</option><option value="month">近 30 天</option><option value="never">从未登录</option></select><button class="btn btn--quiet btn--sm" type="button" data-user-reset>重置筛选</button><span class="grow"></span><span class="tiny muted" id="user-visible-count">当前显示 ${rows.length} 位</span></div>
        <div class="a-table table-wrap"><table class="table"><thead><tr><th>用户</th><th>用户名</th><th>角色</th><th class="num">身份</th><th class="num">作品</th><th>状态</th><th>加入</th><th>最近活跃</th><th class="actions">操作</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="9"><span class="tiny muted">暂无用户。</span></td></tr>'}</tbody></table></div>
        <div class="a-pagination"><span>共 ${rows.length} 位用户 · 当前显示 <span id="user-visible-count-bottom">${rows.length}</span> 位</span></div>
      </section>`;
  }

  function applyUserFilters() {
    const rows = SN.qsa('[data-user-row]');
    if (!rows.length) return;
    const activeTab = SN.qs('[data-user-tab].is-active');
    const tab = activeTab ? activeTab.dataset.userTab : 'all';
    const q = (document.getElementById('user-search') || {}).value || '';
    const role = (document.getElementById('user-role-filter') || {}).value || 'all';
    const status = (document.getElementById('user-status-filter') || {}).value || 'all';
    const joinedFrom = (document.getElementById('user-joined-from') || {}).value || '';
    const joinedTo = (document.getElementById('user-joined-to') || {}).value || '';
    const lastFilter = (document.getElementById('user-last-filter') || {}).value || 'all';
    const needle = q.trim().toLowerCase();
    const now = Date.now();
    let visible = 0;
    rows.forEach((row) => {
      let match = !needle || String(row.dataset.search || '').includes(needle);
      if (match && tab === 'authors') match = Number(row.dataset.works || 0) > 0;
      if (match && tab === 'admins') match = row.dataset.isAdmin === '1';
      if (match && tab === 'restricted') match = row.dataset.status !== '正常';
      if (match && tab === 'abnormal') match = row.dataset.abnormal === '1';
      if (match && role !== 'all') match = row.dataset[role === 'admin' ? 'roleAdmin' : role === 'editor' ? 'roleEditor' : role === 'author' ? 'roleAuthor' : 'roleReader'] === '1';
      if (match && status !== 'all') match = row.dataset.status === status;
      if (match && joinedFrom) match = (row.dataset.joined || '') >= joinedFrom;
      if (match && joinedTo) match = (row.dataset.joined || '') <= joinedTo;
      if (match && lastFilter !== 'all') {
        const last = row.dataset.last || '';
        if (!last) match = lastFilter === 'never';
        else if (lastFilter === 'never') match = false;
        else {
          const diff = now - new Date(last).getTime();
          match = Number.isFinite(diff) && diff <= (lastFilter === 'week' ? 7 : 30) * 86400000;
        }
      }
      row.hidden = !match;
      if (match) visible++;
    });
    const count = document.getElementById('user-visible-count');
    if (count) count.textContent = `当前显示 ${visible} 位`;
    const bottom = document.getElementById('user-visible-count-bottom');
    if (bottom) bottom.textContent = String(visible);
  }

  function initUsersPage() {
    const search = document.getElementById('user-search');
    if (!search) return;
    const apply = () => applyUserFilters();
    search.addEventListener('input', apply);
    ['user-role-filter', 'user-status-filter', 'user-joined-from', 'user-joined-to', 'user-last-filter'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', apply);
    });
    SN.qsa('[data-user-tab]').forEach((b) => b.addEventListener('click', () => {
      SN.qsa('[data-user-tab]').forEach((x) => x.classList.toggle('is-active', x === b));
      apply();
    }));
    const reset = SN.qs('[data-user-reset]');
    if (reset) reset.addEventListener('click', () => {
      if (search) search.value = '';
      ['user-role-filter', 'user-status-filter'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = 'all'; });
      ['user-joined-from', 'user-joined-to'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
      const last = document.getElementById('user-last-filter');
      if (last) last.value = 'all';
      SN.qsa('[data-user-tab]').forEach((x) => x.classList.toggle('is-active', x.dataset.userTab === 'all'));
      apply();
    });
    apply();
  }

  function renderBlockCommunityTab() {
    const rows = admin.blockRelations || [];
    const summary = admin.blockSummary || { total: rows.length, watch: 0, watchBlockers: 0, watchTargets: 0, windowDays: 7 };
    const effect = admin.blockJournalEffect === 'notice' ? 'notice' : 'fold';
    const canWrite = hasAdminPermission('community.write');
    const flagBadges = (flags) => (flags || []).length ? flags.map((f) => `<span class="badge badge--gold">${SN.esc(f)}</span>`).join(' ') : '<span class="tiny muted">—</span>';
    const rowsHtml = rows.map((r) => {
      const search = `${r.blockerName || ''} ${r.blockerHandle || ''} ${r.blockedName || ''} ${r.blockedHandle || ''}`.toLowerCase();
      return `<tr data-block-row data-search="${SN.esc(search)}" data-watch="${r.watch ? '1' : '0'}">
        <td><span class="strong">${SN.esc(r.blockerName || '')}</span><span class="sub">@${SN.esc(r.blockerHandle || '')}</span></td>
        <td><span class="strong">${SN.esc(r.blockedName || '')}</span><span class="sub">@${SN.esc(r.blockedHandle || '')}</span></td>
        <td class="mono" style="font-size:9px;color:var(--ink-4);white-space:nowrap">${SN.esc(r.time || '')}</td>
        <td>${r.watch ? '<span class="status status--warn">待观察</span> ' : ''}${flagBadges(r.flags)}</td>
      </tr>`;
    }).join('');
    return `
      <div style="padding:14px 18px;border-bottom:1px solid var(--rule)">
        <div class="row-between" style="gap:16px;flex-wrap:wrap">
          <div><h3 style="font-size:13px;margin-bottom:4px">拉黑对季刊的影响</h3><p class="small muted" style="margin:0;line-height:1.7">控制读者在季刊详情中看到已拉黑作者文章时，是折叠条目还是保留内容并给出提示。</p></div>
          <div class="row" style="gap:18px;flex-wrap:wrap">
            <label class="check"><input type="radio" name="block-journal-effect" value="fold" ${effect === 'fold' ? 'checked' : ''}>折叠文章</label>
            <label class="check"><input type="radio" name="block-journal-effect" value="notice" ${effect === 'notice' ? 'checked' : ''}>仅提示不折叠</label>
            ${canWrite ? '<button class="btn btn--sm" type="button" data-save-block-effect>保存设置</button>' : '<span class="small muted">当前角色只读</span>'}
          </div>
        </div>
      </div>
      <div class="row" style="gap:32px;padding:14px 18px;border-bottom:1px solid var(--rule);flex-wrap:wrap">
        <div><div class="tiny muted">拉黑关系</div><div style="font-family:var(--serif);font-size:26px;line-height:1.25">${summary.total || 0}</div></div>
        <div><div class="tiny muted">待观察关系</div><div style="font-family:var(--serif);font-size:26px;line-height:1.25">${summary.watch || 0}</div></div>
        <div><div class="tiny muted">涉及拉黑者</div><div style="font-family:var(--serif);font-size:26px;line-height:1.25">${summary.watchBlockers || 0}</div></div>
        <div><div class="tiny muted">被集中拉黑</div><div style="font-family:var(--serif);font-size:26px;line-height:1.25">${summary.watchTargets || 0}</div></div>
        <div class="grow"></div>
        <div class="tiny muted" style="align-self:flex-end">异常识别范围：近 ${summary.windowDays || 7} 天；同一用户 24 小时内批量拉黑、同一文章下多名评论者被拉黑或同一用户被多人集中拉黑时标记为“待观察”。</div>
      </div>
      <div class="a-toolbar"><label class="a-search">${SN.icon('search')}<input id="block-search" placeholder="搜索拉黑者、被拉黑者或账号…"></label><select class="a-select" id="block-filter"><option value="all">全部关系</option><option value="watch">仅待观察</option></select><span class="grow"></span><span class="tiny muted">共 ${rows.length} 条</span></div>
      ${rows.length ? `<div class="a-table table-wrap"><table class="table"><thead><tr><th>拉黑者</th><th>被拉黑者</th><th>时间</th><th>异常标记</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>` : '<div style="padding:22px 18px" class="small muted">目前没有拉黑关系。用户在前台拉黑其他用户后会出现在这里。</div>'}`;
  }

  function renderCommunity() {
    const reports = admin.reports;
    const appeals = admin.appeals;
    const blockRows = admin.blockRelations || [];
    const tab = communityTab;
    const reportClosed = reports.filter((r) => ['已处理', '已驳回', '已关闭'].includes(r.status)).length;
    const appealClosed = appeals.filter((a) => ['已通过', '已维持'].includes(a.status)).length;
    const reportPending = reports.filter((r) => !['已处理', '已驳回', '已关闭'].includes(r.status));
    const appealPending = appeals.filter((a) => !['已通过', '已维持'].includes(a.status));
    const reportTypes = Array.from(new Set(reports.map((r) => r.type).filter(Boolean)));
    return `${pageHead('')}
      <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:12px">
        ${kpi('待处理举报', String(reportPending.length), `<b class="danger">${reportPending.filter((r) => r.priority === '高').length}</b> 高优先级`, 'flag')}
        ${kpi('待复核申诉', String(appealPending.length), `<b>${appealPending.filter((a) => a.status === '处理中').length}</b> 处理中`, 'audit')}
        ${kpi('已结案举报', String(reportClosed), `<b>${reports.length}</b> 举报总数`, 'check')}
        ${kpi('已复核申诉', String(appealClosed), `<b>${appeals.length}</b> 申诉总数`, 'clock')}
      </div>
      <section class="a-card">
        <div class="a-tabs"><button class="a-tab ${tab === 'reports' ? 'is-active' : ''}" data-community-tab="reports">举报工单 <span class="n">${reports.length}</span></button><button class="a-tab ${tab === 'appeals' ? 'is-active' : ''}" data-community-tab="appeals">申诉复核 <span class="n">${appeals.length}</span></button><button class="a-tab ${tab === 'blocks' ? 'is-active' : ''}" data-community-tab="blocks">拉黑关系 <span class="n">${blockRows.length}</span></button></div>
        ${tab === 'blocks' ? renderBlockCommunityTab() : tab === 'reports' ? `<div class="a-toolbar"><label class="a-search">${SN.icon('search')}<input placeholder="搜索工单号、目标或举报人…" id="report-search"></label><select class="a-select" id="report-type"><option value="all">全部类型</option>${reportTypes.map((t) => `<option value="${SN.esc(t)}">${SN.esc(t)}</option>`).join('')}</select><select class="a-select" id="report-priority"><option value="all">全部优先级</option><option value="高">高</option><option value="中">中</option><option value="低">低</option></select><span class="grow"></span><span class="tiny muted" id="report-visible-count">当前显示 ${reports.length} 条</span></div>
        <div class="a-table table-wrap"><table class="table"><thead><tr><th>工单号</th><th>目标</th><th>类型</th><th>举报人</th><th>理由</th><th>优先级</th><th>状态</th><th>时间</th><th class="actions">操作</th></tr></thead><tbody>${reports.map((r) => `<tr data-community-report data-search="${SN.esc([r.id, r.target, r.type, r.reporter, r.reason, r.priority, r.status].join(' ').toLowerCase())}" data-type="${SN.esc(r.type || '')}" data-priority="${SN.esc(r.priority || '')}"><td class="mono" style="font-size:9px">${r.id}</td><td><span class="strong">${SN.esc(r.target)}</span></td><td>${SN.esc(r.type)}</td><td>${SN.esc(r.reporter)}</td><td style="max-width:280px"><span class="sub" style="margin:0;color:var(--ink-3);font-size:9.5px;white-space:normal;line-height:1.5">${SN.esc(r.reason)}</span></td><td>${r.priority === '高' ? '<span class="badge">高</span>' : r.priority === '中' ? '<span class="badge badge--gold">中</span>' : '<span class="badge badge--ink">低</span>'}</td><td>${r.status === '待处理' ? '<span class="status status--warn">待处理</span>' : r.status === '处理中' ? '<span class="status">处理中</span>' : r.status === '已驳回' ? '<span class="status status--danger">已驳回</span>' : r.status === '已关闭' ? '<span class="status">已关闭</span>' : '<span class="status status--ok">已处理</span>'}${r.action ? `<span class="tiny muted" style="display:block">${SN.esc(r.action)}</span>` : ''}</td><td class="mono" style="font-size:9px;color:var(--ink-4)">${r.time}</td><td class="actions">${['已处理','已驳回','已关闭'].includes(r.status) ? '<span class="tiny muted">已归档</span>' : `<button class="btn btn--quiet btn--sm" data-report="${r.id}">处理</button>`}</td></tr>`).join('')}</tbody></table></div>` : `<div class="a-toolbar"><label class="a-search">${SN.icon('search')}<input placeholder="搜索申诉号、用户或目标…" id="appeal-search"></label><span class="grow"></span><span class="tiny muted" id="appeal-visible-count">当前显示 ${appeals.length} 条</span></div>
        <div class="a-table table-wrap"><table class="table"><thead><tr><th>申诉号</th><th>用户</th><th>目标</th><th>理由</th><th>状态</th><th>时间</th><th class="actions">操作</th></tr></thead><tbody>${appeals.map((a) => `<tr data-community-appeal data-search="${SN.esc([a.id, a.user, a.target, a.reason, a.status].join(' ').toLowerCase())}"><td class="mono" style="font-size:9px">${a.id}</td><td>${SN.esc(a.user)}</td><td><span class="strong">${SN.esc(a.target)}</span></td><td style="max-width:320px"><span class="sub" style="margin:0;color:var(--ink-3);font-size:9.5px;white-space:normal;line-height:1.55">${SN.esc(a.reason)}</span></td><td>${a.status === '待复核' ? '<span class="status status--warn">待复核</span>' : a.status === '已通过' ? '<span class="status status--ok">已通过</span>' : a.status === '已驳回' || a.status === '已维持' ? '<span class="status status--danger">已维持</span>' : '<span class="status">处理中</span>'}${a.action ? `<span class="tiny muted" style="display:block">${SN.esc(a.action)}</span>` : ''}</td><td class="mono" style="font-size:9px;color:var(--ink-4)">${a.time}</td><td class="actions">${['已通过','已维持'].includes(a.status) ? '<span class="tiny muted">已归档</span>' : `<button class="btn btn--quiet btn--sm" data-appeal="${a.id}">处理</button>`}</td></tr>`).join('')}</tbody></table></div>`}
        <div class="a-pagination"><span>共 ${tab === 'blocks' ? blockRows.length : tab === 'reports' ? reports.length : appeals.length} 条</span><div class="pages"><button class="page-btn" disabled>‹</button><button class="page-btn is-current">1</button><button class="page-btn">›</button></div></div>
      </section>`;
  }

  function renderJournals() {
    const server = !!SN.adminServerMode;
    const canWrite = hasAdminPermission('journal.write');
    const all = server ? (admin.journals || []) : (d.journals || []);
    const currentCall = server ? admin.currentCall : d.currentCall;
    const submissions = server ? (admin.journalSubmissions || []) : [];
    const published = all.filter((j) => !j.status || j.status === 'published' || j.status === 'archived');
    const latest = published.find((j) => !j.status || j.status === 'published') || published[0];
    const statusBadge = (j) => {
      const status = j.status || 'published';
      const label = j.statusLabel || (status === 'cfp' ? '征稿中' : status === 'editing' ? '编校中' : status === 'archived' ? '已归档' : '已发布');
      const cls = status === 'cfp' ? 'badge badge--gold' : status === 'published' ? 'badge badge--pine' : 'badge badge--ink';
      return `<span class="${cls}">${SN.esc(label)}</span>`;
    };
    const currentSubs = submissions.filter((s) => !currentCall || s.journalId === currentCall.id);
    const submissionsHtml = currentSubs.length ? `<div class="a-table table-wrap"><table class="table"><thead><tr><th>稿件</th><th>作者</th><th>状态</th><th>应征时间</th><th class="actions">操作</th></tr></thead><tbody>${currentSubs.map((s) => `<tr><td><span class="strong">${SN.esc(s.title)}</span><span class="sub">${SN.esc(s.articleNo || '')} · ${SN.esc(s.zone || '')} 区${s.note ? ' · ' + SN.esc(s.note) : ''}</span></td><td>${SN.esc(s.author)}</td><td>${s.articleStatus === 'published' ? '<span class="badge badge--pine">文章已过审</span>' : '<span class="badge badge--ink">文章待审核</span>'} <span class="status">${SN.esc(s.statusLabel || s.status)}</span></td><td class="mono" style="font-size:9px;color:var(--ink-4)">${SN.esc(String(s.createdAt || '').slice(0, 10))}</td><td class="actions">${['pending','submitted'].includes(s.status) ? (canWrite ? `${s.articleStatus === 'published' ? `<button class="btn btn--sm" type="button" data-submission-review="accept" data-submission-id="${SN.esc(s.id)}">收录</button>` : ''}<button class="btn btn--quiet btn--sm" type="button" data-submission-review="reject" data-submission-id="${SN.esc(s.id)}">不收录</button>` : '<span class="tiny muted">只读</span>') : '<span class="tiny muted">已处理</span>'}</td></tr>`).join('')}</tbody></table></div>` : SN.empty('当前没有应征记录', '作者在文章中勾选应征，或文章通过常规审核后，会出现在这里。');
    return `${pageHead(`${canWrite ? `<button class="btn btn--sm" data-new-issue>${SN.icon('plus')}新建期目</button>` : '<span class="small muted">当前角色为只读</span>'}`)}
      <div class="dash-grid" style="grid-template-columns:1.3fr .7fr">
        ${currentCall ? card('当前征稿', `${SN.esc(currentCall.season)} · ${SN.esc(currentCall.theme)}`, `<div class="row-between"><div><h3 style="font-size:22px;margin-bottom:6px">${SN.esc(currentCall.theme)}</h3><p class="small muted" style="max-width:52ch;line-height:1.8">${SN.esc(currentCall.intro)}</p><div class="row" style="margin-top:12px">${statusBadge({ status: 'cfp' })}<span class="tiny muted">截止 ${SN.esc(currentCall.deadline || '待定')}</span><span class="tiny muted">${currentCall.daysLeft != null ? '剩余 ' + currentCall.daysLeft + ' 天' : '征稿中'}</span></div></div><div style="text-align:right"><div class="kpi__num" style="font-size:38px">${currentCall.submitted}</div><div class="tiny muted">篇应征</div></div></div>`, '', false) : card('当前征稿', '没有征稿中的期目', `<p class="small muted" style="line-height:1.85">当前没有征稿中的季刊。可以新建一个编校中的期目，或把某个期目调整为“征稿中”。</p>`, '', false)}
        ${latest ? card('本期收录', `${SN.esc(latest.season)} · ${SN.esc(latest.theme)}`, `<div class="row" style="gap:14px"><div style="width:108px;flex:none">${SN.cover(latest)}</div><div>${statusBadge(latest)}<p class="small muted" style="margin-top:8px;line-height:1.8">${latest.articles.length} 篇文章 · ${latest.pages} 页 · 编辑 ${SN.esc(latest.editor || '编辑部')}</p><a class="text-link" href="../journal.html?id=${latest.id}" style="margin-top:8px">查看前台 ${SN.icon('arrow')}</a></div></div>`, '', false) : card('本期收录', '尚无已发布季刊', `<p class="small muted" style="line-height:1.85">还没有已发布的季刊，新期目会先出现在下方列表中。</p>`, '', false)}
      </div>
      <div style="height:12px"></div>
      ${card('全部期目', '按出刊时间倒序', all.length ? `<div class="admin-issue-grid">${all.map((j) => `<div class="admin-issue-card"><div style="width:92px;flex:none">${SN.cover(j)}</div><div><div class="row" style="gap:6px;margin-bottom:5px">${statusBadge(j)}<span class="tiny muted">${SN.date(j.date)}</span></div><h3 style="font-size:15px;margin-bottom:4px">${SN.esc(j.season)}</h3><p class="tiny muted" style="line-height:1.6">${SN.esc(j.theme)} · ${j.articles.length} 篇 · ${j.pages || 0} 页${j.status === 'cfp' ? ' · 应征 ' + j.submissionTotal : ''}</p><div class="row" style="margin-top:10px">${canWrite ? `<button class="btn btn--quiet btn--sm" type="button" data-issue-edit="${SN.esc(j.id)}">编辑</button><button class="btn btn--quiet btn--sm" type="button" data-issue-toc="${SN.esc(j.id)}">目录</button>` : ''}${j.status === 'published' || !j.status ? `<a class="btn btn--quiet btn--sm" href="../journal.html?id=${j.id}">预览</a>` : ''}</div></div></div>`).join('')}</div>` : SN.empty('还没有季刊', '点击右上角新建一个期目。'), '', true)}
      <div style="height:12px"></div>
      ${card('应征稿件', currentCall ? `${SN.esc(currentCall.season)} · ${SN.esc(currentCall.theme)}` : '全部期目应征记录', submissionsHtml, '', true)}`;
  }

  function renderScoring() {
    const cfg = scoringCfg();
    const isSuper = SN.adminUser && SN.adminUser.role === '超级管理员';
    const current = SN.adminServerMode && admin.scoring ? admin.scoring.current : null;
    const history = SN.adminServerMode && admin.scoring ? (admin.scoring.history || []) : [];
    return `${pageHead(`${isSuper ? `<button class="btn btn--ghost btn--sm" data-reset-formula>恢复默认</button><button class="btn btn--sm" data-save-formula>${SN.icon('check')}保存并发布</button>` : '<span class="small muted">评分参数仅超级管理员可修改</span>'}`)}
      <div class="score-layout">
        <div>
          ${card('评分公式', current ? `当前生效版本 ${SN.esc(current.version)} · ${SN.esc(String(current.effectiveAt || '').slice(0, 10))}` : '当前生效版本 v3 · 2026-12-08', `<div class="formula-box"><div>Score = <span class="glow">K</span> × (U − D) / (U + D + <span class="glow">C</span>)</div><div class="defs">U：有效赞数　D：有效踩数<br>前台显示 1 位小数；阈值判定使用未四舍五入的原始值。<br>保存后按新规则立即重算已发布文章。</div></div><div style="margin-top:16px"><div class="param-row"><div class="pl">K · 刻度系数<span>控制分数的上限与离散程度</span></div><input class="input" id="param-k" value="${cfg.k}"></div><div class="param-row"><div class="pl">C · 平滑常数<span>避免新稿被少量票数放大</span></div><input class="input" id="param-c" value="${cfg.c}"></div></div>`, `<span class="status status--ok">已生效</span>`)}
          ${card('判定阈值', '可直接修改阈值；保存后立即重算已发布文章', `<div class="threshold-row"><span>精品 · 显示“精品”标识</span><span class="v">S &gt; <input class="score-input" id="threshold-gold" value="${cfg.gold}"> 且票数 ≥ <input class="score-input" id="threshold-min" value="${cfg.min}"></span></div><div class="threshold-row"><span>正常 · 正常展示</span><span class="v">预警阈值 &lt; S &lt; 精品阈值</span></div><div class="threshold-row"><span>预警 · 通知作者，保持可见</span><span class="v">S &lt; <input class="score-input" id="threshold-warn" value="${cfg.warn}"> 且票数 ≥ 最小有效票数</span></div><div class="threshold-row"><span>锁定 · 普通用户不可见</span><span class="v">S &lt; <input class="score-input" id="threshold-lock" value="${cfg.lock}"> 且票数 ≥ 最小有效票数</span></div><div class="notice" style="margin-top:12px">例如把精品阈值从 8 改为 10：只有 S &gt; 10 且票数达到最小票数的文章才会显示“精品”。阈值调整属于敏感操作，发布后会写入审计日志。</div>`)}
        </div>
        <div>
          ${card('试算', '输入赞踩数即时预览（使用当前阈值）', `<div class="form-grid"><div class="field"><label>有效赞 U</label><input class="input" id="preview-u" value="168"></div><div class="field"><label>有效踩 D</label><input class="input" id="preview-d" value="6"></div></div><div style="margin-top:14px;padding:14px;border:1px solid var(--admin-rule);background:#fbfbf8;text-align:center"><div class="tiny muted">当前得分</div><div id="preview-score" style="font-family:var(--serif);font-size:38px;line-height:1.2">10.7</div><div id="preview-status" class="badge badge--gold">精品</div></div>`, '')}
          ${card('版本记录', '所有参数修改都会留档', history.length
            ? history.slice(0, 8).map((r) => `<div class="version-item"><span class="v">${SN.esc(r.version)}</span><div><p>${SN.esc(r.changeNote || '')}</p><span>${SN.esc(String(r.effectiveAt || '').slice(0, 16).replace('T', ' '))} · ${SN.esc(r.createdBy || '系统')}</span></div></div>`).join('')
            : `<div class="version-item"><span class="v">v3</span><div><p>K 调整为 12.5，C 调整为 15</p><span>2026-12-08 12:00 · 用户10086</span></div></div><div class="version-item"><span class="v">v2</span><div><p>新增预警与锁定阈值，最小票数改为 5</p><span>2026-10-21 09:15 · 帕拉拉</span></div></div><div class="version-item"><span class="v">v1</span><div><p>评分公式首次上线</p><span>2026-06-01 10:00 · 用户10086</span></div></div>`)}
        </div>
      </div>`;
  }

  function renderMessages() {
    const types = ['全部', '公告', '站内信', '审核通知'];
    const list = admin.messages.filter((m) => messageFilter === '全部' || m.type === messageFilter);
    const m = admin.messages.find((x) => x.id === selectedMessage) || list[0] || admin.messages[0];
    if (m) selectedMessage = m.id;
    return `${pageHead(`<button class="btn btn--sm" data-compose>${SN.icon('plus')}新建消息</button>`)}
      <div class="msg-layout">
        <section class="a-card">
          <div class="a-tabs">${types.map((t) => `<button class="a-tab ${messageFilter === t ? 'is-active' : ''}" data-message-filter="${t}">${t} <span class="n">${t === '全部' ? admin.messages.length : admin.messages.filter((x) => x.type === t).length}</span></button>`).join('')}</div>
          <div class="msg-list">${list.length ? list.map((it) => `<button class="msg-item${it.id === selectedMessage ? ' is-active' : ''}" data-message="${it.id}"><div class="top"><span class="type">${SN.esc(it.type)}</span><span class="time">${it.date.slice(5)}</span></div><h3>${SN.esc(it.title)}</h3><p>${SN.esc(it.body[0])}</p><div class="row" style="margin-top:5px"><span class="badge ${it.status === '已撤回' ? 'badge--ink' : it.status === '草稿' ? 'badge--ink' : 'badge--pine'}">${SN.esc(it.status)}</span><span class="tiny muted">${SN.esc(it.reach)}</span></div></button>`).join('') : SN.empty('这个分类还没有消息', '切换分类，或新建一条消息。')}</div>
        </section>
        <section class="a-card">
          ${m ? `<div class="a-card__head"><div><h2>${SN.esc(m.title)}</h2><p>${SN.esc(m.type)} · ${m.date} · ${SN.esc(m.author)}</p></div><div class="actions"><button class="btn btn--ghost btn--sm" type="button" data-msg-edit="${m.id}">编辑</button>${m.status === '已发布' || m.status === '已发送' ? `<button class="btn btn--ghost btn--sm" type="button" data-msg-withdraw="${m.id}" style="color:var(--danger)">撤回</button>` : ''}${m.status === '已撤回' || m.status === '草稿' ? `<button class="btn btn--sm" type="button" data-msg-send="${m.id}">${m.status === '草稿' ? '发布' : '重新发送'}</button>` : ''}</div></div>
          <div class="msg-meta"><span>状态：${SN.esc(m.status)}</span><span>触达：${SN.esc(m.reach)}</span><span>作者：${SN.esc(m.author)}</span></div>
          <div class="msg-detail__body">${m.body.map((p) => `<p>${SN.esc(p)}</p>`).join('')}<div class="notice" style="margin-top:16px">${m.status === '已撤回' ? '这条消息已撤回，前台消息中心不再展示。' : SN.adminServerMode ? '已通过通知系统投递到注册用户的消息中心；撤回会同步移除。' : '此消息为设计样例，不会真实发送。'}</div></div>` : SN.empty('还没有消息', '点击右上角新建消息。')}
        </section>
      </div>`;
  }

  function auditRowHtml(l) {
    const raw = [];
    if (l.beforeJson) raw.push('变更前：\n' + l.beforeJson);
    if (l.afterJson) raw.push('变更后：\n' + l.afterJson);
    const rawHtml = raw.length ? `<details style="margin-top:4px"><summary style="cursor:pointer;color:var(--ink-4);font-size:9px">原始 JSON</summary><pre style="white-space:pre-wrap;word-break:break-all;max-height:160px;overflow:auto;margin:6px 0 0;padding:8px;border:1px solid var(--admin-rule);background:#fbfbf8;font-size:9px;line-height:1.6">${SN.esc(raw.join('\n\n'))}</pre></details>` : '';
    return `<tr><td class="mono" style="font-size:9px">${l.id}</td><td class="mono" style="font-size:9px;color:var(--ink-4);white-space:nowrap">${SN.esc(l.time)}</td><td>${SN.esc(l.actor)}</td><td><span class="strong">${SN.esc(l.action)}</span></td><td class="mono" style="font-size:9px">${SN.esc(l.target)}</td><td style="color:var(--ink-3);font-size:9.5px">${SN.esc(l.detail)}${rawHtml}</td><td><span class="log-type ${l.type === 'default' ? '' : l.type}">${l.type === 'ok' ? '成功' : l.type === 'danger' ? '风险' : l.type === 'warn' ? '警告' : '记录'}</span></td></tr>`;
  }

  function auditPaginationHtml() {
    const pages = Math.max(1, auditPages || 1);
    const page = Math.min(Math.max(1, auditFilters.page || 1), pages);
    const total = auditItems ? auditTotal : ((admin.audit || []).length);
    return `<span>共 ${total} 条 · 每页 50 条${pages > 1 ? ` · 第 ${page} / ${pages} 页` : ''}</span><div class="pages"><button class="page-btn" type="button" data-audit-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹</button><button class="page-btn is-current" type="button">${page}</button><button class="page-btn" type="button" data-audit-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>›</button></div>`;
  }

  function updateAuditResults() {
    const tbody = document.getElementById('audit-tbody');
    const count = document.getElementById('audit-count');
    const pager = document.getElementById('audit-pagination');
    const items = auditItems || [];
    if (tbody) tbody.innerHTML = items.length ? items.map(auditRowHtml).join('') : '<tr><td colspan="7"><span class="tiny muted">没有匹配的审计日志。</span></td></tr>';
    if (count) count.textContent = `共 ${auditTotal} 条`;
    if (pager) pager.innerHTML = auditPaginationHtml();
  }

  function renderAudit() {
    const canExport = SN.adminServerMode && adminIsSuper();
    const items = auditItems || admin.audit || [];
    const total = auditItems ? auditTotal : items.length;
    const categories = [['all','全部操作'],['审核','审核'],['社区处置','社区处置'],['系统','系统']];
    const levels = [['all','全部级别'],['ok','成功'],['danger','风险'],['warn','警告'],['default','记录']];
    const actions = canExport
      ? `<button class="btn btn--ghost btn--sm" type="button" data-audit-export="csv">${SN.icon('download')}导出 CSV</button><button class="btn btn--ghost btn--sm" type="button" data-audit-export="json">导出 JSON</button>`
      : (SN.adminServerMode ? '<span class="small muted">仅超级管理员可导出日志</span>' : '');
    return `${pageHead(actions)}
      <section class="a-card">
        <div class="a-tabs">${categories.map(([value, label]) => `<button class="a-tab ${auditFilters.category === value ? 'is-active' : ''}" type="button" data-audit-category="${value}">${label}</button>`).join('')}</div>
        <div class="audit-filter"><label class="a-search">${SN.icon('search')}<input id="audit-q" value="${SN.esc(auditFilters.q)}" placeholder="搜索操作人、动作、目标、依据、详情或 IP…"></label><select class="a-select" id="audit-level">${levels.map(([value, label]) => `<option value="${value}" ${auditFilters.level === value ? 'selected' : ''}>${label}</option>`).join('')}</select><input class="input" id="audit-date" type="date" value="${SN.esc(auditFilters.date)}" style="height:30px;font-size:10px;max-width:140px"><span class="grow"></span><span class="tiny muted" id="audit-count">共 ${total} 条</span></div>
        <div class="a-table table-wrap"><table class="table"><thead><tr><th>日志号</th><th>时间</th><th>操作人</th><th>动作</th><th>目标</th><th>详情</th><th>类型</th></tr></thead><tbody id="audit-tbody">${items.length ? items.map(auditRowHtml).join('') : '<tr><td colspan="7"><span class="tiny muted">没有匹配的审计日志。</span></td></tr>'}</tbody></table></div>
        <div class="a-pagination" id="audit-pagination">${auditPaginationHtml()}</div>
      </section>`;
  }

  async function loadAudit(page = 1) {
    if (!SN.adminServerMode) return;
    auditFilters.page = Math.max(1, Number(page) || 1);
    const seq = ++auditRequestSeq;
    const params = new URLSearchParams();
    if (auditFilters.q) params.set('q', auditFilters.q);
    if (auditFilters.level && auditFilters.level !== 'all') params.set('level', auditFilters.level);
    if (auditFilters.category && auditFilters.category !== 'all') params.set('category', auditFilters.category);
    if (auditFilters.date) params.set('date', auditFilters.date);
    params.set('page', String(auditFilters.page));
    params.set('limit', '50');
    try {
      const res = await SN.adminApi.request('/api/admin/audit?' + params.toString());
      if (seq !== auditRequestSeq) return;
      auditItems = res.items || [];
      auditTotal = res.total || 0;
      auditPages = res.pages || 1;
      auditFilters.page = res.page || 1;
      updateAuditResults();
    } catch (error) {
      if (seq === auditRequestSeq) SN.toast(error.message || '审计日志读取失败');
    }
  }

  async function exportAudit(format) {
    if (!SN.adminServerMode) { SN.toast('审计日志导出需要连接后端'); return; }
    const params = new URLSearchParams();
    if (auditFilters.q) params.set('q', auditFilters.q);
    if (auditFilters.level && auditFilters.level !== 'all') params.set('level', auditFilters.level);
    if (auditFilters.category && auditFilters.category !== 'all') params.set('category', auditFilters.category);
    if (auditFilters.date) params.set('date', auditFilters.date);
    params.set('format', format);
    try {
      const res = await fetch('/api/admin/audit/export?' + params.toString(), { credentials: 'same-origin', headers: { 'X-Requested-With': 'SuperNature' } });
      if (!res.ok) {
        let message = '导出失败';
        try { const json = await res.json(); message = (json && json.error && json.error.message) || message; } catch (e) { /* ignore */ }
        throw new Error(message);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^";]+)"?/);
      const filename = match ? match[1] : `audit-logs.${format}`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = filename;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      SN.toast('审计日志已导出');
      await loadAudit(1);
    } catch (error) {
      SN.toast(error.message || '导出失败');
    }
  }

  function initAuditPage() {
    if (!SN.adminServerMode) return;
    const qInput = document.getElementById('audit-q');
    const levelInput = document.getElementById('audit-level');
    const dateInput = document.getElementById('audit-date');
    if (qInput) qInput.addEventListener('input', () => {
      auditFilters.q = qInput.value.trim();
      clearTimeout(auditTimer);
      auditTimer = setTimeout(() => loadAudit(1), 250);
    });
    if (levelInput) levelInput.addEventListener('change', () => { auditFilters.level = levelInput.value; loadAudit(1); });
    if (dateInput) dateInput.addEventListener('change', () => { auditFilters.date = dateInput.value; loadAudit(1); });
    SN.qsa('[data-audit-category]').forEach((b) => b.addEventListener('click', () => {
      auditFilters.category = b.dataset.auditCategory || 'all';
      SN.qsa('[data-audit-category]').forEach((x) => x.classList.toggle('is-active', x === b));
      loadAudit(1);
    }));
    const pager = document.getElementById('audit-pagination');
    if (pager) pager.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-audit-page]');
      if (btn && !btn.disabled) loadAudit(Number(btn.dataset.auditPage));
    });
    SN.qsa('[data-audit-export]').forEach((b) => b.addEventListener('click', () => exportAudit(b.dataset.auditExport)));
    loadAudit(auditFilters.page || 1);
  }

  function renderRoles() {
    const isSuper = adminIsSuper();
    const catalog = Array.isArray(admin.permissionCatalog) ? admin.permissionCatalog : [];
    const roleList = (admin.roles || []).filter((r) => r.id !== 'role_system');
    const canEdit = !!SN.adminServerMode && isSuper && catalog.length > 0;
    const q = adminSearch.trim().toLowerCase();
    const list = admin.admins.filter((a) => !q || a.name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q));
    const fallbackPerms = [
      ['审核文章', true, true, false, false, false, false],
      ['终审 / 发布', true, true, false, false, false, false],
      ['下架 / 恢复文章', true, true, false, false, false, false],
      ['处理举报', true, false, true, false, false, false],
      ['处理申诉', true, false, true, false, false, false],
      ['禁言 / 封禁', true, false, true, false, false, false],
      ['管理季刊', true, false, false, true, false, false],
      ['修改评分参数', true, false, false, false, false, false],
      ['发送公告', true, true, false, false, false, false],
      ['查看审计日志', true, false, true, false, true, false]
    ];
    const roleCards = roleList.map((r) => {
      const permLabel = (r.permissions || []).includes('*') ? '全部权限' : (SN.adminServerMode ? `${(r.permissions || []).length} 项权限` : '权限见下方矩阵');
      const customBadge = r.custom ? '<span class="badge badge--ink">自定义</span>' : '';
      const deleteButton = r.custom && canEdit ? `<button class="btn btn--quiet btn--sm" type="button" data-delete-role="${SN.esc(r.id)}" ${r.members ? 'disabled title="请先将该角色下的管理员调整到其他角色"' : ''}>删除角色</button>` : '';
      return `<div class="a-card role-card"><div class="row-between"><div class="row" style="gap:6px"><h3>${SN.esc(r.name)}</h3>${customBadge}</div><div class="row" style="gap:6px">${deleteButton}<span class="badge badge--${r.color === 'accent' ? 'gold' : r.color === 'pine' ? 'pine' : 'ink'}">${r.members} 人</span></div></div><p class="role-desc">${SN.esc(r.desc)}</p><div class="role-meta"><span>${r.members} 位成员</span><span>${permLabel}</span></div></div>`;
    }).join('');
    const matrix = (SN.adminServerMode && catalog.length)
      ? `<div class="table-wrap"><table class="table"><thead><tr><th>权限</th>${roleList.map((r) => `<th style="text-align:center">${SN.esc(r.name)}${r.id === 'role_super' ? '<div class="tiny muted">固定全部</div>' : ''}</th>`).join('')}</tr></thead><tbody>${catalog.map((p) => `<tr><td><span class="strong">${SN.esc(p.label)}</span><div class="tiny muted" style="margin-top:2px">${SN.esc(p.group)} · ${SN.esc(p.key)}</div></td>${roleList.map((r) => {
        if (r.id === 'role_super') return '<td style="text-align:center"><span class="status status--ok">全部</span></td>';
        const checked = (r.permissions || []).includes(p.key);
        return `<td style="text-align:center"><input type="checkbox" data-role-perm-role="${SN.esc(r.id)}" data-role-perm-key="${SN.esc(p.key)}" ${checked ? 'checked' : ''} ${canEdit ? '' : 'disabled'} aria-label="${SN.esc(r.name)} · ${SN.esc(p.label)}"></td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>${canEdit ? '<p class="small muted" style="margin-top:10px">修改勾选后点击右上角的“保存权限”。保存会立即影响使用该角色的管理员。规则配置、管理员管理与超级管理员权限不在此矩阵中。</p>' : ''}`
      : `<div class="table-wrap"><table class="table"><thead><tr><th>权限</th>${admin.roles.slice(0, 5).map((r) => `<th style="text-align:center">${SN.esc(r.name)}</th>`).join('')}</tr></thead><tbody>${fallbackPerms.map((p) => `<tr><td class="strong">${p[0]}</td>${p.slice(1, 6).map((v) => `<td style="text-align:center">${v ? '<span class="status status--ok">启用</span>' : '<span class="tiny dim">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    return `${pageHead(isSuper ? `<button class="btn btn--sm" type="button" data-adjust-admin>${SN.icon('edit')}人员调整</button>${canEdit ? `<button class="btn btn--ghost" type="button" data-new-role>${SN.icon('plus')}新建角色</button><button class="btn" type="button" data-save-role-permissions>保存权限</button>` : ''}` : '<span class="small muted">仅超级管理员可调整管理员</span>')}
      <section class="a-card" style="margin-bottom:12px">
        <div class="a-card__head"><div><h2>管理员列表</h2><p>包含“系统”审核模块 · 可按名称与 ID 检索 · 点击详情查看审计日志与登录记录</p></div><div class="actions"><label class="a-search">${SN.icon('search')}<input id="admin-search" value="${SN.esc(adminSearch)}" placeholder="搜索管理员名称或 ID…"></label></div></div>
        <div class="a-table table-wrap"><table class="table"><thead><tr><th>管理员</th><th>ID</th><th>等级 / 角色</th><th>状态</th><th>最近登录</th><th class="actions">操作</th></tr></thead><tbody>${list.length ? list.map((a) => `<tr data-admin-row><td><div class="row" style="gap:8px">${a.special ? '<span class="avatar c1">系</span>' : SN.avatar(a.name, 'c1', 'sm')}<span class="strong">${SN.esc(a.name)}</span>${a.special ? '<span class="badge badge--ink">系统模块</span>' : ''}</div></td><td class="mono" style="font-size:9px">${SN.esc(a.id)}</td><td>${a.special ? '自动审核 / 评分判定' : `Lv.${a.level} · ${SN.esc(a.role)}`}</td><td>${a.status === '正常' || a.status === '运行中' ? `<span class="status status--ok">${SN.esc(a.status)}</span>` : `<span class="status status--warn">${SN.esc(a.status)}</span>`}</td><td class="mono" style="font-size:9px;color:var(--ink-4)">${SN.esc(a.lastLogin || '—')}</td><td class="actions"><a class="btn btn--quiet btn--sm" href="detail.html?id=${encodeURIComponent(a.id)}">详情</a>${!a.special && isSuper ? `<button class="btn btn--quiet btn--sm" type="button" data-adjust-id="${SN.esc(a.id)}">调整</button>${a.id !== (SN.adminUser && SN.adminUser.id) ? `<button class="btn btn--quiet btn--sm" type="button" data-admin-status-toggle="${SN.esc(a.id)}" data-admin-status="${a.status === '正常' ? 'disabled' : 'active'}">${a.status === '正常' ? '停用' : '启用'}</button>` : ''}` : ''}</td></tr>`).join('') : `<tr><td colspan="6"><span class="tiny muted">没有匹配的管理员。</span></td></tr>`}</tbody></table></div>
      </section>
      <div class="role-grid">${roleCards}</div>
      <div style="height:12px"></div>
      ${card('权限矩阵', canEdit ? '勾选表示该角色拥有此权限，点击右上角保存' : '只读视图', matrix, '', true)}`;
  }
  function renderAdminDetail() {
    const id = new URLSearchParams(location.search).get('id') || 'u10086';
    const a = admin.admins.find((x) => x.id === id);
    if (!a) {
      return `${pageHead(`<a class="btn btn--ghost btn--sm" href="roles.html">返回管理员列表</a>`)}<div class="a-card"><div class="a-card__body">${SN.empty('没有找到这个管理员', '请返回管理员列表重新选择。')}</div></div>`;
    }
    const isSystem = !!a.special;
    const isSuper = SN.adminUser && SN.adminUser.role === '超级管理员';
    const logs = admin.audit.filter((l) => l.actor === a.name || (isSystem && l.actor === '系统'));
    const logins = admin.loginRecords.filter((l) => l.adminId === a.id);
    return `${pageHead(`<a class="btn btn--ghost btn--sm" href="roles.html">${SN.icon('arrow')}返回管理员列表</a>${!isSystem && isSuper ? `<button class="btn btn--sm" type="button" data-adjust-id="${SN.esc(a.id)}">${SN.icon('edit')}调整等级</button>${a.id !== (SN.adminUser && SN.adminUser.id) ? `<button class="btn btn--ghost btn--sm" type="button" data-reset-admin-password="${SN.esc(a.id)}">重置密码</button><button class="btn btn--ghost btn--sm" type="button" data-admin-status-toggle="${SN.esc(a.id)}" data-admin-status="${a.status === '正常' ? 'disabled' : 'active'}">${a.status === '正常' ? '停用账号' : '启用账号'}</button>` : ''}` : ''}`)}
      <div class="dash-grid">
        ${card(isSystem ? '系统模块' : '管理员信息', isSystem ? '不计入登录记录，展示运行时间、更新记录与现状' : '账号与权限概况', `<div class="row" style="gap:14px;align-items:flex-start">${isSystem ? '<span class="avatar c1" style="width:56px;height:56px;font-size:20px">系</span>' : SN.avatar(a.name, 'c1', 'lg')}<div><div class="p-name" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><h2 style="font-family:var(--serif);font-size:24px;margin:0">${SN.esc(a.name)}</h2>${isSystem ? '<span class="badge badge--ink">系统审核模块</span>' : `<span class="badge badge--gold">Lv.${a.level} · ${SN.esc(a.role)}</span>`}</div><p class="small muted" style="margin-top:6px">ID：${SN.esc(a.id)} · ${isSystem ? '系统模块' : '管理员账号'} · 状态：${SN.esc(a.status)}</p><p class="small" style="margin-top:10px;line-height:1.8">${isSystem ? '负责自动审核、评分判定、日志归档与消息触达，不参与人工登录。' : '该管理员可通过 /admin/ 专用入口登录；登录与操作均记录在后台。'}</p></div></div><dl class="data-list" style="margin-top:14px">${isSystem ? '' : `<div class="data-row"><dt>邮箱</dt><dd>${SN.esc(a.email || '—')}</dd></div><div class="data-row"><dt>加入时间</dt><dd>${SN.esc(a.since || '—')}</dd></div><div class="data-row"><dt>最近登录</dt><dd>${SN.esc(a.lastLogin || '—')}</dd></div>`}</dl>`, `<span class="status status--ok">${SN.esc(a.status)}</span>`)}
        ${isSystem ? card('当前运行现状', '系统模块', `<dl class="data-list"><div class="data-row"><dt>运行时间</dt><dd>${SN.esc(admin.systemInfo.uptime)}</dd></div><div class="data-row"><dt>系统版本</dt><dd>${SN.esc(admin.systemInfo.version)}</dd></div><div class="data-row"><dt>最近更新</dt><dd>${SN.esc(admin.systemInfo.lastUpdate)}</dd></div><div class="data-row"><dt>评分任务</dt><dd>${SN.esc(admin.systemInfo.nextJob)}</dd></div><div class="data-row"><dt>负责模块</dt><dd>${SN.esc(admin.systemInfo.modules)}</dd></div><div class="data-row"><dt>现状</dt><dd><span class="status status--ok">${SN.esc(admin.systemInfo.status)}</span></dd></div></dl>`, '') : card('登录记录', '所有后台登录都会留痕', `<div class="table-wrap"><table class="table"><thead><tr><th>时间</th><th>设备</th><th>IP</th><th>结果</th></tr></thead><tbody>${logins.length ? logins.map((l) => `<tr><td class="mono" style="font-size:9px;white-space:nowrap">${SN.esc(l.time)}</td><td>${SN.esc(l.device)}</td><td class="mono" style="font-size:9px">${SN.esc(l.ip)}</td><td><span class="status status--ok">${SN.esc(l.result)}</span></td></tr>`).join('') : '<tr><td colspan="4"><span class="tiny muted">暂无登录记录</span></td></tr>'}</tbody></table></div>`, '', true)}
      </div>
      <div style="height:12px"></div>
      ${isSystem ? card('更新记录', '系统与规则更新', `<div class="activity">${admin.systemUpdates.map((u) => `<div class="activity__item"><span class="activity__dot ok"></span><div><p>${SN.esc(u.text)}</p><span>${SN.esc(u.time)}</span></div></div>`).join('')}</div>`, '', true) : ''}
      <div style="height:12px"></div>
      ${card('审计日志', '该管理员产生的管理操作', `<div class="a-table table-wrap"><table class="table"><thead><tr><th>时间</th><th>操作</th><th>目标</th><th>详情</th></tr></thead><tbody>${logs.length ? logs.map((l) => `<tr><td class="mono" style="font-size:9px;white-space:nowrap">${SN.esc(l.time)}</td><td><span class="strong">${SN.esc(l.action)}</span></td><td class="mono" style="font-size:9px">${SN.esc(l.target)}</td><td style="color:var(--ink-3);font-size:9.5px">${SN.esc(l.detail)}</td></tr>`).join('') : `<tr><td colspan="4"><span class="tiny muted">暂无审计日志</span></td></tr>`}</tbody></table></div>`, '', true)}`;
  }

  function articleEditorBlockHtml(block) {
    const types = [['p', '段落'], ['h2', '小标题'], ['quote', '引用'], ['fig', '图表 / HTML']];
    const current = types.some(([value]) => value === (block && block.t)) ? block.t : 'p';
    return `<div data-block style="display:grid;grid-template-columns:96px minmax(0,1fr) auto;gap:8px;align-items:flex-start;margin-bottom:8px">
      <select class="a-select" data-block-type aria-label="正文块类型">${types.map(([value, label]) => `<option value="${value}"${value === current ? ' selected' : ''}>${label}</option>`).join('')}</select>
      <textarea class="textarea" data-block-text placeholder="填写正文内容" style="min-height:58px;font-size:11px">${SN.esc((block && block.x) || '')}</textarea>
      <button class="btn btn--quiet btn--sm" type="button" data-remove-block>删除</button>
    </div>`;
  }

  function revisionsHtml(article) {
    const revisions = article.revisions || [];
    if (!revisions.length) return '<p class="tiny muted" style="margin-top:6px">暂无修订记录。</p>';
    return `<div class="version-list" style="margin-top:8px">${revisions.slice(0, 8).map((revision) => `<div class="version-item"><span class="v">v${revision.version}</span><div><p>${SN.esc(revision.title || '未命名修订')}${revision.changeNote ? ' · ' + SN.esc(revision.changeNote) : ''}</p><span>${SN.esc(String(revision.createdAt || '').slice(0, 16).replace('T', ' '))}${revision.editor ? ' · ' + SN.esc(revision.editor) : ''}${revision.status ? ' · ' + SN.esc(revision.status) : ''}</span></div></div>`).join('')}</div>`;
  }

  async function openArticleEditor(id) {
    if (!hasAdminPermission('content.write')) { SN.toast('当前管理员没有文章编辑权限'); return; }
    let article = null;
    if (SN.adminServerMode) {
      try {
        const res = await SN.adminApi.request('/api/admin/articles/' + encodeURIComponent(id));
        article = res.article;
      } catch (error) {
        SN.toast(error.message || '文章读取失败');
        return;
      }
    } else {
      const source = SN.article(id);
      if (!source) { SN.toast('文章不存在'); return; }
      article = Object.assign({}, source, {
        tags: source.tags || [], body: source.body || [], manualQualityState: source.manualQualityState || null,
        pinned: !!source.pinned, file: source.sourceFileId ? { id: source.sourceFileId, name: '正文文件' } : null,
        createdAt: source.createdAt || source.date, updatedAt: source.updatedAt || source.date, revisions: []
      });
    }
    if (!article) { SN.toast('文章不存在'); return; }
    const missingContent = !(article.body && article.body.length) && !article.file;
    const blocks = article.body && article.body.length ? article.body : [{ t: 'p', x: '' }];
    const zoneOptions = ['A', 'B', 'C', 'D', 'E'].map((zone) => `<option value="${zone}"${zone === article.zone ? ' selected' : ''}>${zone} 区 · ${SN.zone(zone).name}</option>`).join('');
    const manual = article.manualQualityState || '';
    const qualityButtons = [
      ['featured', '加精'], ['normal', '正常'], ['warning', '预警'], ['locked', '锁定'], ['auto', '恢复自动']
    ].map(([value, label]) => {
      const active = value === 'auto' ? !manual : manual === value;
      return `<button class="btn btn--ghost btn--sm${active ? ' is-on' : ''}" type="button" data-manual-quality="${value}">${label}</button>`;
    }).join('');
    const statusButtons = [
      article.statusKey === 'published' ? '<button class="btn btn--ghost btn--sm" type="button" data-editor-status="hidden" style="color:var(--danger)">下架文章</button>' : '',
      article.statusKey === 'hidden' ? '<button class="btn btn--sm" type="button" data-editor-status="published">恢复发布</button>' : '',
      article.statusKey === 'pending' ? `<a class="btn btn--ghost btn--sm" href="review.html?id=${encodeURIComponent(article.id)}">前往审核</a>` : '',
      article.statusKey === 'published' ? `<button class="btn btn--ghost btn--sm" type="button" data-editor-pin="${article.pinned ? '0' : '1'}">${article.pinned ? '取消置顶' : '置顶文章'}</button>` : ''
    ].filter(Boolean).join(' ');
    const formId = 'article-edit-form';
    SN.openModal(`<p class="eyebrow">ARTICLE MANAGEMENT</p>
      <h2>${SN.esc(article.title)}</h2>
      <p class="m-sub">${SN.esc(article.author && article.author.name || '佚名')} · ${SN.esc(article.no || '')} · 当前 v${article.revision ? article.revision.versionNo : ((article.revisions || []).length ? article.revisions[0].version : 1)}</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:14px">${statusBadge(article.status)}${missingContent ? '<span class="badge badge--ink" style="color:var(--danger)">缺正文</span>' : ''}${article.manualQualityState ? `<span class="badge badge--gold">人工：${SN.esc({ featured: '精品', normal: '正常', warning: '预警', locked: '锁定' }[article.manualQualityState] || article.manualQualityState)}</span>` : ''}${article.pinned ? '<span class="badge badge--ink">置顶</span>' : ''}</div>
      <form id="${formId}">
        <div class="form-grid">
          <div class="field"><label>标题</label><input class="input" name="title" value="${SN.esc(article.title || '')}" maxlength="120" required></div>
          <div class="field"><label>副标题</label><input class="input" name="subtitle" value="${SN.esc(article.subtitle || '')}" maxlength="200"></div>
          <div class="field full"><label>摘要</label><textarea class="textarea" name="abstract" style="min-height:82px" maxlength="600" required>${SN.esc(article.abstract || '')}</textarea></div>
          <div class="field full"><label>关键词 <span class="tiny muted">用逗号分隔，最多 6 个</span></label><input class="input" name="tags" value="${SN.esc((article.tags || []).join('，'))}"></div>
        </div>
        <div class="field" style="margin-top:12px"><label>正文</label><div id="article-body-editor">${blocks.map(articleEditorBlockHtml).join('')}</div><button class="btn btn--ghost btn--sm" type="button" data-add-block>${SN.icon('plus')}添加正文块</button><span class="hint">每块可选择段落、小标题、引用或图表 HTML。管理员修改会生成新的修订版本。</span></div>
        <div class="field" style="margin-top:8px"><label>修订说明 <span class="tiny muted">可选</span></label><input class="input" name="changeNote" maxlength="500" placeholder="例如：修正摘要与引文"></div>
        <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn btn--ghost" type="button" data-close>关闭</button><button class="btn btn--accent" type="submit">保存内容修改</button></div>
      </form>
      <div style="border-top:1px solid var(--rule);margin-top:18px;padding-top:14px">
        <h3 style="font-family:var(--serif);font-size:18px;margin-bottom:6px">状态与处置</h3>
        <p class="tiny muted" style="line-height:1.7">分区调整、人工质量状态、下架与恢复都需要填写操作说明，并会写入审计日志。</p>
        <div class="form-grid" style="margin-top:10px">
          <div class="field"><label>调整分区</label><select class="select" id="editor-zone">${zoneOptions}</select><div class="row" style="margin-top:8px"><button class="btn btn--ghost btn--sm" type="button" data-editor-zone>调整分区</button></div></div>
          <div class="field"><label>操作说明 <span class="tiny muted">分区、质量、下架必填</span></label><textarea class="textarea" id="editor-reason" style="min-height:72px" placeholder="记录本次处置的原因，会同步给作者并写入审计日志。"></textarea></div>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px"><span class="tiny muted">质量状态</span>${qualityButtons}</div>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">${statusButtons || '<span class="tiny muted">当前状态没有可用的下架/恢复操作。</span>'}${article.statusKey === 'published' && !article.pinned ? '<span class="tiny muted">置顶仅适用于已发布文章。</span>' : ''}</div>
        ${article.reviewNote ? `<div class="notice" style="margin-top:12px"><b>最近审核意见：</b>${SN.esc(article.reviewNote)}</div>` : ''}
      </div>
      <div style="border-top:1px solid var(--rule);margin-top:16px;padding-top:14px"><h3 style="font-family:var(--serif);font-size:18px;margin-bottom:4px">修订记录</h3>${revisionsHtml(article)}</div>`, true);
    const form = document.getElementById(formId);
    const bodyEditor = document.getElementById('article-body-editor');
    if (bodyEditor) {
      bodyEditor.addEventListener('click', (event) => {
        const remove = event.target.closest('[data-remove-block]');
        if (remove) remove.closest('[data-block]').remove();
      });
      const add = document.querySelector('[data-add-block]');
      if (add) add.addEventListener('click', () => {
        bodyEditor.insertAdjacentHTML('beforeend', articleEditorBlockHtml({ t: 'p', x: '' }));
      });
    }
    if (form) form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!SN.adminServerMode) { SN.toast('文章编辑需要连接后端'); return; }
      const submit = form.querySelector('button[type="submit"]');
      const blocksNow = bodyEditor ? Array.from(bodyEditor.querySelectorAll('[data-block]')).map((row) => ({
        t: row.querySelector('[data-block-type]').value,
        x: row.querySelector('[data-block-text]').value
      })).filter((block) => block.x.trim()) : [];
      const payload = {
        title: form.querySelector('[name="title"]').value.trim(),
        subtitle: form.querySelector('[name="subtitle"]').value.trim(),
        abstract: form.querySelector('[name="abstract"]').value.trim(),
        tags: form.querySelector('[name="tags"]').value.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean),
        body: blocksNow,
        changeNote: form.querySelector('[name="changeNote"]').value.trim()
      };
      submit.disabled = true;
      try {
        await SN.adminApi.patch('/api/admin/articles/' + encodeURIComponent(article.id), payload);
        SN.toast('文章内容已保存，修订版本已记录');
        SN.closeModal();
        setTimeout(() => location.reload(), 350);
      } catch (error) {
        submit.disabled = false;
        SN.toast(error.message || '文章保存失败');
      }
    });
    const reasonField = () => (document.getElementById('editor-reason') && document.getElementById('editor-reason').value || '').trim();
    const runArticleAction = async (button, payload) => {
      if (!SN.adminServerMode) { SN.toast('该操作需要连接后端'); return; }
      button.disabled = true;
      try {
        await SN.adminApi.patch('/api/admin/articles/' + encodeURIComponent(article.id), payload);
        SN.toast('操作已保存');
        SN.closeModal();
        setTimeout(() => location.reload(), 350);
      } catch (error) {
        button.disabled = false;
        SN.toast(error.message || '操作失败');
      }
    };
    const zoneButton = document.querySelector('[data-editor-zone]');
    if (zoneButton) zoneButton.addEventListener('click', () => {
      const zone = document.getElementById('editor-zone').value;
      if (zone === article.zone) { SN.toast('请选择不同的分区'); return; }
      const reason = reasonField();
      if (!reason) { SN.toast('调整分区必须填写操作说明'); return; }
      runArticleAction(zoneButton, { zone, reason });
    });
    SN.qsa('[data-manual-quality]').forEach((button) => button.addEventListener('click', () => {
      const value = button.dataset.manualQuality;
      const reason = reasonField();
      if (!reason) { SN.toast('人工调整质量状态必须填写操作说明'); return; }
      runArticleAction(button, { manualQuality: value === 'auto' ? null : value, reason });
    }));
    SN.qsa('[data-editor-status]').forEach((button) => button.addEventListener('click', () => {
      const reason = reasonField();
      if (!reason) { SN.toast('下架或恢复发布必须填写操作说明'); return; }
      runArticleAction(button, { status: button.dataset.editorStatus, reason });
    }));
    SN.qsa('[data-editor-pin]').forEach((button) => button.addEventListener('click', () => {
      runArticleAction(button, { pinned: button.dataset.editorPin === '1', reason: reasonField() || undefined });
    }));
  }

  async function openArticlePreview(id) {
    let article = null;
    if (SN.adminServerMode) {
      try {
        const res = await SN.adminApi.request('/api/admin/articles/' + encodeURIComponent(id));
        article = res.article;
      } catch (error) {
        SN.toast(error.message || '文章读取失败');
        return;
      }
    } else {
      const a = SN.article(id);
      if (!a) { SN.toast('文章不存在'); return; }
      article = {
        id: a.id, no: a.no, title: a.title, abstract: a.abstract, zone: a.zone, status: a.status, statusKey: a.statusKey,
        author: a.author, tags: a.tags, body: a.body, date: a.date, cited: (a.cited || []).map((ref) => ({ target_article_id: ref, article_no: '' })),
        original: a.original, sourceUrl: a.sourceUrl, reviewNote: ''
      };
    }
    if (!article) {
      SN.toast('文章不存在');
      return;
    }
    const body = article.body && article.body.length
      ? SN.articleBody({ body: article.body, abstract: article.abstract })
      : '<div class="notice">该文章没有提供正文内容，只能查看摘要。</div>';
    const tags = (article.tags || []).map((t) => `<span class="badge badge--ink">${SN.esc(t)}</span>`).join(' ');
    const cited = (article.cited || []).filter((r) => r.article_no || r.target_article_id).map((r) => r.article_no ? SN.esc(r.article_no) : SN.esc(r.target_article_id)).join(' · ') || '无';
    const actions = [
      article.statusKey === 'published' ? `<a class="btn btn--ghost" href="../article.html?id=${encodeURIComponent(article.id)}" target="_blank" rel="noopener">在前台打开</a>` : '',
      article.statusKey === 'pending' ? `<a class="btn btn--accent" href="review.html?id=${encodeURIComponent(article.id)}">前往审核</a>` : ''
    ].filter(Boolean).join('');
    SN.openModal(`<p class="eyebrow">ARTICLE PREVIEW</p>
      <h2>${SN.esc(article.title)}</h2>
      <p class="m-sub">${SN.esc(article.author && article.author.name || '佚名')} · ${SN.esc(article.no || '')} · ${SN.esc(article.status || '')}${article.date ? ' · ' + SN.esc(article.date) : ''}</p>
      <div class="review-doc__body" style="max-height:54vh;overflow:auto;padding:0 0 12px">
        <h3>摘要</h3><p>${SN.esc(article.abstract || '未填写摘要。')}</p>
        <h3>正文</h3>${body}
        ${article.reviewNote ? `<div class="notice">审核意见：${SN.esc(article.reviewNote)}</div>` : ''}
      </div>
      <div class="data-list" style="margin:0 0 14px"><div class="data-row"><dt>分区 / 标签</dt><dd>${article.zone ? SN.esc(article.zone) + ' 区' : '—'} ${tags}</dd></div><div class="data-row"><dt>引用</dt><dd>${cited}</dd></div><div class="data-row"><dt>原创声明</dt><dd>${article.original ? '原创' : '转载 / 翻译'}</dd></div></div>
      <div class="row" style="justify-content:flex-end">${actions}<button class="btn btn--ghost" type="button" data-close>关闭</button></div>`, true);
  }

  let current = 'dashboard';
  let selectedQueue = (() => {
    const id = new URLSearchParams(location.search).get('id');
    if (!id || !admin.queue) return 0;
    const index = admin.queue.findIndex((q) => q.id === id);
    return index >= 0 ? index : 0;
  })();
  let selectedMessage = null;
  let messageFilter = '全部';
  let communityTab = 'reports';
  let adminSearch = '';
  const auditFilters = { q: '', level: 'all', category: 'all', date: '', page: 1 };
  let auditItems = null;
  let auditTotal = 0;
  let auditPages = 1;
  let auditTimer = null;
  let auditRequestSeq = 0;
  const renderers = {
    dashboard: renderDashboard, review: renderReview, articles: renderArticles, users: renderUsers,
    community: renderCommunity, journals: renderJournals, scoring: renderScoring,
    messages: renderMessages, audit: renderAudit, roles: renderRoles, detail: renderAdminDetail
  };

  function renderPage() {
    const content = document.getElementById('admin-content');
    if (!pageAllowed(current)) {
      content.innerHTML = `${pageHead('')}<div class="a-card"><div class="a-card__body">${SN.empty('当前管理员没有访问此模块的权限', '当前角色未被授予该模块的访问权限，请联系超级管理员调整角色权限。')}</div></div>`;
      return;
    }
    content.innerHTML = renderers[current]();
    bindPage();
  }

  function bindPage() {
    SN.qsa('[data-queue]').forEach((b) => b.addEventListener('click', () => {
      selectedQueue = Number(b.dataset.queue);
      document.getElementById('admin-content').innerHTML = renderReview();
      bindPage();
    }));
    SN.qsa('[data-review-action]').forEach((b) => b.addEventListener('click', async () => {
      const actionKey = b.dataset.reviewAction;
      const map = { pass: '已通过并发布', reject: '已拒绝并通知作者', return: '已退回修改', down: '已降区至 B 区' };
      if (!SN.adminServerMode) { SN.toast(map[actionKey] || '操作完成'); return; }
      const q = admin.queue[selectedQueue];
      if (!q) { SN.toast('当前没有待审核稿件'); return; }
      if (actionKey === 'pass' && !((q.body && q.body.length) || q.file)) {
        SN.toast('该稿件缺少正文文件和正文内容，补充后才能通过发布');
        return;
      }
      const note = (document.getElementById('review-note') && document.getElementById('review-note').value || '').trim();
      const action = actionKey === 'pass' ? 'approve' : actionKey === 'down' ? 'downgrade' : 'reject';
      if (action === 'reject' && !note) { SN.toast('打回 / 退回修改需要填写审核意见'); return; }
      b.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/articles/' + encodeURIComponent(q.id) + '/review', { action, note });
        SN.toast(map[actionKey] || '操作完成');
        setTimeout(() => location.reload(), 400);
      } catch (error) {
        b.disabled = false;
        SN.toast(error.message || '审核操作失败');
      }
    }));
    SN.qsa('[data-review-zone]').forEach((b) => b.addEventListener('click', async () => {
      if (!SN.adminServerMode) { SN.toast('分区调整需要连接后端'); return; }
      const q = admin.queue[selectedQueue];
      if (!q) { SN.toast('当前没有待审核稿件'); return; }
      const zoneEl = document.getElementById('review-zone');
      const zone = zoneEl ? zoneEl.value : q.zone;
      const note = (document.getElementById('review-note') && document.getElementById('review-note').value || '').trim();
      if (zone === q.zone) { SN.toast('请选择不同的分区'); return; }
      if (!note) { SN.toast('调整分区必须填写审核意见'); return; }
      b.disabled = true;
      try {
        await SN.adminApi.patch('/api/admin/articles/' + encodeURIComponent(q.id), { zone, reason: note });
        SN.toast(q.zone + ' 区已调整为 ' + zone + ' 区');
        location.href = 'review.html?id=' + encodeURIComponent(q.id);
      } catch (error) {
        b.disabled = false;
        SN.toast(error.message || '分区调整失败');
      }
    }));
    SN.qsa('[data-view-article]').forEach((b) => b.addEventListener('click', () => openArticlePreview(b.dataset.viewArticle)));
    SN.qsa('[data-edit-article]').forEach((b) => b.addEventListener('click', () => openArticleEditor(b.dataset.editArticle)));
    SN.qsa('[data-user]').forEach((b) => b.addEventListener('click', () => {
      const u = admin.usersAdmin.find((x) => x.id === b.dataset.user);
      if (u) openUserDetail(u);
    }));
    SN.qsa('[data-merge-users]').forEach((b) => b.addEventListener('click', openMergeUsersModal));

    // 消息公告：分类、新建、编辑、撤回、重新发送
    SN.qsa('[data-message]').forEach((b) => b.addEventListener('click', () => {
      selectedMessage = b.dataset.message;
      document.getElementById('admin-content').innerHTML = renderMessages();
      bindPage();
    }));
    SN.qsa('[data-message-filter]').forEach((b) => b.addEventListener('click', () => {
      messageFilter = b.dataset.messageFilter;
      selectedMessage = null;
      document.getElementById('admin-content').innerHTML = renderMessages();
      bindPage();
    }));
    SN.qsa('[data-compose]').forEach((b) => b.addEventListener('click', () => openMessageEditor(null)));
    SN.qsa('[data-msg-edit]').forEach((b) => b.addEventListener('click', () => {
      const m = admin.messages.find((x) => x.id === b.dataset.msgEdit);
      if (m) openMessageEditor(m);
    }));
    SN.qsa('[data-msg-withdraw]').forEach((b) => b.addEventListener('click', () => {
      const m = admin.messages.find((x) => x.id === b.dataset.msgWithdraw);
      if (m) openWithdrawModal(m);
    }));
    SN.qsa('[data-msg-send]').forEach((b) => b.addEventListener('click', async () => {
      const m = admin.messages.find((x) => x.id === b.dataset.msgSend);
      if (!m) return;
      if (SN.adminServerMode) {
        b.disabled = true;
        try {
          await SN.adminApi.post('/api/admin/announcements/' + encodeURIComponent(m.id) + '/publish', {});
          SN.toast(m.type === '公告' ? '公告已发布' : '消息已发送');
          setTimeout(() => location.reload(), 350);
        } catch (error) { b.disabled = false; SN.toast(error.message || '发送失败'); }
        return;
      }
      m.status = m.type === '公告' ? '已发布' : '已发送';
      renderMessagesPage();
      SN.toast(m.type === '公告' ? '公告已发布' : '消息已发送');
    }));

    // 举报与申诉：分类生效 + 具体处置动作
    SN.qsa('[data-community-tab]').forEach((b) => b.addEventListener('click', () => {
      communityTab = b.dataset.communityTab;
      document.getElementById('admin-content').innerHTML = renderCommunity();
      bindPage();
    }));
    const blockSearchInput = document.getElementById('block-search');
    const blockFilterInput = document.getElementById('block-filter');
    const filterBlockRows = () => {
      const q = (blockSearchInput ? blockSearchInput.value : '').trim().toLowerCase();
      const mode = blockFilterInput ? blockFilterInput.value : 'all';
      SN.qsa('[data-block-row]').forEach((row) => {
        const matchText = !q || String(row.dataset.search || '').includes(q);
        const matchMode = mode === 'all' || row.dataset.watch === '1';
        row.hidden = !(matchText && matchMode);
      });
    };
    if (blockSearchInput) blockSearchInput.addEventListener('input', filterBlockRows);
    if (blockFilterInput) blockFilterInput.addEventListener('change', filterBlockRows);
    filterBlockRows();
    const reportSearchInput = document.getElementById('report-search');
    const reportTypeInput = document.getElementById('report-type');
    const reportPriorityInput = document.getElementById('report-priority');
    const filterReportRows = () => {
      const q = (reportSearchInput ? reportSearchInput.value : '').trim().toLowerCase();
      const type = reportTypeInput ? reportTypeInput.value : 'all';
      const priority = reportPriorityInput ? reportPriorityInput.value : 'all';
      let visible = 0;
      SN.qsa('[data-community-report]').forEach((row) => {
        let match = !q || String(row.dataset.search || '').includes(q);
        if (match && type !== 'all') match = row.dataset.type === type;
        if (match && priority !== 'all') match = row.dataset.priority === priority;
        row.hidden = !match;
        if (match) visible++;
      });
      const count = document.getElementById('report-visible-count');
      if (count) count.textContent = `当前显示 ${visible} 条`;
    };
    if (reportSearchInput) reportSearchInput.addEventListener('input', filterReportRows);
    if (reportTypeInput) reportTypeInput.addEventListener('change', filterReportRows);
    if (reportPriorityInput) reportPriorityInput.addEventListener('change', filterReportRows);
    filterReportRows();
    const appealSearchInput = document.getElementById('appeal-search');
    const filterAppealRows = () => {
      const q = (appealSearchInput ? appealSearchInput.value : '').trim().toLowerCase();
      let visible = 0;
      SN.qsa('[data-community-appeal]').forEach((row) => {
        const match = !q || String(row.dataset.search || '').includes(q);
        row.hidden = !match;
        if (match) visible++;
      });
      const count = document.getElementById('appeal-visible-count');
      if (count) count.textContent = `当前显示 ${visible} 条`;
    };
    if (appealSearchInput) appealSearchInput.addEventListener('input', filterAppealRows);
    filterAppealRows();
    SN.qsa('[data-save-block-effect]').forEach((b) => b.addEventListener('click', async () => {
      if (!SN.adminServerMode) { SN.toast('拉黑规则设置需要连接后端'); return; }
      const selected = SN.qs('input[name="block-journal-effect"]:checked');
      const effect = selected ? selected.value : 'fold';
      b.disabled = true;
      try {
        await SN.adminApi.patch('/api/admin/settings/block-journal-effect', { effect });
        await refreshAdminData();
        SN.toast(effect === 'fold' ? '季刊将折叠被拉黑作者的文章' : '季刊将仅提示、不折叠被拉黑作者的文章');
        document.getElementById('admin-content').innerHTML = renderCommunity();
        bindPage();
      } catch (error) {
        b.disabled = false;
        SN.toast(error.message || '保存失败');
      }
    }));
    SN.qsa('[data-report]').forEach((b) => b.addEventListener('click', () => {
      const r = admin.reports.find((x) => x.id === b.dataset.report);
      if (r) openCommunityModal(r, 'report');
    }));
    SN.qsa('[data-appeal]').forEach((b) => b.addEventListener('click', () => {
      const a = admin.appeals.find((x) => x.id === b.dataset.appeal);
      if (a) openCommunityModal(a, 'appeal');
    }));

    // 管理员列表检索与人员调整
    const adminSearchInput = document.getElementById('admin-search');
    if (adminSearchInput) adminSearchInput.addEventListener('input', () => {
      adminSearch = adminSearchInput.value;
      const q = adminSearch.trim().toLowerCase();
      SN.qsa('[data-admin-row]').forEach((tr) => {
        tr.style.display = !q || tr.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
    });
    SN.qsa('[data-adjust-admin]').forEach((b) => b.addEventListener('click', () => openPersonnelAdjust(null)));
    SN.qsa('[data-adjust-id]').forEach((b) => b.addEventListener('click', () => openPersonnelAdjust(b.dataset.adjustId)));
    SN.qsa('[data-new-role]').forEach((b) => b.addEventListener('click', openNewRoleModal));
    SN.qsa('[data-delete-role]').forEach((b) => b.addEventListener('click', () => openDeleteRoleModal(b.dataset.deleteRole)));
    const saveRolePerms = SN.qs('[data-save-role-permissions]');
    if (saveRolePerms) saveRolePerms.addEventListener('click', async () => {
      if (!SN.adminServerMode) { SN.toast('角色权限保存需要连接后台服务'); return; }
      const updates = [];
      (admin.roles || []).forEach((role) => {
        if (role.id === 'role_super' || role.id === 'role_system') return;
        const boxes = SN.qsa('[data-role-perm-role]').filter((b) => b.dataset.rolePermRole === role.id);
        const next = boxes.filter((b) => b.checked).map((b) => b.dataset.rolePermKey);
        const before = (role.permissions || []).slice().sort();
        if (next.slice().sort().join(',') !== before.join(',')) updates.push({ role, permissions: next });
      });
      if (!updates.length) { SN.toast('没有需要保存的权限变更'); return; }
      saveRolePerms.disabled = true;
      try {
        for (const item of updates) {
          await SN.adminApi.patch('/api/admin/roles/' + encodeURIComponent(item.role.id), { permissions: item.permissions });
        }
        await refreshAdminData();
        SN.toast(`已保存 ${updates.length} 个角色的权限`);
        renderPage();
      } catch (error) {
        try { await refreshAdminData(); } catch (ignored) { /* keep original error */ }
        SN.toast(error.message || '权限保存失败');
        renderPage();
      }
    });
    SN.qsa('[data-save-formula]').forEach((b) => b.addEventListener('click', saveScoringCfg));
    SN.qsa('[data-reset-formula]').forEach((b) => b.addEventListener('click', () => {
      if (SN.adminServerMode) {
        const defaults = { 'param-k': 12.5, 'param-c': 15, 'threshold-gold': 8, 'threshold-warn': -5, 'threshold-lock': -8, 'threshold-min': 5 };
        Object.entries(defaults).forEach(([id, value]) => { const el = document.getElementById(id); if (el) el.value = value; });
        bindScoringPreview();
        SN.toast('已填入默认参数，尚未发布；点击“保存并发布”后生效');
        return;
      }
      try { localStorage.removeItem('sn_scoring_cfg'); } catch (e) { /* ignore */ }
      renderPage();
      SN.toast('已恢复默认阈值');
    }));

    SN.qsa('[data-new-issue]').forEach((b) => b.addEventListener('click', () => openJournalEditor(null)));
    SN.qsa('[data-issue-edit]').forEach((b) => b.addEventListener('click', () => {
      const item = (admin.journals || []).find((j) => j.id === b.dataset.issueEdit);
      if (item) openJournalEditor(item);
    }));
    SN.qsa('[data-issue-toc]').forEach((b) => b.addEventListener('click', () => openJournalToc(b.dataset.issueToc)));
    SN.qsa('[data-admin-status-toggle]').forEach((b) => b.addEventListener('click', () => openAdminStatusConfirm(b.dataset.adminStatusToggle, b.dataset.adminStatus)));
    SN.qsa('[data-reset-admin-password]').forEach((b) => b.addEventListener('click', () => openResetAdminPasswordModal(b.dataset.resetAdminPassword)));
    SN.qsa('[data-submission-review]').forEach((b) => b.addEventListener('click', () => {
      const sub = (admin.journalSubmissions || []).find((s) => s.id === b.dataset.submissionId);
      if (sub) openSubmissionReview(sub, b.dataset.submissionReview);
    }));
    if (SN._adminDocClick) document.removeEventListener('click', SN._adminDocClick);
    SN._adminDocClick = (e) => {
      if (e.target.closest('[data-sanction-user]')) {
        const u = admin.usersAdmin.find((x) => x.id === e.target.closest('[data-sanction-user]').dataset.sanctionUser);
        if (u) openSanctionModal(u);
      }
      if (e.target.closest('[data-revoke-sanction]')) {
        const id = e.target.closest('[data-revoke-sanction]').dataset.revokeSanction;
        revokeSanction(id, e.target.closest('[data-revoke-sanction]'));
      }
      if (e.target.closest('[data-refresh]')) location.reload();
    };
    document.addEventListener('click', SN._adminDocClick);

    bindScoringPreview();

    if (current === 'articles') initArticlesPage();
    const rsearch = document.getElementById('review-search');
    if (rsearch) rsearch.addEventListener('input', () => {
      const q = rsearch.value.trim().toLowerCase();
      SN.qsa('.queue-item').forEach((it) => { it.style.display = !q || it.textContent.toLowerCase().includes(q) ? '' : 'none'; });
    });
    if (current === 'audit') initAuditPage();
    if (current === 'users') initUsersPage();
  }

  function renderMessagesPage() {
    selectedMessage = selectedMessage || null;
    document.getElementById('admin-content').innerHTML = renderMessages();
    bindPage();
  }

  function openMessageEditor(m) {
    const editing = !!m;
    SN.openModal(`${editing ? '<p class="eyebrow">EDIT MESSAGE</p>' : ''}<h2>${editing ? '编辑已发消息' : '新建消息'}</h2><p class="m-sub">公告会展示在站内消息中心；站内信与审核通知只发给相关用户。</p>
      <form class="auth-form" data-msg-form>
        <div class="field"><label>类型</label><select class="select" name="type"><option${m && m.type === '公告' ? ' selected' : ''}>公告</option><option${m && m.type === '站内信' ? ' selected' : ''}>站内信</option><option${m && m.type === '审核通知' ? ' selected' : ''}>审核通知</option></select></div>
        <div class="field"><label>标题</label><input class="input" name="title" value="${editing ? SN.esc(m.title) : ''}" placeholder="一句话说明这条消息" required></div>
        <div class="field"><label>正文</label><textarea class="textarea" name="body" placeholder="支持 Markdown，每行一段" style="min-height:110px" required>${editing ? SN.esc(m.body.join('\n')) : ''}</textarea></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">${editing ? '保存修改' : '发布消息'}</button></div>
      </form>`);
    const form = SN.qs('[data-msg-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const type = form.querySelector('[name="type"]').value;
      const title = (form.querySelector('[name="title"]').value || '').trim();
      const body = (form.querySelector('[name="body"]').value || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
      if (!title || !body.length) { SN.toast('请填写标题与正文'); return; }
      if (SN.adminServerMode) {
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          if (editing) {
            await SN.adminApi.patch('/api/admin/announcements/' + encodeURIComponent(m.id), { type, title, body });
          } else {
            await SN.adminApi.post('/api/admin/announcements', { type, title, body, status: 'published' });
          }
          SN.closeModal();
          SN.toast(editing ? '消息已更新' : '消息已发布并发送');
          setTimeout(() => location.reload(), 350);
        } catch (error) {
          if (btn) btn.disabled = false;
          SN.toast(error.message || '消息发布失败');
        }
        return;
      }
      if (editing) {
        m.type = type; m.title = title; m.body = body;
      } else {
        const item = { id: 'msg' + Date.now(), type, title, date: '2026-12-20', status: type === '公告' ? '已发布' : '已发送', reach: '待统计', author: SN.adminUser.name, body };
        admin.messages.unshift(item);
        selectedMessage = item.id;
        messageFilter = '全部';
      }
      SN.closeModal();
      renderMessagesPage();
      SN.toast(editing ? '消息已更新' : '消息已发布');
    });
  }

  function openWithdrawModal(m) {
    SN.openModal(`<p class="eyebrow">WITHDRAW</p><h2 style="margin-top:8px">撤回「${SN.esc(m.title)}」？</h2><p class="m-sub">撤回后消息会从站内消息中心下架，状态将变为“已撤回”。之后可以重新发送。</p><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="button" data-confirm-withdraw>确认撤回</button></div>`);
    const btn = SN.qs('[data-confirm-withdraw]');
    if (btn) btn.addEventListener('click', async () => {
      if (SN.adminServerMode) {
        btn.disabled = true;
        try {
          await SN.adminApi.post('/api/admin/announcements/' + encodeURIComponent(m.id) + '/withdraw', { reason: '管理员撤回' });
          SN.closeModal();
          SN.toast('消息已撤回，并从前台消息中心移除');
          setTimeout(() => location.reload(), 350);
        } catch (error) { btn.disabled = false; SN.toast(error.message || '撤回失败'); }
        return;
      }
      m.status = '已撤回';
      SN.closeModal();
      renderMessagesPage();
      SN.toast('消息已撤回');
    });
  }

  function communitySanctionLabel(type) {
    return ({ warn: '警告', mute: '限流 / 禁言', ban: '封禁', freeze_identity: '冻结身份' })[type] || type || '社区处罚';
  }

  function communityContextHtml(context, item, kind) {
    if (!context) return '';
    if (context.error) return `<div class="notice" style="border-color:var(--danger)">无法读取目标内容：${SN.esc(context.error)}</div>`;
    const isReport = kind === 'report';
    const target = context.target || {};
    const metaRows = [];
    if (context.sanction) {
      const sanction = context.sanction;
      metaRows.push(['原处罚', communitySanctionLabel(sanction.type)]);
      if (sanction.reason) metaRows.push(['处罚原因', sanction.reason]);
      const start = sanction.startAt ? String(sanction.startAt).slice(0, 16).replace('T', ' ') : '';
      const end = sanction.permanent ? '永久' : (sanction.endAt ? String(sanction.endAt).slice(0, 16).replace('T', ' ') : '未设置');
      metaRows.push(['处罚期限', (start ? start + ' 至 ' : '') + end]);
    }
    const evidence = item.evidenceUrl || context.record?.evidenceUrl || '';
    const targetRows = (target.rows || []).map((row) => `<div class="data-row"><dt>${SN.esc(row.label)}</dt><dd>${SN.esc(row.value)}</dd></div>`).join('');
    const content = target.content
      ? `<div style="margin-top:10px;padding:12px 14px;border:1px solid var(--rule);background:#fbfbf8;max-height:210px;overflow:auto;white-space:pre-wrap;font-size:11px;line-height:1.8;color:var(--ink-2)">${SN.esc(target.content)}</div>`
      : '';
    return `<div class="community-context" style="margin-top:14px">
      <p class="eyebrow">${isReport ? 'REPORTED CONTENT' : 'APPEAL CONTEXT'} / ${isReport ? '被举报内容' : '申诉相关记录'}</p>
      <div class="notice" style="margin-top:8px;line-height:1.75">${SN.esc(isReport ? '请先核对以下内容，再选择处置动作。' : '请先核对原处罚与目标内容，再决定是否撤销。')}</div>
      ${target.found === false ? '<div class="notice" style="margin-top:8px;border-color:var(--danger)">目标内容已不存在，以下处置只能依据工单快照执行。</div>' : ''}
      <dl class="data-list" style="margin-top:8px">
        ${metaRows.map(([label, value]) => `<div class="data-row"><dt>${SN.esc(label)}</dt><dd>${SN.esc(value)}</dd></div>`).join('')}
        ${evidence ? `<div class="data-row"><dt>证据链接</dt><dd><a class="text-link" href="${SN.esc(evidence)}" target="_blank" rel="noopener noreferrer">打开证据</a></dd></div>` : ''}
      </dl>
      <div style="margin-top:12px"><strong style="font-size:11px">${isReport ? '目标内容' : '申诉涉及内容'}：${SN.esc(target.title || target.label || item.target || '—')}</strong></div>
      ${targetRows ? `<dl class="data-list" style="margin-top:6px">${targetRows}</dl>` : ''}
      ${content || (target.found ? '<p class="tiny muted" style="margin-top:8px">该目标没有可显示的正文内容。</p>' : '')}
    </div>`;
  }

  async function openCommunityModal(item, kind) {
    const isReport = kind === 'report';
    const isSuper = SN.adminUser && SN.adminUser.role === '超级管理员';
    const actions = isReport
      ? [['dismiss', '忽略并关闭工单'], ['delete', '删除内容'], ['hide', '隐藏内容'], ['warn', '警告作者'], ['mute_1d', '禁言 1 天'], ['mute_7d', '禁言 7 天'], ...(isSuper ? [['mute_permanent', '永久禁言']] : []), ['assign', '转交内容编辑']]
      : [['uphold', '维持原判'], ['accept', '撤销处罚并恢复内容'], ['assign', '转交内容编辑']];
    if (SN.adminServerMode && !isSuper && !(SN.adminBoot?.admin?.permissions || []).includes('community.write') && !(SN.adminBoot?.admin?.permissions || []).includes('*')) {
      SN.toast('当前管理员没有社区处置权限');
      return;
    }
    let context = null;
    if (SN.adminServerMode) {
      try {
        context = await SN.adminApi.request('/api/admin/community/' + encodeURIComponent(kind) + '/' + encodeURIComponent(item.id) + '/context');
      } catch (error) {
        context = { error: error.message || '读取失败' };
      }
    }
    SN.openModal(`<p class="eyebrow">${isReport ? 'REPORT' : 'APPEAL'} ${SN.esc(item.id)}</p><h2 style="margin-top:8px">处理 ${SN.esc(item.target || item.user || '')}</h2><p class="m-sub">${isReport ? `${SN.esc(item.type)} · 举报人 ${SN.esc(item.reporter)}` : `${SN.esc(item.user)} 的申诉`} · ${SN.esc(item.time)}</p><div class="notice">${SN.esc(item.reason)}</div>
      ${communityContextHtml(context, item, kind)}
      <div class="form-grid" style="margin-top:16px"><div class="field"><label>处置动作</label><select class="select" id="community-action">${actions.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select><span class="hint">选择实际执行的动作，而不只是填写意见。</span></div><div class="field"><label>处理意见</label><textarea class="textarea" id="community-note" placeholder="记录处理理由，会同步给相关用户。" style="min-height:76px"></textarea></div></div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="button" data-apply-community>确认执行</button></div>`, true);
    const btn = SN.qs('[data-apply-community]');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const action = document.getElementById('community-action').value;
      const label = (actions.find(([value]) => value === action) || [action, action])[1];
      const note = (document.getElementById('community-note').value || '').trim();
      if (SN.adminServerMode) {
        btn.disabled = true;
        try {
          await SN.adminApi.post((isReport ? '/api/admin/reports/' : '/api/admin/appeals/') + encodeURIComponent(item.id) + '/resolve', { action, note });
          SN.closeModal();
          SN.toast(`${item.id} 已处理：${label}`);
          setTimeout(() => location.reload(), 350);
        } catch (error) {
          btn.disabled = false;
          SN.toast(error.message || '处理失败');
        }
        return;
      }
      item.action = label;
      item.handledBy = SN.adminUser.name;
      item.handledAt = '2026-12-20';
      if (isReport) {
        item.status = '已处理';
        if (action.includes('禁言')) {
          const target = admin.usersAdmin.find((u) => u.name === item.target);
          if (target) target.status = action;
        }
      } else {
        item.status = action === 'uphold' ? '已驳回' : '已通过';
      }
      SN.closeModal();
      document.getElementById('admin-content').innerHTML = renderCommunity();
      bindPage();
      SN.toast(`${item.id} 已处理：${label}${note ? '（已记录意见）' : ''}`);
    });
  }

  function openMergeUsersModal() {
    if (!SN.adminServerMode) { SN.toast('账号合并需要连接后端'); return; }
    const users = admin.usersAdmin || [];
    const sources = users.filter((u) => u.status === '正常' && !u.isAdmin);
    const targets = users.filter((u) => u.status === '正常');
    if (sources.length < 1 || targets.length < 2) {
      SN.toast('当前没有足够的正常账号可用于合并');
      return;
    }
    const option = (u) => `<option value="${SN.esc(u.id)}">${SN.esc(u.name)}（@${SN.esc(u.handle)} · ${SN.esc(u.role)}${u.email ? ' · ' + SN.esc(u.email) : ''}）</option>`;
    SN.openModal(`<p class="eyebrow">ACCOUNT MERGE</p><h2>合并重复账号</h2><p class="m-sub">源账号的身份、文章、评论、频道帖子、收藏、关注、拉黑、浏览历史、通知、私信与反应记录会并入目标账号；源账号随后停用并显示为“已合并”，此操作不可撤销。</p>
      <div class="notice" style="margin-bottom:14px">源账号不能关联管理员身份，也不能有生效中的处罚；目标账号必须处于正常状态。目标账号保留自己的密码、角色与联系方式。</div>
      <form class="auth-form" data-merge-users-form>
        <div class="form-grid">
          <div class="field"><label>源账号（被合并）</label><select class="select" name="sourceId" required><option value="">请选择源账号</option>${sources.map(option).join('')}</select></div>
          <div class="field"><label>目标账号（接收数据）</label><select class="select" name="targetId" required><option value="">请选择目标账号</option>${targets.map(option).join('')}</select></div>
        </div>
        <div class="field"><label>合并原因 <span class="tiny muted">必填，会写入审计日志</span></label><input class="input" name="reason" maxlength="300" placeholder="例如：同一用户重复注册" required></div>
        <div class="field"><label>输入“合并账号”确认</label><input class="input" name="confirmation" maxlength="20" autocomplete="off" placeholder="合并账号" required></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">确认合并</button></div>
      </form>`);
    const form = SN.qs('[data-merge-users-form]');
    if (!form) return;
    const sourceSelect = form.querySelector('[name="sourceId"]');
    const targetSelect = form.querySelector('[name="targetId"]');
    if (sourceSelect && targetSelect) {
      sourceSelect.addEventListener('change', () => {
        Array.from(targetSelect.options).forEach((opt) => {
          opt.disabled = !!opt.value && opt.value === sourceSelect.value;
        });
        if (targetSelect.value === sourceSelect.value) targetSelect.value = '';
      });
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const sourceId = sourceSelect ? sourceSelect.value : '';
      const targetId = targetSelect ? targetSelect.value : '';
      const reason = (form.querySelector('[name="reason"]').value || '').trim();
      const confirmation = (form.querySelector('[name="confirmation"]').value || '').trim();
      if (!sourceId || !targetId) { SN.toast('请选择源账号和目标账号'); return; }
      if (sourceId === targetId) { SN.toast('源账号和目标账号不能相同'); return; }
      if (reason.length < 2) { SN.toast('请填写合并原因'); return; }
      if (confirmation !== '合并账号') { SN.toast('请输入完整的“合并账号”确认'); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const res = await SN.adminApi.post('/api/admin/users/' + encodeURIComponent(sourceId) + '/merge', { targetId, reason, confirmation });
        SN.closeModal();
        const s = res.summary || {};
        SN.toast(`合并完成：身份 ${s.identities || 0} 个、收藏 ${s.favorites || 0} 条、关注关系 ${s.followsMerged || 0} 条`);
        setTimeout(() => location.reload(), 500);
      } catch (error) {
        btn.disabled = false;
        SN.toast(error.message || '合并失败');
      }
    });
  }

  function openUserDetail(user) {
    const canManage = canManageUsers();
    const isSelf = !!(SN.adminUser && SN.adminUser.userId === user.id);
    const verified = (value, at) => value ? `${SN.esc(value)} ${at ? '<span class="status status--ok">已验证</span>' : '<span class="status">待验证</span>'}` : '<span class="tiny muted">未绑定</span>';
    const abnormalNotice = user.abnormal && user.abnormalInfo
      ? `<div class="notice" style="margin-top:14px"><b>异常账号标记</b><br>原因：${SN.esc(user.abnormalInfo.reason || '未填写')}<br>标记人：${SN.esc(user.abnormalInfo.by || '管理员')} · ${SN.esc(String(user.abnormalInfo.at || '').slice(0, 16).replace('T', ' '))}</div>`
      : '';
    SN.openModal(`<p class="eyebrow">USER ACCOUNT</p><h2 style="margin-top:8px">${SN.esc(user.name)}</h2><p class="m-sub">@${SN.esc(user.handle)} · ${SN.esc(user.role)}</p>
      <dl class="data-list">
        <div class="data-row"><dt>账号 ID</dt><dd class="mono" style="font-size:10px">${SN.esc(user.id)}</dd></div>
        <div class="data-row"><dt>安全邮箱</dt><dd>${verified(user.email, user.emailVerifiedAt)}</dd></div>
        <div class="data-row"><dt>安全手机</dt><dd>${verified(user.phone, user.phoneVerifiedAt)}</dd></div>
        <div class="data-row"><dt>身份数</dt><dd>${user.identities}</dd></div>
        <div class="data-row"><dt>作品数</dt><dd>${user.works}</dd></div>
        <div class="data-row"><dt>状态</dt><dd>${SN.esc(user.status)}${user.abnormal ? ' <span class="badge badge--gold">异常账号</span>' : ''}</dd></div>
        <div class="data-row"><dt>加入时间</dt><dd>${SN.esc(user.joined)}</dd></div>
        <div class="data-row"><dt>最近活跃</dt><dd>${SN.esc(user.last)}</dd></div>
        <div class="data-row"><dt>最近登录 IP</dt><dd class="mono" style="font-size:10px">${SN.esc(user.lastLoginIp || '—')}</dd></div>
      </dl>
      ${abnormalNotice}
      <div class="row" style="justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-top:18px">
        ${canManage ? `<button class="btn btn--ghost" type="button" data-edit-contact="${SN.esc(user.id)}">修改绑定</button>` : ''}
        ${canManage && !isSelf ? `<button class="btn btn--ghost" type="button" data-force-logout="${SN.esc(user.id)}">强制下线</button>` : ''}
        ${canManage && !isSelf ? `<button class="btn btn--ghost" type="button" data-toggle-abnormal="${SN.esc(user.id)}">${user.abnormal ? '取消异常标记' : '标记异常账号'}</button>` : ''}
        ${canManage ? `<button class="btn" type="button" data-sanction-user="${SN.esc(user.id)}">处置该用户</button>` : ''}
        <button class="btn btn--ghost" type="button" data-close>关闭</button>
      </div>`);
    const contactBtn = SN.qs('[data-edit-contact]');
    if (contactBtn) contactBtn.addEventListener('click', () => openUserContactModal(user));
    const logoutBtn = SN.qs('[data-force-logout]');
    if (logoutBtn) logoutBtn.addEventListener('click', () => openForceLogoutModal(user));
    const abnormalBtn = SN.qs('[data-toggle-abnormal]');
    if (abnormalBtn) abnormalBtn.addEventListener('click', () => openUserAbnormalModal(user));
  }

  function openForceLogoutModal(user) {
    if (!SN.adminServerMode) { SN.toast('强制下线需要连接后端'); return; }
    SN.openModal(`<p class="eyebrow">SESSION CONTROL</p><h2>强制下线 ${SN.esc(user.name)}？</h2><p class="m-sub">这会立即终止该账号在所有设备上的登录会话${user.isAdmin ? '，包括其管理员后台会话' : ''}。该用户需要重新登录。</p><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="button" data-confirm-force-logout>确认强制下线</button></div>`);
    const btn = SN.qs('[data-confirm-force-logout]');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const res = await SN.adminApi.post('/api/admin/users/' + encodeURIComponent(user.id) + '/force-logout', {});
        SN.closeModal();
        SN.toast(`已强制下线：用户会话 ${res.userSessions || 0} 个，管理会话 ${res.adminSessions || 0} 个`);
      } catch (error) {
        btn.disabled = false;
        SN.toast(error.message || '强制下线失败');
      }
    });
  }

  function openUserContactModal(user) {
    if (!SN.adminServerMode) { SN.toast('修改绑定信息需要连接后端'); return; }
    SN.openModal(`<p class="eyebrow">ACCOUNT CONTACT</p><h2>修改 ${SN.esc(user.name)} 的绑定信息</h2><p class="m-sub">安全邮箱或手机号至少保留一项；修改后的字段会重置验证状态，需要重新验证。</p>
      <form class="auth-form" data-user-contact-form>
        <div class="form-grid">
          <div class="field"><label>安全邮箱</label><input class="input" name="email" type="email" value="${SN.esc(user.email || '')}" placeholder="可选"></div>
          <div class="field"><label>安全手机</label><input class="input" name="phone" value="${SN.esc(user.phone || '')}" placeholder="可选"></div>
        </div>
        <div class="field"><label>修改原因 <span class="tiny muted">必填，会写入审计日志</span></label><input class="input" name="reason" maxlength="300" placeholder="例如：用户申请更换安全邮箱" required></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">保存绑定信息</button></div>
      </form>`);
    const form = SN.qs('[data-user-contact-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = (form.querySelector('[name="email"]').value || '').trim();
      const phone = (form.querySelector('[name="phone"]').value || '').trim();
      const reason = (form.querySelector('[name="reason"]').value || '').trim();
      if (!email && !phone) { SN.toast('至少保留一个安全邮箱或手机号'); return; }
      if (reason.length < 2) { SN.toast('请填写修改原因'); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await SN.adminApi.patch('/api/admin/users/' + encodeURIComponent(user.id) + '/contact', { email, phone, reason });
        SN.closeModal();
        SN.toast('用户绑定信息已更新');
        setTimeout(() => location.reload(), 350);
      } catch (error) {
        btn.disabled = false;
        SN.toast(error.message || '保存失败');
      }
    });
  }

  function openUserAbnormalModal(user) {
    if (!SN.adminServerMode) { SN.toast('异常标记需要连接后端'); return; }
    const next = !user.abnormal;
    SN.openModal(`<p class="eyebrow">ACCOUNT WATCH</p><h2>${next ? '标记异常账号' : '取消异常标记'}：${SN.esc(user.name)}</h2><p class="m-sub">${next ? '异常标记用于提醒管理员关注该账号，不会自动封禁或影响登录。' : '该账号当前的异常标记将被取消，历史审计记录会保留。'}</p>
      <form class="auth-form" data-user-abnormal-form>
        <div class="field"><label>${next ? '异常原因 <span class="tiny muted">必填</span>' : '取消原因 <span class="tiny muted">可选</span>'}</label><textarea class="textarea" name="reason" style="min-height:74px" placeholder="${next ? '例如：异常登录与批量操作' : '可填写取消原因'}" ${next ? 'required' : ''}></textarea></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn ${next ? 'btn--accent' : ''}" type="submit">${next ? '确认标记' : '取消异常标记'}</button></div>
      </form>`);
    const form = SN.qs('[data-user-abnormal-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const reason = (form.querySelector('[name="reason"]').value || '').trim();
      if (next && reason.length < 2) { SN.toast('请填写异常原因'); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/users/' + encodeURIComponent(user.id) + '/abnormal', { abnormal: next, reason });
        SN.closeModal();
        SN.toast(next ? '已标记异常账号' : '已取消异常标记');
        setTimeout(() => location.reload(), 350);
      } catch (error) {
        btn.disabled = false;
        SN.toast(error.message || '操作失败');
      }
    });
  }

  function openSanctionModal(user) {
    if (!SN.adminServerMode) { SN.toast('用户处置需要连接后端'); return; }
    const isSuper = SN.adminUser && SN.adminUser.role === '超级管理员';
    const options = [
      ['warn', '警告'],
      ['mute_1d', '限流 1 天'],
      ['mute_7d', '限流 7 天'],
      ...(isSuper ? [['mute_permanent', '永久限流'], ['ban', '封禁（永久）']] : [])
    ];
    const active = (admin.sanctions || []).filter((s) => s.userId === user.id && s.status === 'active');
    const typeLabel = { warn: '警告', mute: '限流', ban: '封禁', freeze_identity: '身份冻结' };
    SN.openModal(`<p class="eyebrow">USER MODERATION</p><h2 style="margin-top:8px">处置 ${SN.esc(user.name)}</h2>
      <p class="m-sub">@${SN.esc(user.handle)} · ${SN.esc(user.role)} · 当前状态：${SN.esc(user.status)}</p>
      <form class="auth-form" data-sanction-form>
        <div class="field"><label>处置动作</label><select class="select" id="sanction-type">${options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><span class="hint">永久限流与封禁仅超级管理员可执行；封禁会立即退出该用户所有设备。</span></div>
        <div class="field"><label>处置原因</label><textarea class="textarea" id="sanction-reason" style="min-height:74px" placeholder="会通知该用户并写入审计日志。" required></textarea></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">执行处置</button></div>
      </form>
      ${active.length ? `<div class="notice" style="margin-top:14px"><b>当前生效中的处罚</b>${active.map((s) => `<div class="row-between" style="padding:7px 0;border-bottom:1px solid var(--rule)"><span>${SN.esc(typeLabel[s.type] || s.type)} · ${SN.esc(s.reason || '')}${s.endAt ? ' · 至 ' + SN.esc(String(s.endAt).slice(0, 16).replace('T', ' ')) : s.permanent ? ' · 永久' : ''}</span><button class="btn btn--quiet btn--sm" type="button" data-revoke-sanction="${SN.esc(s.id)}">撤销</button></div>`).join('')}</div>` : ''}`);
    const form = SN.qs('[data-sanction-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const action = document.getElementById('sanction-type').value;
      const reason = (document.getElementById('sanction-reason').value || '').trim();
      if (!reason) { SN.toast('请填写处置原因'); return; }
      const payload = action === 'warn' ? { type: 'warn', reason }
        : action === 'ban' ? { type: 'ban', permanent: true, reason }
        : action === 'mute_permanent' ? { type: 'mute', permanent: true, reason }
        : { type: 'mute', days: action === 'mute_1d' ? 1 : 7, reason };
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/users/' + encodeURIComponent(user.id) + '/sanctions', payload);
        SN.closeModal();
        SN.toast('用户处置已生效');
        setTimeout(() => location.reload(), 350);
      } catch (error) { btn.disabled = false; SN.toast(error.message || '处置失败'); }
    });
  }

  function revokeSanction(id, trigger) {
    if (!SN.adminServerMode) { SN.toast('撤销处罚需要连接后端'); return; }
    const sanction = (admin.sanctions || []).find((s) => s.id === id);
    SN.openModal(`<h2>撤销这项处罚？</h2><p class="m-sub">撤销后用户状态会立即重新计算；封禁撤销后该用户需要重新登录。</p>
      <div class="field"><label>撤销原因</label><textarea class="textarea" id="revoke-reason" style="min-height:70px" placeholder="会写入审计日志。"></textarea></div>
      <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="button" data-confirm-revoke>确认撤销</button></div>`);
    const btn = SN.qs('[data-confirm-revoke]');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/sanctions/' + encodeURIComponent(id) + '/revoke', { note: (document.getElementById('revoke-reason').value || '').trim() });
        SN.closeModal();
        SN.toast('处罚已撤销');
        setTimeout(() => location.reload(), 350);
      } catch (error) { btn.disabled = false; SN.toast(error.message || '撤销失败'); }
    });
  }

  function openAdminPasswordModal() {
    if (!SN.adminServerMode) { SN.toast('修改后台密码需要连接服务器'); return; }
    SN.openModal(`<p class="eyebrow">SECURITY</p><h2 style="margin-top:8px">修改后台密码</h2><p class="m-sub">修改后，其他设备上的后台登录会话会立即失效，当前设备保持登录。</p>
      <form class="auth-form" data-admin-password-form>
        <div class="field"><label>当前密码</label><input class="input" type="password" name="currentPassword" autocomplete="current-password" required></div>
        <div class="field"><label>新密码（至少 8 位）</label><input class="input" type="password" name="newPassword" minlength="8" autocomplete="new-password" required></div>
        <div class="field"><label>确认新密码</label><input class="input" type="password" name="confirmPassword" minlength="8" autocomplete="new-password" required></div>
        <p class="tiny" style="color:var(--danger);min-height:16px" data-admin-password-error></p>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">修改密码</button></div>
      </form>`);
    const form = SN.qs('[data-admin-password-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const currentPassword = form.querySelector('[name="currentPassword"]').value;
      const newPassword = form.querySelector('[name="newPassword"]').value;
      const confirmPassword = form.querySelector('[name="confirmPassword"]').value;
      const err = form.querySelector('[data-admin-password-error]');
      if (newPassword.length < 8) { err.textContent = '新密码至少需要 8 位'; return; }
      if (newPassword !== confirmPassword) { err.textContent = '两次输入的新密码不一致'; return; }
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/auth/password', { currentPassword, newPassword, confirmPassword });
        SN.closeModal();
        SN.toast('后台密码已修改，当前设备保持登录');
      } catch (error) {
        submit.disabled = false;
        err.textContent = error.message || '修改密码失败';
      }
    });
  }

  function openResetAdminPasswordModal(id) {
    if (!SN.adminServerMode) { SN.toast('重置管理员密码需要连接服务器'); return; }
    const target = (admin.admins || []).find((a) => a.id === id);
    if (!target) { SN.toast('管理员不存在'); return; }
    SN.openModal(`<h2>重置管理员密码</h2><p class="m-sub">为「${SN.esc(target.name)}」设置新的后台登录密码。保存后该管理员已有的后台会话会全部失效。</p>
      <form class="auth-form" data-reset-admin-password-form>
        <div class="field"><label>新密码（至少 8 位）</label><input class="input" type="password" name="newPassword" minlength="8" autocomplete="new-password" required></div>
        <div class="field"><label>确认新密码</label><input class="input" type="password" name="confirmPassword" minlength="8" autocomplete="new-password" required></div>
        <p class="tiny" style="color:var(--danger);min-height:16px" data-reset-password-error></p>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">重置密码</button></div>
      </form>`);
    const form = SN.qs('[data-reset-admin-password-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const newPassword = form.querySelector('[name="newPassword"]').value;
      const confirmPassword = form.querySelector('[name="confirmPassword"]').value;
      const err = form.querySelector('[data-reset-password-error]');
      if (newPassword.length < 8) { err.textContent = '新密码至少需要 8 位'; return; }
      if (newPassword !== confirmPassword) { err.textContent = '两次输入的新密码不一致'; return; }
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/admins/' + encodeURIComponent(target.id) + '/password', { newPassword, confirmPassword });
        SN.closeModal();
        SN.toast('管理员密码已重置');
      } catch (error) {
        submit.disabled = false;
        err.textContent = error.message || '重置密码失败';
      }
    });
  }

  function openNewRoleModal() {
    if (!SN.adminServerMode) { SN.toast('新建自定义角色需要连接后台服务'); return; }
    const catalog = admin.permissionCatalog || [];
    SN.openModal(`<p class="eyebrow">NEW ROLE</p><h2 style="margin-top:8px">新建自定义角色</h2><p class="m-sub">勾选该角色可以访问的后台模块与操作权限。保存后可在管理员调整中分配。</p>
      <form class="auth-form" data-role-create>
        <div class="field"><label>角色名称</label><input class="input" name="name" maxlength="30" placeholder="例如：专题编辑" required></div>
        <div class="field"><label>角色说明</label><textarea class="textarea" name="description" maxlength="300" placeholder="说明这个角色负责什么" style="min-height:60px"></textarea></div>
        <div class="field"><label>权限</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:3px 14px;max-height:250px;overflow:auto;padding:8px 0">${catalog.map((p) => `<label style="display:flex;align-items:center;gap:7px;font-size:11px;padding:4px 0"><input type="checkbox" name="role-perms" value="${SN.esc(p.key)}" style="accent-color:var(--accent)"><span>${SN.esc(p.label)} <span class="tiny muted">· ${SN.esc(p.group)}</span></span></label>`).join('')}</div></div>
        <p class="tiny" style="color:var(--danger);min-height:16px" data-role-create-error></p>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">创建角色</button></div>
      </form>`);
    const form = SN.qs('[data-role-create]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = (form.querySelector('[name="name"]').value || '').trim();
      const description = (form.querySelector('[name="description"]').value || '').trim();
      const permissions = Array.from(form.querySelectorAll('input[name="role-perms"]:checked')).map((x) => x.value);
      const err = form.querySelector('[data-role-create-error]');
      if (!name) { err.textContent = '请填写角色名称'; return; }
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/roles', { name, description, permissions });
        SN.closeModal();
        await refreshAdminData();
        SN.toast('自定义角色已创建');
        renderPage();
      } catch (error) {
        submit.disabled = false;
        err.textContent = error.message || '创建角色失败';
      }
    });
  }

  function openDeleteRoleModal(id) {
    if (!SN.adminServerMode) { SN.toast('删除自定义角色需要连接后台服务'); return; }
    const role = (admin.roles || []).find((r) => r.id === id);
    if (!role) { SN.toast('角色不存在'); return; }
    if (!role.custom) { SN.toast('预置角色不能删除'); return; }
    if (role.members) { SN.toast('请先将该角色下的管理员调整到其他角色'); return; }
    SN.openModal(`<h2>删除自定义角色？</h2><p class="m-sub">「${SN.esc(role.name)}」删除后不可恢复；当前没有管理员使用这个角色。</p>
      <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="button" data-confirm-role-delete>确认删除</button></div>`);
    const btn = SN.qs('[data-confirm-role-delete]');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await SN.adminApi.del('/api/admin/roles/' + encodeURIComponent(role.id));
        SN.closeModal();
        await refreshAdminData();
        SN.toast('自定义角色已删除');
        renderPage();
      } catch (error) {
        btn.disabled = false;
        SN.toast(error.message || '删除角色失败');
      }
    });
  }

  function openAdminStatusConfirm(id, status) {
    if (!SN.adminServerMode) { SN.toast('管理员状态调整需要连接后端'); return; }
    const target = (admin.admins || []).find((a) => a.id === id);
    if (!target) { SN.toast('管理员不存在'); return; }
    const disabling = status === 'disabled';
    SN.openModal(`<h2>${disabling ? '停用管理员账号？' : '启用管理员账号？'}</h2><p class="m-sub">${disabling ? `停用后「${SN.esc(target.name)}」将立即退出后台，且不能再登录。已有操作记录会保留。` : `启用后「${SN.esc(target.name)}」可以重新通过后台入口登录。`}</p>
      <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn ${disabling ? 'btn--accent' : ''}" type="button" data-confirm-admin-status>${disabling ? '确认停用' : '确认启用'}</button></div>`);
    const btn = SN.qs('[data-confirm-admin-status]');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/admins/' + encodeURIComponent(id) + '/status', { status });
        SN.closeModal();
        SN.toast(disabling ? '管理员已停用' : '管理员已启用');
        setTimeout(() => location.reload(), 350);
      } catch (error) { btn.disabled = false; SN.toast(error.message || '操作失败'); }
    });
  }

  function openPersonnelAdjust(prefillId) {
    if (!SN.adminUser || SN.adminUser.role !== '超级管理员') {
      SN.toast('只有超级管理员可以调整管理员');
      return;
    }
    const roles = admin.roles.filter((r) => r.id !== 'role_system' && r.name !== '审核模块').map((r, i) => `<option value="${SN.esc(r.name)}">Lv.${r.level || (i + 1)} · ${SN.esc(r.name)}</option>`).join('');
    SN.openModal(`<p class="eyebrow">PERSONNEL ADJUSTMENT</p><h2 style="margin-top:8px">人员调整</h2><p class="m-sub">输入用户 ID 后会自动识别已有管理员权限等级；已有管理员将修改等级，新用户将新建后台账号。</p>
      <form class="auth-form" data-adjust-form>
        <div class="field"><label>用户 ID</label><input class="input" id="adjust-id" value="${prefillId ? SN.esc(prefillId) : ''}" placeholder="例如：u10086 / palala / 新用户ID" required></div>
        <div class="notice" id="adjust-hint">请输入用户 ID。</div>
        <div class="field"><label>目标等级 / 角色</label><select class="select" id="adjust-role">${roles}</select><span class="hint">新管理员会生成随机初始密码，提交后在弹窗中显示；已有管理员只调整角色。</span></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">确认调整</button></div>
      </form>`);
    const form = SN.qs('[data-adjust-form]');
    const idInput = document.getElementById('adjust-id');
    const roleSelect = document.getElementById('adjust-role');
    const hint = document.getElementById('adjust-hint');
    function syncHint() {
      const id = (idInput.value || '').trim();
      if (!id) { hint.textContent = '请输入用户 ID。'; return; }
      const acct = admin.admins.find((a) => a.id === id);
      const user = admin.usersAdmin.find((u) => u.id === id);
      if (acct) {
        if (acct.special) { hint.textContent = '这是系统审核模块，不能作为管理员账号调整。'; return; }
        roleSelect.value = acct.role;
        hint.textContent = `已有管理员：${acct.name} · Lv.${acct.level} ${acct.role}。提交后将修改为所选等级。`;
      } else if (user) {
        hint.textContent = `已找到用户：${user.name}（${user.role}），尚未开通管理员权限。提交后将新建后台账号。`;
      } else {
        hint.textContent = '未找到该用户 ID；只能为已注册用户开通管理员权限。';
      }
    }
    idInput.addEventListener('input', syncHint);
    if (prefillId) syncHint();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = (idInput.value || '').trim();
      const role = roleSelect.value;
      if (!id) { SN.toast('请输入用户 ID'); return; }
      if (id === 'system') { SN.toast('系统模块不可调整'); return; }
      if (SN.adminServerMode) {
        const submit = form.querySelector('button[type="submit"]');
        if (submit) submit.disabled = true;
        try {
          const res = await SN.adminApi.post('/api/admin/admins', { userId: id, roleName: role });
          SN.closeModal();
          if (res.initialPassword) {
            SN.openModal(`<p class="eyebrow">ADMIN CREATED</p><h2 style="margin-top:8px">管理员已创建</h2>
              <p class="m-sub">请把下面的账号与初始密码交给对方，并提醒首次登录后立即修改（可稍后通过后台脚本修改）。</p>
              <dl class="data-list"><div class="data-row"><dt>管理员账号</dt><dd class="mono">${SN.esc(res.adminId)}</dd></div><div class="data-row"><dt>角色</dt><dd>${SN.esc(res.role)}</dd></div><div class="data-row"><dt>初始密码</dt><dd class="mono">${SN.esc(res.initialPassword)}</dd></div></dl>
              <div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn btn--accent" type="button" data-credential-close>我已记录</button></div>`);
            const close = SN.qs('[data-credential-close]');
            if (close) close.addEventListener('click', () => { SN.closeModal(); location.reload(); });
          } else {
            SN.toast(`已调整 ${res.adminId} 的角色为 ${res.role}`);
            setTimeout(() => location.reload(), 350);
          }
        } catch (error) {
          if (submit) submit.disabled = false;
          SN.toast(error.message || '管理员调整失败');
        }
        return;
      }
      const level = Math.max(1, admin.roles.findIndex((r) => r.name === role) + 1);
      const existing = admin.admins.find((a) => a.id === id);
      if (existing) {
        existing.role = role;
        existing.level = level;
        existing.status = existing.status === '限流' ? existing.status : '正常';
        saveAdminStore();
        SN.closeModal();
        renderPage();
        SN.toast(`已调整 ${existing.name} 为 Lv.${level} ${role}`);
        return;
      }
      const user = admin.usersAdmin.find((u) => u.id === id);
      admin.admins.push({ id, name: user ? user.name : id, role, level, status: '正常', email: user ? user.email || '' : '', since: '2026-12-20', lastLogin: '—' });
      saveAdminStore();
      SN.closeModal();
      renderPage();
      SN.toast(`已新建管理员 ${user ? user.name : id}（离线演示）`);
    });
  }

  function openJournalEditor(journal) {
    if (!SN.adminServerMode) { SN.toast('季刊编辑需要连接后端'); return; }
    const editing = !!journal;
    const j = journal || {};
    const statusOptions = editing
      ? [['cfp','征稿中'],['editing','编校中'],['published','已发布'],['archived','已归档']]
      : [['editing','编校中'],['cfp','征稿中']];
    const current = j.status || 'editing';
    SN.openModal(`<p class="eyebrow">${editing ? 'EDIT ISSUE' : 'NEW ISSUE'}</p><h2 style="margin-top:8px">${editing ? '编辑季刊' : '新建期目'}</h2>
      <p class="m-sub">${editing ? '修改季刊信息与状态。设置为“已发布”后会对全站可见，并通知收录文章的作者。' : '新期目默认先进入编校状态；征稿中与已发布的期目会按状态展示。'}</p>
      <form class="auth-form" data-journal-form>
        <div class="form-grid">
          <div class="field"><label>季刊名称</label><input class="input" id="journal-season" value="${SN.esc(j.season || '')}" placeholder="例如：2027 夏季刊" required></div>
          <div class="field"><label>期号</label><input class="input" id="journal-issue" value="${SN.esc(j.issue || '')}" placeholder="留空则自动生成"></div>
          <div class="field"><label>主题</label><input class="input" id="journal-theme" value="${SN.esc(j.theme || '')}" placeholder="例如：失落的城市" required></div>
          <div class="field"><label>状态</label><select class="select" id="journal-status">${statusOptions.map(([v, l]) => `<option value="${v}"${current === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="field"><label>征稿截止</label><input class="input" type="date" id="journal-deadline" value="${SN.esc(j.submissionDeadline || '')}"></div>
          <div class="field"><label>预计发布时间</label><input class="input" type="date" id="journal-expected" value="${SN.esc(j.expectedPublishAt || '')}"></div>
        </div>
        <div class="field"><label>简介</label><textarea class="textarea" id="journal-intro" style="min-height:72px">${SN.esc(j.intro || '')}</textarea></div>
        <div class="field"><label>征稿要求</label><textarea class="textarea" id="journal-cfp" style="min-height:90px">${SN.esc(j.cfpText || '')}</textarea></div>
        <div class="field"><label>编者序</label><textarea class="textarea" id="journal-editor-note" style="min-height:90px">${SN.esc(j.editorNote || '')}</textarea></div>
        <div class="field"><label>页数</label><input class="input" id="journal-pages" type="number" min="0" value="${SN.esc(j.pages || '')}" placeholder="发布后可填写"></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">${editing ? '保存修改' : '新建期目'}</button></div>
      </form>`);
    const form = SN.qs('[data-journal-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        season: (document.getElementById('journal-season').value || '').trim(),
        theme: (document.getElementById('journal-theme').value || '').trim(),
        issueNo: (document.getElementById('journal-issue').value || '').trim(),
        status: document.getElementById('journal-status').value,
        submissionDeadline: document.getElementById('journal-deadline').value || null,
        expectedPublishAt: document.getElementById('journal-expected').value || null,
        intro: document.getElementById('journal-intro').value || '',
        cfpText: document.getElementById('journal-cfp').value || '',
        editorNote: document.getElementById('journal-editor-note').value || '',
        pages: document.getElementById('journal-pages').value ? Number(document.getElementById('journal-pages').value) : null
      };
      if (!payload.season || !payload.theme) { SN.toast('请填写季刊名称与主题'); return; }
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        if (editing) await SN.adminApi.patch('/api/admin/journals/' + encodeURIComponent(j.id), payload);
        else await SN.adminApi.post('/api/admin/journals', payload);
        SN.closeModal();
        SN.toast(editing ? '季刊信息已保存' : '期目已创建');
        setTimeout(() => location.reload(), 400);
      } catch (error) {
        if (btn) btn.disabled = false;
        SN.toast(error.message || '保存失败');
      }
    });
  }

  function openSubmissionReview(submission, action) {
    if (!SN.adminServerMode) { SN.toast('季刊审稿需要连接后端'); return; }
    const good = action === 'accept';
    SN.openModal(`<p class="eyebrow">${good ? 'ACCEPT' : 'REJECT'} SUBMISSION</p><h2 style="margin-top:8px">${good ? '收录这篇文章？' : '不收录这篇文章？'}</h2>
      <p class="m-sub">${SN.esc(submission.articleNo || '')} · ${SN.esc(submission.author || '')}</p>
      <div class="notice"><strong>${SN.esc(submission.title || '')}</strong><br>${SN.esc(submission.statusLabel || '')}${submission.note ? ' · ' + SN.esc(submission.note) : ''}</div>
      <div class="field" style="margin-top:14px"><label>审稿意见（可选，会通知作者）</label><textarea class="textarea" id="submission-note" style="min-height:78px" placeholder="说明收录或不收录的原因。"></textarea></div>
      <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn ${good ? 'btn--accent' : ''}" type="button" data-confirm-submission>${good ? '确认收录' : '确认不收录'}</button></div>`);
    const btn = SN.qs('[data-confirm-submission]');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/journals/' + encodeURIComponent(submission.journalId) + '/submissions/' + encodeURIComponent(submission.id) + '/review', { action, note: (document.getElementById('submission-note').value || '').trim() });
        SN.closeModal();
        SN.toast(good ? '已收录本期季刊' : '已退回这篇应征稿');
        setTimeout(() => location.reload(), 400);
      } catch (error) { btn.disabled = false; SN.toast(error.message || '审稿失败'); }
    });
  }

  async function refreshAdminData() {
    if (!SN.adminServerMode) return;
    const boot = await SN.adminApi.request('/api/admin/bootstrap');
    if (!boot || !boot.data) return;
    SN.adminBoot = boot;
    Object.assign(admin, boot.data);
    SN.data.admin = admin;
    if (boot.data.articles) SN.data.articles = boot.data.articles;
    if (boot.data.journals) SN.data.journals = boot.data.journals;
    if (boot.data.currentCall !== undefined) SN.data.currentCall = boot.data.currentCall;
  }

  async function openJournalToc(journalId) {
    if (!SN.adminServerMode) { SN.toast('季刊目录管理需要连接后端'); return; }
    const journal = (admin.journals || []).find((j) => j.id === journalId);
    if (!journal) { SN.toast('期目不存在'); return; }
    const articles = (journal.articles || []).map((id) => (admin.articles || []).find((a) => a.id === id)).filter(Boolean);
    const used = new Set((admin.journals || []).flatMap((j) => j.articles || []));
    const candidates = (admin.articles || []).filter((a) => a.statusKey === 'published' && !used.has(a.id));
    const canAdd = ['cfp','editing'].includes(journal.status);
    SN.openModal(`<p class="eyebrow">ISSUE CONTENTS</p><h2 style="margin-top:8px">${SN.esc(journal.season)} · 文章目录</h2>
      <p class="m-sub">${SN.esc(journal.theme)} · ${articles.length} 篇 · 调整顺序或移除文章后立即生效；已发布期目的通知会同步发作者。</p>
      <div class="stack" style="gap:10px;max-height:42vh;overflow:auto;margin-top:12px">
        ${articles.length ? articles.map((a, i) => `<div class="row-between" style="border:1px solid var(--rule);padding:10px 12px;background:#fbfbf8"><div style="min-width:0"><span class="mini-no">${String(i + 1).padStart(2, '0')}</span> <strong style="font-size:12px">${SN.esc(a.title)}</strong><div class="tiny muted" style="margin-top:4px">${SN.esc(a.author.name)} · ${SN.esc(a.no)} · ${SN.zone(a.zone).key} 区</div></div><div class="row" style="gap:4px;flex:none"><button class="btn btn--quiet btn--sm" type="button" data-toc-move="up" data-toc-index="${i}" ${i === 0 ? 'disabled' : ''}>上移</button><button class="btn btn--quiet btn--sm" type="button" data-toc-move="down" data-toc-index="${i}" ${i === articles.length - 1 ? 'disabled' : ''}>下移</button><button class="btn btn--quiet btn--sm" type="button" style="color:var(--danger)" data-toc-remove="${SN.esc(a.id)}">移除</button></div></div>`).join('') : SN.empty('目录中还没有文章', '从下方选择已发布文章，或在应征稿件中点击“收录”。')}
      </div>
      ${canAdd ? `<div class="row" style="margin-top:16px"><select class="select" id="toc-add-article">${candidates.length ? candidates.map((a) => `<option value="${SN.esc(a.id)}">${SN.esc(a.no)} · ${SN.esc(a.title)}</option>`).join('') : '<option value="">没有可加入的已发布文章</option>'}</select><button class="btn btn--sm" type="button" data-toc-add ${candidates.length ? '' : 'disabled'}>加入目录</button></div>` : '<div class="notice" style="margin-top:14px">这个期目已发布或已归档，目前只允许调整顺序和移除文章。</div>'}
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn btn--ghost" type="button" data-close>关闭</button></div>`);
    const ids = articles.map((a) => a.id);
    SN.qsa('[data-toc-move]').forEach((b) => b.addEventListener('click', async () => {
      const index = Number(b.dataset.tocIndex);
      const swap = b.dataset.tocMove === 'up' ? index - 1 : index + 1;
      if (swap < 0 || swap >= ids.length) return;
      const next = ids.slice();
      [next[index], next[swap]] = [next[swap], next[index]];
      b.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/journals/' + encodeURIComponent(journal.id) + '/articles/reorder', { articleIds: next });
        await refreshAdminData();
        openJournalToc(journal.id);
      } catch (error) { b.disabled = false; SN.toast(error.message || '排序失败'); }
    }));
    SN.qsa('[data-toc-remove]').forEach((b) => b.addEventListener('click', async () => {
      if (!window.confirm('从这期季刊中移除这篇文章？')) return;
      b.disabled = true;
      try {
        await SN.adminApi.del('/api/admin/journals/' + encodeURIComponent(journal.id) + '/articles/' + encodeURIComponent(b.dataset.tocRemove));
        await refreshAdminData();
        SN.toast('文章已从目录移除');
        openJournalToc(journal.id);
      } catch (error) { b.disabled = false; SN.toast(error.message || '移除失败'); }
    }));
    const addBtn = SN.qs('[data-toc-add]');
    if (addBtn) addBtn.addEventListener('click', async () => {
      const articleId = document.getElementById('toc-add-article').value;
      if (!articleId) return;
      addBtn.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/journals/' + encodeURIComponent(journal.id) + '/articles', { articleId });
        await refreshAdminData();
        SN.toast('文章已加入目录');
        openJournalToc(journal.id);
      } catch (error) { addBtn.disabled = false; SN.toast(error.message || '加入失败'); }
    });
  }

  function scoringCfg() {
    if (SN.adminServerMode && admin.scoring && admin.scoring.current) {
      const c = admin.scoring.current;
      return { k: c.k, c: c.c, gold: c.featuredThreshold, warn: c.warningThreshold, lock: c.lockThreshold, min: c.minVotes, version: c.version, effectiveAt: c.effectiveAt };
    }
    const def = { k: 12.5, c: 15, gold: 8, warn: -5, lock: -8, min: 5 };
    try {
      const saved = JSON.parse(localStorage.getItem('sn_scoring_cfg') || 'null');
      return saved ? Object.assign(def, saved) : def;
    } catch (e) { return def; }
  }

  async function saveScoringCfg() {
    const num = (id, fallback) => {
      const el = document.getElementById(id);
      const v = el ? parseFloat(el.value) : NaN;
      return Number.isFinite(v) ? v : fallback;
    };
    const cfg = {
      k: num('param-k', 12.5), c: num('param-c', 15),
      gold: num('threshold-gold', 8), warn: num('threshold-warn', -5), lock: num('threshold-lock', -8), min: num('threshold-min', 5)
    };
    if (SN.adminServerMode) {
      if (!SN.adminUser || SN.adminUser.role !== '超级管理员') { SN.toast('只有超级管理员可以发布评分规则'); return; }
      const button = document.querySelector('[data-save-formula]');
      if (button) button.disabled = true;
      try {
        await SN.adminApi.post('/api/admin/rules', {
          k: cfg.k, c: cfg.c, featuredThreshold: cfg.gold, warningThreshold: cfg.warn,
          lockThreshold: cfg.lock, minVotes: cfg.min,
          editWindowHours: admin.scoring && admin.scoring.current ? admin.scoring.current.editWindowHours : 72,
          changeNote: `K=${cfg.k}，C=${cfg.c}，精品>${cfg.gold}，预警<${cfg.warn}，锁定<${cfg.lock}，最小票数=${cfg.min}`,
          changeReason: '后台评分规则调整'
        });
        SN.toast('评分规则已发布，已按新规则重算文章状态');
        setTimeout(() => location.reload(), 450);
      } catch (error) {
        if (button) button.disabled = false;
        SN.toast(error.message || '评分规则保存失败');
      }
      return;
    }
    try { localStorage.setItem('sn_scoring_cfg', JSON.stringify(cfg)); } catch (e) { /* ignore */ }
    bindScoringPreview();
    SN.toast(`已保存并发布：精品阈值 ${cfg.gold}，预警阈值 ${cfg.warn}，锁定阈值 ${cfg.lock}`);
  }

  function bindScoringPreview() {
    const pu = document.getElementById('preview-u');
    const pd = document.getElementById('preview-d');
    if (!pu || !pd) return;
    const val = (id, fallback) => {
      const el = document.getElementById(id);
      const v = el ? parseFloat(el.value) : NaN;
      return Number.isFinite(v) ? v : fallback;
    };
    const sync = () => {
      const k = val('param-k', 12.5), c = val('param-c', 15);
      const u = Math.max(0, val('preview-u', 0)), d = Math.max(0, val('preview-d', 0));
      const min = val('threshold-min', 5), gold = val('threshold-gold', 8), warn = val('threshold-warn', -5), lock = val('threshold-lock', -8);
      const score = k * (u - d) / (u + d + c);
      let label = '正常';
      if (u + d >= min) {
        if (score > gold) label = '精品';
        else if (score < lock) label = '锁定';
        else if (score < warn) label = '预警';
      } else { label = '票数不足'; }
      const scoreEl = document.getElementById('preview-score');
      if (scoreEl) scoreEl.textContent = score.toFixed(1);
      const st = document.getElementById('preview-status');
      if (st) {
        st.textContent = label;
        st.className = 'badge ' + (label === '精品' ? 'badge--gold' : label === '正常' ? 'badge--pine' : label === '预警' ? '' : 'badge--ink');
      }
    };
    ['param-k', 'param-c', 'preview-u', 'preview-d', 'threshold-gold', 'threshold-warn', 'threshold-lock', 'threshold-min'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', sync);
    });
    sync();
  }

  function renderAdminLogin(message) {
    const root = document.getElementById('admin-root');
    root.innerHTML = `<div class="admin-login">
      <div class="admin-login__side">
        <div class="admin-login__brand"><span class="seal">SN</span><div><strong>SUPER NATURE</strong><span>ADMIN CONSOLE</span></div></div>
        <p class="eyebrow">ADMIN ACCESS / 后台登录</p>
        <h1>只有登记在册的管理员，<br>才能进入这间档案室。</h1>
        <p>后台入口不在前台任何页面露出。每次新访问都需要验证管理员账号，登录行为会写入后台登录记录。</p>
        <div class="admin-login__code">SUPER NATURE · INTERNAL ARCHIVE</div>
      </div>
      <div class="admin-login__panel">
        <form class="admin-login__form" id="admin-login-form">
          <p class="eyebrow">SIGN IN</p>
          <h2>管理员登录</h2>
          <div class="field"><label>用户 ID / 管理员账号</label><input class="input" id="admin-login-id" autocomplete="username" placeholder="例如：u10086" required></div>
          <div class="field"><label>密码</label><input class="input" id="admin-login-password" type="password" autocomplete="current-password" placeholder="管理员密码" required></div>
          <div class="admin-login__error" id="admin-login-error">${message || ''}</div>
          <button class="btn btn--block" type="submit">登录后台</button>
          <p class="admin-login__hint">${SN.adminServerMode ? '管理员账号与密码由部署初始化时配置；请使用初始化时设置的后台密码，并尽快修改。' : '离线演示：任意管理员账号与密码均可进入，数据仅保存在本浏览器。'}</p>
        </form>
      </div>
    </div>`;

    const form = document.getElementById('admin-login-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = (document.getElementById('admin-login-id').value || '').trim();
      const pwd = document.getElementById('admin-login-password').value || '';
      if (SN.adminServerMode) {
        try {
          await SN.adminApi.post('/api/admin/auth/login', { username: id, password: pwd });
          location.reload();
        } catch (error) {
          document.getElementById('admin-login-error').textContent = error.message || '账号或密码错误';
        }
        return;
      }
      const acct = admin.admins.find((a) => a.id === id && !a.special);
      if (!acct) {
        document.getElementById('admin-login-error').textContent = '账号或密码错误。只有后台数据库中登记的管理员账号可以登录。';
        return;
      }
      if (acct.status === '停用') {
        document.getElementById('admin-login-error').textContent = '该管理员账号已停用，请联系超级管理员。';
        return;
      }
      const now = new Date();
      const ts = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0') + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      admin.loginRecords.unshift({ adminId: acct.id, name: acct.name, time: ts, ip: '当前会话', device: 'Chrome · Windows', result: '成功' });
      saveLoginRecords();
      const session = { id: acct.id, name: acct.name, role: acct.role, level: acct.level, time: ts };
      writeAdminSession(session);
      location.reload();
    });
  }

  function init() {
    current = document.body.dataset.admin || 'dashboard';
    const session = readAdminSession();
    if (!session) { renderAdminLogin(); return; }
    SN.adminUser = session;
    const root = document.getElementById('admin-root');
    root.innerHTML = `<div class="admin-shell">${sidebar()}<div class="admin-main">${topbar()}<div class="admin-content" id="admin-content"></div></div></div>`;
    renderPage();
    const menuBtn = SN.qs('[data-admin-menu]');
    if (menuBtn) menuBtn.addEventListener('click', () => document.getElementById('admin-side').classList.toggle('open'));
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) SN.closeModal();
      if (e.target.closest('[data-admin-password]')) { e.preventDefault(); openAdminPasswordModal(); }
      if (e.target.closest('[data-admin-logout]')) {
        if (SN.adminServerMode) {
          SN.adminApi.post('/api/admin/auth/logout', {}).finally(() => location.reload());
        } else {
          clearAdminSession();
          location.reload();
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
