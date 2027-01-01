/* ============================================================
   UI helpers & shared components
   ============================================================ */
(function () {
  const SN = window.SN = window.SN || {};
  const data = SN.data;

  SN.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  };

  SN.auth = {
    key: 'sn_auth',
    isLoggedIn() {
      if (SN.apiMode) return !!(SN.session && SN.session.user);
      try { return localStorage.getItem(this.key) === '1'; } catch (e) { return false; }
    },
    user() {
      if (SN.apiMode) return (SN.session && SN.session.user) || null;
      return data.users.u10086 || Object.values(data.users || {})[0] || null;
    },
    currentUserId() {
      const u = this.user();
      return u ? u.id : '';
    },
    login() {
      if (SN.apiMode) return;
      try { localStorage.setItem(this.key, '1'); } catch (e) { /* ignore */ }
    },
    async logout() {
      if (SN.apiMode) {
        try { await SN.api.post('/api/auth/logout', {}); } catch (e) { /* clear local state anyway */ }
        SN.session = { loggedIn: false, user: null };
        return;
      }
      try { localStorage.setItem(this.key, '0'); } catch (e) { /* ignore */ }
    },
    gate(title, desc) {
      return '<section class="page-head"><div class="container"><div class="auth-gate"><div class="auth-gate__mark">SN</div><p class="eyebrow">MEMBERS ONLY / 需要登录</p><h1>' + title + '</h1><p>' + desc + '</p><div class="row" style="justify-content:center;margin-top:18px"><button class="btn btn--accent" type="button" data-open-login>登录 / 注册</button><a class="btn btn--ghost" href="index.html">以游客身份逛逛</a></div></div></div></section>';
    }
  };

  SN.qs = (sel, root) => (root || document).querySelector(sel);
  SN.qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  SN.num = function (n) {
    if (n == null) return '—';
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + ' 万';
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };

  SN.date = function (s) {
    if (!s) return '—';
    return String(s).slice(0, 10).replace(/-/g, '.');
  };

  SN.score = function (up, down) {
    const u = Number(up) || 0;
    const d = Number(down) || 0;
    const rule = (data && data.scoring) || {};
    const k = Number.isFinite(Number(rule.k)) ? Number(rule.k) : 12.5;
    const c = Number.isFinite(Number(rule.c)) ? Number(rule.c) : 15;
    return k * (u - d) / (u + d + c);
  };

  SN.isPublicArticle = function (article) {
    if (!article) return false;
    if (article.statusKey) return article.statusKey === 'published' && article.status !== '锁定';
    return !['待审核', '已退回', '已隐藏', '已撤回', '已删除', '草稿', '锁定'].includes(article.status);
  };

  SN.statusOf = function (up, down, manualState) {
    const votes = (Number(up) || 0) + (Number(down) || 0);
    const s = SN.score(up, down);
    const rule = (data && data.scoring) || {};
    const min = Number.isFinite(Number(rule.min)) ? Number(rule.min) : 5;
    const gold = Number.isFinite(Number(rule.gold)) ? Number(rule.gold) : 8;
    const warn = Number.isFinite(Number(rule.warn)) ? Number(rule.warn) : -5;
    const lock = Number.isFinite(Number(rule.lock)) ? Number(rule.lock) : -8;
    if (manualState === 'featured') return { label: '精品', tone: 'gold', cls: 'badge--gold', score: s, manual: true };
    if (manualState === 'locked') return { label: '锁定', tone: 'danger', cls: 'badge', score: s, manual: true };
    if (manualState === 'warning') return { label: '预警', tone: 'warn', cls: 'badge', score: s, manual: true };
    if (manualState === 'normal') return { label: '正常', tone: 'ink', cls: 'badge--ink', score: s, manual: true };
    if (votes < min) return { label: '新稿', tone: 'ink', cls: 'badge--ink', score: s };
    if (s > gold) return { label: '精品', tone: 'gold', cls: 'badge--gold', score: s };
    if (s < lock) return { label: '锁定', tone: 'danger', cls: 'badge', score: s };
    if (s < warn) return { label: '预警', tone: 'warn', cls: 'badge', score: s };
    return { label: '正常', tone: 'ink', cls: 'badge--ink', score: s };
  };

  SN.zone = function (key) {
    return data.zones.find((z) => z.key === key) || data.zones[0];
  };

  SN.article = function (id) {
    return data.articles.find((a) => a.id === id || a.no === id);
  };

  SN.person = function (id) {
    return data.users[id] || (data.people || []).find((p) => p.id === id) || null;
  };

  SN.allPeople = function () {
    const map = new Map();
    Object.values(data.users).forEach((u) => map.set(u.id, u));
    (data.people || []).forEach((p) => {
      if (!map.has(p.id)) map.set(p.id, p);
    });
    return Array.from(map.values());
  };

  SN.identityHref = function (id) {
    return 'identity.html?id=' + encodeURIComponent(id || '');
  };

  SN.authorHref = function (author) {
    if (!author) return 'profile.html';
    const id = author.id || '';
    if (author.kind === 'virtual' || /^i\d+$/.test(id)) return SN.identityHref(id);
    return 'profile.html' + (id ? '?id=' + encodeURIComponent(id) : '');
  };

  SN.articleHref = function (a) {
    return 'article.html?id=' + encodeURIComponent(a.id);
  };

  /* ---------- icons ---------- */
  const paths = {
    search: '<circle cx="11" cy="11" r="6.2"/><path d="M15.6 15.6 20 20"/>',
    bell: '<path d="M6.5 17h11l-1.2-2.2V10a4.3 4.3 0 1 0-8.6 0v4.8L6.5 17Z"/><path d="M10 19.2a2 2 0 0 0 4 0"/>',
    upload: '<path d="M12 16V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/>',
    arrow: '<path d="M4 12h15"/><path d="m14 7 5 5-5 5"/>',
    arrowUp: '<path d="M12 19V5"/><path d="m6.5 10.5 5.5-5.5 5.5 5.5"/>',
    arrowDown: '<path d="M12 5v14"/><path d="m6.5 13.5 5.5 5.5 5.5-5.5"/>',
    chevron: '<path d="m8 10 4 4 4-4"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    menu: '<path d="M3.5 7h17M3.5 12h17M3.5 17h17"/>',
    bookmark: '<path d="M7 4.5h10v16l-5-3.4-5 3.4z"/>',
    clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.5V12l3 2"/>',
    user: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.4 3.1-5.6 7-5.6s7 2.2 7 5.6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l1.7-1.3-2-3.4-2 .8a7 7 0 0 0-2-1.2L14.3 3h-4.6l-.3 2.7a7 7 0 0 0-2 1.2l-2-.8-2 3.4L3.1 10.8A7 7 0 0 0 3 12a7 7 0 0 0 .1 1.2l-1.7 1.3 2 3.4 2-.8a7 7 0 0 0 2 1.2l.3 2.7h4.6l.3-2.7a7 7 0 0 0 2-1.2l2 .8 2-3.4-1.7-1.3A7 7 0 0 0 19 12Z"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="m4.5 7 7.5 6 7.5-6"/>',
    heart: '<path d="M12 20s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7.2 4.2 4.2 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>',
    comment: '<path d="M4 5.5h16v10H9l-5 4z"/>',
    eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.2"/>',
    lock: '<rect x="5.5" y="10" width="13" height="9.5" rx="1"/><path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    external: '<path d="M14 4h6v6"/><path d="m20 4-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    flag: '<path d="M6 20V4h11l-2.2 4L17 12H6"/>',
    edit: '<path d="M4 20h4L20 8l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M7 7l1 13h8l1-13"/>',
    download: '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="1"/><path d="M4 9.5h16M8 3.5v4M16 3.5v4"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    folder: '<path d="M3.5 6.5h6l2 2h9v10h-17z"/>',
    users: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c0-3 2.5-4.8 5.5-4.8s5.5 1.8 5.5 4.8"/><path d="M15.5 6.2a3 3 0 0 1 0 5.6M17 14.8c2.1.5 3.5 1.9 3.5 4.2"/>',
    shield: '<path d="M12 3.5 19 6v6c0 4.2-3 7-7 8.5-4-1.5-7-4.3-7-8.5V6z"/>',
    file: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/><path d="M9 12h6M9 15.5h6"/>',
    layers: '<path d="m12 3.5 8 4.5-8 4.5-8-4.5z"/><path d="m4 12 8 4.5 8-4.5"/><path d="m4 16 8 4.5 8-4.5"/>',
    message: '<path d="M4 4.5h16v11H9l-5 4z"/>',
    audit: '<path d="M5 3.5h14v17H5z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
    role: '<circle cx="12" cy="7.5" r="3"/><path d="M5.5 20c0-3.2 2.9-5.2 6.5-5.2s6.5 2 6.5 5.2"/><path d="m17 3 2 2 3-3"/>',
    logout: '<path d="M9 4H5v16h4"/><path d="M14 8l4 4-4 4M8 12h10"/>',
    menuDots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
  };

  SN.icon = function (name, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (paths[name] || '') + '</svg>';
  };

  SN.avatar = function (name, color, size) {
    const cls = 'avatar ' + (color || '') + (size ? ' avatar--' + size : '');
    const txt = String(name || '?').slice(0, 1);
    return '<span class="' + cls + '" aria-hidden="true">' + SN.esc(txt) + '</span>';
  };

  SN.zoneTag = function (key) {
    const z = SN.zone(key);
    return '<span class="zone-tag ' + z.key.toLowerCase() + '"><b>' + z.key + '</b>' + SN.esc(z.name) + '</span>';
  };

  SN.statusBadge = function (label) {
    if (label === '精品') return '<span class="badge badge--gold">精品</span>';
    if (label === '预警') return '<span class="badge">预警</span>';
    if (label === '锁定') return '<span class="badge">锁定</span>';
    if (label === '待审核') return '<span class="badge badge--ink">待审核</span>';
    return '<span class="badge badge--ink">正常</span>';
  };

  /* ---------- header ---------- */
  const nav = [
    ['library.html', '文献库', 'library'],
    ['journals.html', '季刊', 'journals'],
    ['channel.html', '频道', 'channel'],
    ['debate.html', '论战大厅', 'debate'],
    ['about.html', '关于', 'about']
  ];

  SN.renderHeader = function (active) {
    const me = SN.auth.user();
    const meName = me ? me.name : '访问者';
    const meAvatar = me ? me.avatar : '访';
    const meColor = me ? me.color : 'c1';
    const meRole = me ? (me.role || '读者') : '访客';
    const top = '<div class="topline"><div class="container topline-inner"><div class="ticker"><span class="dot"></span><span class="label">征稿</span><p>2027 春季刊「传承与误读」正在征稿，2027.01.20 截止 · <a href="journals.html">查看要求</a></p></div><div class="topline-links">' + (SN.apiMode ? '' : '<span class="prototype-tag">DESIGN PROTOTYPE</span><a class="hide-sm" href="review.html">评审索引</a><span class="sep hide-sm"></span>') + '<a class="hide-sm" href="about.html#scoring">评分规则</a></div></div></div>';
    const links = nav.map(([href, label, key]) =>
      '<a href="' + href + '"' + (active === key ? ' aria-current="page"' : '') + '>' + label + '</a>'
    ).join('');
    const header = '<header class="masthead"><div class="container masthead-inner">' +
      '<a class="brand" href="index.html" aria-label="Super Nature 首页"><span class="brand-seal">SN</span><span class="brand-text"><strong>SUPER NATURE</strong><em>虚构设定文献库 · EST. 2024</em></span></a>' +
      '<nav class="main-nav" aria-label="主导航">' + links + '</nav>' +
      '<form class="head-search" action="search.html" role="search"><svg class="icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.2"/><path d="M15.6 15.6 20 20"/></svg><input name="q" placeholder="搜标题、作者、编号…" aria-label="搜索"><button type="submit">检索</button></form>' +
      '<div class="head-actions">' +
        '<a class="btn btn--accent hide-sm" href="publish.html">' + SN.icon('upload') + '投稿</a>' +
        '<a class="icon-btn" href="mailbox.html" aria-label="消息通知">' + SN.icon('bell') + '<span class="badge-dot"></span></a>' +
        '<div class="usermenu"><button class="user-chip" type="button" aria-haspopup="true">' + SN.avatar(meName, meColor, 'sm') + '<span>' + SN.esc(meName) + '</span>' + SN.icon('chevron') + '</button>' +
          '<div class="menu-pop"><div class="menu-head"><strong>' + SN.esc(meName) + '</strong><span>本尊身份 · ' + SN.esc(meRole) + '</span></div>' +
          '<a class="menu-link" href="profile.html">' + SN.icon('user') + '个人主页</a>' +
          '<a class="menu-link" href="manuscripts.html">' + SN.icon('file') + '我的稿件</a>' +
          '<a class="menu-link" href="identities.html">' + SN.icon('layers') + '身份管理</a>' +
          '<a class="menu-link" href="favorites.html">' + SN.icon('bookmark') + '收藏夹</a>' +
          '<a class="menu-link" href="history.html">' + SN.icon('clock') + '浏览历史</a>' +
          '<a class="menu-link" href="mailbox.html?section=dm">' + SN.icon('message') + '私信</a>' +
          '<a class="menu-link" href="connections.html">' + SN.icon('users') + '关注与观众</a>' +
          '<div class="menu-label">ACCOUNT</div>' +
          '<a class="menu-link" href="settings.html">' + SN.icon('settings') + '设置</a>' +
          '<button class="menu-link" type="button" data-action="logout">' + SN.icon('logout') + '退出登录</button></div></div>' +
        '<button class="icon-btn menu-btn" type="button" data-action="menu" aria-label="菜单">' + SN.icon('menu') + '</button>' +
      '</div></div>' +
      '<nav class="mobile-nav" hidden aria-label="移动导航">' + links + '<a href="publish.html">投稿</a><a href="manuscripts.html">我的稿件</a></nav></header>';
    return top + header;
  };

  SN.renderFooter = function () {
    return '<footer class="site-foot"><div class="container"><div class="foot-main">' +
      '<div><div class="foot-brand"><span class="brand-seal">SN</span><strong>SUPER NATURE</strong></div><p class="foot-intro">为虚构世界建立可引用的坐标。一个由作者、读者与编辑共同维护的虚构设定文献库。</p><p class="foot-fictional">本站所有文章、期刊、身份与事件均为虚构设定与创作示例，不构成真实出版物或学术记录。</p></div>' +
      '<div class="foot-col"><h4>探索</h4><a href="library.html">文献库</a><a href="journals.html">季刊</a><a href="channel.html">频道</a><a href="debate.html">论战大厅</a></div>' +
      '<div class="foot-col"><h4>参与</h4><a href="publish.html">投稿</a><a href="manuscripts.html">我的稿件</a><a href="identities.html">身份管理</a><a href="favorites.html">收藏夹</a><a href="history.html">浏览历史</a></div>' +
      '<div class="foot-col"><h4>关于</h4><a href="about.html">关于本站</a><a href="about.html#scoring">评分规则</a><a href="about.html#faq">常见问题</a>' + (SN.apiMode ? '' : '<a href="review.html">评审索引</a>') + '</div>' +
      '</div><div class="foot-bottom"><span>© 2024–2026 Super Nature · 虚构设定文献库' + (SN.apiMode ? '' : ' · 设计原型 v3') + '</span><span class="fb-links">' + (SN.apiMode ? '' : '<a href="review.html">评审索引</a>') + '<a href="about.html#privacy">隐私</a><a href="about.html#terms">使用条款</a><a href="about.html#contact">联系编辑部</a></span></div></div></footer>';
  };

  /* ---------- block relationships ---------- */
  SN.isBlockedUser = function (userId) {
    return !!(userId && SN.store && typeof SN.store.isBlocked === 'function' && SN.store.isBlocked(userId));
  };
  SN.articleBlocked = function (article) {
    if (!article) return false;
    if (SN.isBlockedUser(article.ownerUserId)) return true;
    return (article.coauthors || []).some((c) => SN.isBlockedUser(c.owner));
  };

  /* ---------- article row ---------- */
  SN.articleRow = function (a, index, opts) {
    opts = opts || {};
    const stats = SN.store ? SN.store.stats(a) : { up: a.up, down: a.down };
    const status = SN.statusOf(stats.up, stats.down, a.manualQualityState);
    const s = status.score;
    const abs = a.abstract || '';
    const compact = opts.compact;
    const z = SN.zone(a.zone);
    const no = index != null ? String(index).padStart(2, '0') : a.no;
    return '<article class="article-row' + (compact ? ' article-row--compact' : '') + '" style="--zone-ink:var(--' + z.color + ')">' +
      '<div class="article-row__no">' + (opts.showNo === false ? '·' : no) + '</div>' +
      '<div class="article-row__main"><div class="article-row__kicker">' + SN.zoneTag(a.zone) +
        (a.journal ? '<span class="badge badge--gold">' + SN.esc(a.journal) + '</span>' : '') +
        '<span>' + SN.date(a.date) + '</span><span>·</span><span>' + SN.num(a.views) + ' 阅读</span></div>' +
      '<h3 class="article-row__title"><a href="' + SN.articleHref(a) + '" target="_blank" rel="noopener">' + SN.esc(a.title) + '</a></h3>' +
      '<p class="article-row__abs">' + SN.esc(abs) + '</p>' +
      '<div class="article-row__foot"><a class="article-row__author" href="' + SN.authorHref(a.author) + '" target="_blank" rel="noopener">' + SN.avatar(a.author.name, a.author.color, 'sm') + '<span>' + SN.esc(a.author.name) + '</span><span class="dim">' + (a.author.kind === 'virtual' ? '虚拟身份' : '本尊') + '</span></a>' +
        '<span>' + a.tags.slice(0, 2).map((t) => '<a class="tag" href="library.html?tag=' + encodeURIComponent(t) + '">' + SN.esc(t) + '</a>').join(' ') + '</span>' +
        '<span>' + SN.icon('comment') + ' ' + (a.comments || 0) + '</span>' + ((a.coauthors || []).length ? '<span>' + SN.icon('users') + ' 联合 ' + a.coauthors.length + ' 位</span>' : '') + (opts.extraFoot || '') + '</div></div>' +
      '<div class="article-row__side"><div class="article-row__score">' + s.toFixed(1) + '<small> 分</small></div><div class="article-row__votes">' + stats.up + ' 赞 · ' + stats.down + ' 踩</div><div class="article-row__tag">' + SN.statusBadge(status.label) + '</div></div>' +
      '</article>';
  };

  /* ---------- journal cover ---------- */
  SN.cover = function (j) {
    return '<div class="cover" style="--c1:' + j.colors[0] + ';--c2:' + j.colors[1] + '">' +
      '<div class="cover__top"><span>' + SN.esc(j.season) + '</span><span class="cover__mark">SN</span></div>' +
      '<span class="cover__issue">' + j.issue.replace(/[^0-9]/g, '').padStart(2, '0') + '</span>' +
      '<div class="cover__body"><span class="cover__title">' + SN.esc(j.theme) + '</span><span class="cover__sub">' + SN.esc(j.en) + '</span><span class="cover__rule"></span></div>' +
      '<div class="cover__foot"><span>' + SN.esc(j.issue) + '</span><span>' + j.pages + ' PAGES</span></div></div>';
  };

  SN.callCover = function (call) {
    const colors = call.colors || ['#3b3420', '#141008'];
    return '<div class="cover cover--call" style="--c1:' + colors[0] + ';--c2:' + colors[1] + '">' +
      '<div class="cover__top"><span>' + SN.esc(call.season) + '</span><span class="cover__mark">SN</span></div>' +
      '<span class="cover__issue">' + call.issue.replace(/[^0-9]/g, '').padStart(2, '0') + '</span>' +
      '<div class="cover__body"><span class="cover__title">' + SN.esc(call.theme) + '</span><span class="cover__sub">' + SN.esc(call.en || 'CALL FOR PAPERS') + ' · 征稿中</span><span class="cover__rule"></span></div>' +
      '<div class="cover__foot"><span>' + SN.esc(call.issue) + '</span><span>征稿中 · 未出刊</span></div></div>';
  };

  SN.issueCard = function (j) {
    return '<a class="issue-card" href="journal.html?id=' + j.id + '" target="_blank" rel="noopener">' + SN.cover(j) +
      '<div class="issue-card__meta"><h3>' + SN.esc(j.season) + ' · ' + SN.esc(j.theme) + '</h3><p>' + SN.esc(j.intro) + '</p>' +
      '<div class="meta-row"><span>' + SN.esc(j.issue) + '</span><span>' + j.articles.length + ' 篇文章</span><span>' + SN.date(j.date) + '</span></div></div></a>';
  };

  /* ---------- pagination ---------- */
  SN.pagination = function (total, current, pages) {
    total = Math.max(0, Number(total) || 0);
    pages = Math.max(1, Number(pages) || 1);
    current = Math.min(Math.max(1, Number(current) || 1), pages);
    let items = [];
    if (pages <= 7) {
      for (let i = 1; i <= pages; i++) items.push(i);
    } else if (current <= 4) {
      items = [1, 2, 3, 4, 5, 'gap', pages];
    } else if (current >= pages - 3) {
      items = [1, 'gap', pages - 4, pages - 3, pages - 2, pages - 1, pages];
    } else {
      items = [1, 'gap', current - 1, current, current + 1, 'gap', pages];
    }
    let html = '<div class="pagination">';
    html += '<button class="page-btn page-btn--prev" type="button" data-page="' + (current - 1) + '"' + (current <= 1 ? ' disabled' : '') + ' aria-label="上一页">' + SN.icon('chevron') + '</button>';
    for (const item of items) {
      if (item === 'gap') {
        html += '<span class="page-gap">…</span>';
      } else {
        html += '<button class="page-btn' + (item === current ? ' is-current' : '') + '" type="button" data-page="' + item + '">' + String(item).padStart(2, '0') + '</button>';
      }
    }
    html += '<button class="page-btn page-btn--next" type="button" data-page="' + (current + 1) + '"' + (current >= pages ? ' disabled' : '') + ' aria-label="下一页">' + SN.icon('chevron') + '</button>';
    html += '<span class="page-total">共 ' + total + ' 条 · ' + current + ' / ' + pages + '</span></div>';
    return html;
  };

  SN.bindPagination = function (onChange) {
    SN.qsa('.pagination [data-page]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.disabled) return;
        const page = Number(button.dataset.page);
        if (Number.isFinite(page)) onChange(page);
      });
    });
  };

  SN.empty = function (title, sub) {
    return '<div class="empty"><b>' + SN.esc(title) + '</b><span>' + SN.esc(sub || '') + '</span></div>';
  };

  /* ---------- modal / login ---------- */
  SN.modalRoot = function () {
    let root = SN.qs('#modal-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'modal-root';
      document.body.appendChild(root);
    }
    return root;
  };

  SN.openModal = function (html, wide) {
    const root = SN.modalRoot();
    root.innerHTML = '<div class="modal-mask"><div class="modal' + (wide ? ' modal--wide' : '') + '" role="dialog" aria-modal="true">' +
      '<button class="modal__close" type="button" data-close="1" aria-label="关闭">×</button>' + html + '</div></div>';
    const mask = SN.qs('.modal-mask', root);
    mask.addEventListener('click', (e) => { if (e.target === mask) SN.closeModal(); });
    SN.qsa('[data-close]', mask).forEach((btn) => btn.addEventListener('click', (e) => { e.preventDefault(); SN.closeModal(); }));
    document.addEventListener('keydown', SN._escHandler = (e) => { if (e.key === 'Escape') SN.closeModal(); });
    const first = SN.qs('input, button, select, textarea', mask);
    if (first) setTimeout(() => first.focus(), 50);
  };

  SN.closeModal = function () {
    const root = SN.qs('#modal-root');
    if (root) root.innerHTML = '';
    if (SN._escHandler) document.removeEventListener('keydown', SN._escHandler);
  };

  SN.startCooldown = function (button, seconds, readyText) {
    if (!button) return;
    if (button._snCooldown) clearInterval(button._snCooldown);
    const idle = readyText || button.dataset.idleText || button.textContent;
    button.dataset.idleText = idle;
    let remain = Math.max(1, Number(seconds) || 60);
    const paint = () => {
      if (!button.isConnected) {
        clearInterval(button._snCooldown);
        button._snCooldown = null;
        return;
      }
      button.disabled = true;
      button.textContent = '重新发送（' + remain + 's）';
    };
    paint();
    button._snCooldown = setInterval(() => {
      remain -= 1;
      if (remain <= 0) {
        clearInterval(button._snCooldown);
        button._snCooldown = null;
        if (button.isConnected) {
          button.disabled = false;
          button.textContent = idle;
        }
      } else {
        paint();
      }
    }, 1000);
  };

  SN.loginHTML = function (mode) {
    const isRegister = mode === 'register';
    const emailHint = SN.apiMode ? '（必填，需完成邮箱验证）' : '（必填）';
    return '<h2>' + (isRegister ? '创建账号' : '登录 Super Nature') + '</h2>' +
      '<p class="m-sub">' + (SN.apiMode ? '登录后收藏、投稿、评论等记录会保存到服务器。' : '演示原型：任意账号密码均可登录，数据不会上传。') + '</p>' +
      '<div class="auth-tabs"><button class="' + (!isRegister ? 'is-active' : '') + '" type="button" data-auth-tab="login">登录</button><button class="' + (isRegister ? 'is-active' : '') + '" type="button" data-auth-tab="register">注册</button></div>' +
      '<form class="auth-form" data-auth-form data-auth-mode="' + (isRegister ? 'register' : 'login') + '">' +
      (isRegister
        ? '<div class="field"><label>昵称</label><input class="input" name="nickname" type="text" placeholder="2–24 个字符，不能重复" autocomplete="nickname" data-reg-field required></div>' +
          '<div class="field"><label>安全邮箱 <span class="tiny muted">' + emailHint + '</span></label><input class="input" name="email" type="email" placeholder="name@example.com" autocomplete="email" data-reg-field required></div>'
        : '<div class="field"><label>昵称 / 邮箱 / 手机号</label><input class="input" name="account" type="text" placeholder="昵称、邮箱或手机号" autocomplete="username"></div>') +
      '<div class="field"><label>密码</label><input class="input" name="password" type="password" placeholder="至少 6 位" autocomplete="' + (isRegister ? 'new-password' : 'current-password') + '"' + (isRegister ? ' data-reg-field' : '') + ' required></div>' +
      (isRegister ? '<div class="field"><label>确认密码</label><input class="input" name="passwordConfirm" type="password" placeholder="再次输入密码" autocomplete="new-password" data-reg-field required></div>' : '') +
      (isRegister && SN.apiMode
        ? '<div class="field"><label>邮箱验证码</label><div class="row" style="gap:8px;align-items:center"><input class="input" name="code" type="text" inputmode="numeric" maxlength="6" placeholder="6 位数字" autocomplete="one-time-code" data-reg-code style="flex:1"><button class="btn btn--ghost btn--sm" type="button" data-reg-send style="white-space:nowrap">发送验证码</button></div><span class="hint" data-reg-code-hint>验证码会发送到你填写的安全邮箱，10 分钟内有效。</span><div class="row-between" style="margin-top:6px"><span></span><button class="text-link small" type="button" data-reg-restart style="border:0;background:none;padding:0;cursor:pointer;color:var(--accent);display:none">修改注册资料</button></div></div>'
        : (isRegister ? '<p class="tiny muted">当前为本地演示模式，注册不会写入服务器。</p>' : '')) +
      '<p class="tiny" data-auth-info style="color:var(--ok); margin:0 0 8px; min-height:16px"></p>' +
      '<p class="tiny" data-auth-error style="color:var(--accent); margin:0 0 8px; min-height:16px"></p>' +
      (!isRegister ? '<div class="row-between"><label class="check"><input type="checkbox" checked> 记住我</label><button class="text-link small" type="button" data-open-forgot style="border:0;background:none;padding:0;cursor:pointer;color:var(--accent)">忘记密码？</button></div>' : '') +
      '<button class="btn btn--block" type="submit">' + (isRegister ? '创建账号' : '登录') + '</button>' +
      '<p class="tiny muted center">' + (SN.apiMode ? '账号由 Super Nature 服务器管理；' : '') + '登录即表示同意《使用条款》与《隐私说明》</p></form>';
  };

  SN.openLogin = function (mode, onSuccess) {
    SN.openModal(SN.loginHTML(mode || 'login'));
    SN.qsa('[data-auth-tab]').forEach((btn) => btn.addEventListener('click', () => {
      SN.openLogin(btn.dataset.authTab, onSuccess);
    }));
    const form = SN.qs('[data-auth-form]');
    if (!form) return;
    const isRegister = form.dataset.authMode === 'register';
    const errEl = SN.qs('[data-auth-error]', form);
    const infoEl = SN.qs('[data-auth-info]', form);
    const submit = SN.qs('button[type="submit"]', form);
    const showError = (msg) => { if (errEl) errEl.textContent = msg || ''; };
    const showInfo = (msg) => { if (infoEl) infoEl.textContent = msg || ''; };
    const fields = Array.from(form.querySelectorAll('[data-reg-field]'));
    const codeInput = form.querySelector('[data-reg-code]');
    const sendButton = form.querySelector('[data-reg-send]');
    const restartButton = form.querySelector('[data-reg-restart]');
    let registrationEmail = '';
    let codeRequested = false;

    form.querySelectorAll('[data-open-forgot]').forEach((btn) => btn.addEventListener('click', () => {
      SN.openPasswordReset();
    }));

    if (isRegister && SN.apiMode && sendButton) {
      sendButton.addEventListener('click', async () => {
        showError('');
        if (sendButton.disabled) return;
        const nickname = String(form.querySelector('[name="nickname"]').value || '').trim();
        const email = String(form.querySelector('[name="email"]').value || '').trim();
        const password = String(form.querySelector('[name="password"]').value || '');
        const passwordConfirm = String(form.querySelector('[name="passwordConfirm"]').value || '');
        if (nickname.length < 2) { showError('昵称至少需要 2 个字符'); return; }
        if (!email) { showError('请填写安全邮箱'); return; }
        if (password.length < 6) { showError('密码至少需要 6 个字符'); return; }
        if (password !== passwordConfirm) { showError('两次输入的密码不一致'); return; }
        const label = sendButton.textContent;
        sendButton.disabled = true;
        sendButton.textContent = '发送中…';
        try {
          const res = await SN.api.post('/api/auth/register/request-code', {
            nickname, email, password, passwordConfirm
          });
          registrationEmail = res.email || email;
          codeRequested = true;
          fields.forEach((field) => { field.disabled = true; });
          if (restartButton) restartButton.style.display = '';
          if (sendButton) SN.startCooldown(sendButton, res.resendAfterSeconds || 60, '重新发送验证码');
          if (submit) submit.textContent = '验证并创建账号';
          const hint = form.querySelector('[data-reg-code-hint]');
          if (hint) hint.textContent = '验证码已发送至 ' + registrationEmail + '，请在 ' + Math.round((res.expiresInSeconds || 600) / 60) + ' 分钟内完成验证。';
          showInfo('验证码已发送，请查收邮箱。');
          if (codeInput) { codeInput.focus(); }
        } catch (error) {
          sendButton.disabled = false;
          sendButton.textContent = label;
          if (error.code === 'code_too_soon' && error.details && error.details.retryAfter) {
            SN.startCooldown(sendButton, error.details.retryAfter, '重新发送验证码');
          }
          showError(error.message || '验证码发送失败，请稍后重试');
        }
      });
    }

    if (isRegister && restartButton) {
      restartButton.addEventListener('click', () => SN.openLogin('register', onSuccess));
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('');
      const data = new FormData(form);
      const finish = (user) => {
        SN.session = { loggedIn: true, user: user || null };
        SN.closeModal();
        if (typeof onSuccess === 'function') onSuccess(user);
        else {
          const u = new URL(location.href);
          u.searchParams.delete('guest');
          u.searchParams.delete('owner');
          location.href = u.toString();
        }
      };
      if (!SN.apiMode) {
        SN.auth.login();
        finish(null);
        return;
      }
      const account = String(data.get('account') || '').trim();
      const passwordInput = form.querySelector('[name="password"]');
      const password = String((passwordInput ? passwordInput.value : data.get('password')) || '');
      if (!isRegister) {
        if (!account || !password) { showError('请填写账号和密码'); return; }
      } else {
        const nickname = String(form.querySelector('[name="nickname"]').value || '').trim();
        const passwordConfirm = String(form.querySelector('[name="passwordConfirm"]').value || '');
        if (nickname.length < 2) { showError('昵称至少需要 2 个字符'); return; }
        if (password.length < 6) { showError('密码至少需要 6 个字符'); return; }
        if (password !== passwordConfirm) { showError('两次输入的密码不一致'); return; }
        if (!codeRequested) { showError('请先填写资料并获取邮箱验证码'); if (sendButton) sendButton.focus(); return; }
        if (!codeInput || !/^[0-9]{6}$/.test(String(codeInput.value || '').trim())) { showError('请输入 6 位邮箱验证码'); if (codeInput) codeInput.focus(); return; }
      }
      if (submit) { submit.disabled = true; submit.dataset.label = submit.textContent; submit.textContent = isRegister ? '验证中…' : '登录中…'; }
      try {
        let res;
        if (isRegister) {
          res = await SN.api.post('/api/auth/register', {
            email: registrationEmail,
            code: String(codeInput.value || '').trim()
          });
        } else {
          res = await SN.api.post('/api/auth/login', { account, password });
        }
        finish(res.user);
      } catch (error) {
        showError(error.message || '操作失败，请稍后重试');
        if (submit) { submit.disabled = false; submit.textContent = submit.dataset.label || (isRegister ? '验证并创建账号' : '登录'); }
      }
    });
  };

  SN.openPasswordReset = function () {
    if (!SN.apiMode) { SN.toast('密码重置需要连接后端'); return; }
    SN.openModal('<p class="eyebrow">PASSWORD RESET</p><h2>找回密码</h2>' +
      '<p class="m-sub">输入注册并验证过的安全邮箱，我们会发送 6 位重置验证码。</p>' +
      '<form class="auth-form" data-reset-form>' +
      '<div class="field"><label>安全邮箱</label><input class="input" name="email" type="email" placeholder="name@example.com" autocomplete="email" required></div>' +
      '<div class="field"><label>邮箱验证码</label><div class="row" style="gap:8px;align-items:center"><input class="input" name="code" type="text" inputmode="numeric" maxlength="6" placeholder="6 位数字" autocomplete="one-time-code" style="flex:1"><button class="btn btn--ghost btn--sm" type="button" data-reset-send style="white-space:nowrap">发送验证码</button></div></div>' +
      '<div class="field"><label>新密码</label><input class="input" name="newPassword" type="password" placeholder="至少 8 位" autocomplete="new-password" required></div>' +
      '<div class="field"><label>确认新密码</label><input class="input" name="confirmPassword" type="password" placeholder="再次输入新密码" autocomplete="new-password" required></div>' +
      '<p class="tiny" data-reset-info style="color:var(--ok); margin:0 0 8px; min-height:16px"></p>' +
      '<p class="tiny" data-reset-error style="color:var(--accent); margin:0 0 8px; min-height:16px"></p>' +
      '<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">重置密码</button></div>' +
      '</form>');
    const form = SN.qs('[data-reset-form]');
    if (!form) return;
    const sendButton = form.querySelector('[data-reset-send]');
    const info = form.querySelector('[data-reset-info]');
    const err = form.querySelector('[data-reset-error]');
    const submit = form.querySelector('button[type="submit"]');
    const showInfo = (msg) => { if (info) info.textContent = msg || ''; };
    const showError = (msg) => { if (err) err.textContent = msg || ''; };
    if (sendButton) sendButton.addEventListener('click', async () => {
      showError('');
      const email = String(form.querySelector('[name="email"]').value || '').trim();
      if (!email) { showError('请填写安全邮箱'); return; }
      const label = sendButton.textContent;
      sendButton.disabled = true;
      sendButton.textContent = '发送中…';
      try {
        const res = await SN.api.post('/api/auth/password-reset/request', { email });
        SN.startCooldown(sendButton, res.resendAfterSeconds || 60, '重新发送验证码');
        showInfo('如果该邮箱已注册并完成验证，验证码已经发送，请查收。');
        const codeInput = form.querySelector('[name="code"]');
        if (codeInput) codeInput.focus();
      } catch (error) {
        sendButton.disabled = false;
        sendButton.textContent = label;
        if (error.code === 'code_too_soon' && error.details && error.details.retryAfter) {
          SN.startCooldown(sendButton, error.details.retryAfter, '重新发送验证码');
        }
        showError(error.message || '验证码发送失败，请稍后重试');
      }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('');
      const email = String(form.querySelector('[name="email"]').value || '').trim();
      const code = String(form.querySelector('[name="code"]').value || '').trim();
      const newPassword = String(form.querySelector('[name="newPassword"]').value || '');
      const confirmPassword = String(form.querySelector('[name="confirmPassword"]').value || '');
      if (!email) { showError('请填写安全邮箱'); return; }
      if (!/^[0-9]{6}$/.test(code)) { showError('请输入 6 位邮箱验证码'); return; }
      if (newPassword.length < 8) { showError('新密码至少需要 8 位'); return; }
      if (newPassword !== confirmPassword) { showError('两次输入的新密码不一致'); return; }
      if (submit) { submit.disabled = true; submit.dataset.label = submit.textContent; submit.textContent = '重置中…'; }
      try {
        await SN.api.post('/api/auth/password-reset/confirm', { email, code, newPassword, confirmPassword });
        SN.closeModal();
        SN.toast('密码已重置，请使用新密码登录');
        setTimeout(() => SN.openLogin('login'), 350);
      } catch (error) {
        showError(error.message || '重置失败，请稍后重试');
        if (submit) { submit.disabled = false; submit.textContent = submit.dataset.label || '重置密码'; }
      }
    });
  };

  /* ---------- comment actions (article + channel) ---------- */
  SN.commentListHtml = function (comments) {
    const actions = (c, ci, ri) => {
      const suffix = ri != null ? ' data-ri="' + ri + '"' : '';
      return '<div class="comment__acts">' +
        '<button type="button" class="' + (c.liked ? 'is-on' : '') + '" data-c-act="like" data-ci="' + ci + '"' + suffix + '>' + SN.icon('heart') + ' <span>' + (c.likes || 0) + '</span></button>' +
        '<button type="button" class="' + (c.disliked ? 'is-on' : '') + '" data-c-act="down" data-ci="' + ci + '"' + suffix + '>踩</button>' +
        '<button type="button" data-c-act="reply" data-ci="' + ci + '"' + suffix + '>回复</button>' +
        '<button type="button" data-c-act="report" data-ci="' + ci + '"' + suffix + '>举报</button>' +
        '</div>';
    };
    return (comments || []).map((c, ci) => {
      const replies = (c.replies || []).map((r, ri) =>
        '<div class="comment comment--reply" style="padding-bottom:0">' + SN.avatar(r.name, r.color || 'c1', 'sm') +
        '<div class="comment__body"><div class="comment__head"><strong>' + SN.esc(r.name) + '</strong><span class="m">' + SN.esc(r.time || '') + '</span></div>' +
        '<div class="comment__text">' + SN.esc(r.text) + '</div>' + actions(r, ci, ri) + '</div></div>').join('');
      return '<div class="comment">' + SN.avatar(c.name, c.color || 'c1') +
        '<div class="comment__body"><div class="comment__head"><strong>' + SN.esc(c.name) + '</strong><span class="m">' + SN.esc(c.time || '') + '</span></div>' +
        '<div class="comment__text">' + SN.esc(c.text) + '</div>' + actions(c, ci, null) + replies + '</div></div>';
    }).join('');
  };

  SN.mountComments = function (containerId, comments, onChange, context) {
    const box = document.getElementById(containerId);
    if (!box) return;
    const paint = () => { box.innerHTML = SN.commentListHtml(comments); };
    const persist = () => { if (typeof onChange === 'function') onChange(comments); };
    const user = SN.auth.user();
    const useApi = !!(SN.apiMode && context);
    const endpoint = useApi ? (context.type === 'post'
      ? '/api/posts/' + encodeURIComponent(context.id) + '/comments'
      : '/api/articles/' + encodeURIComponent(context.id) + '/comments') : null;
    const replaceTree = (tree) => {
      if (!Array.isArray(tree)) return;
      comments.splice(0, comments.length, ...tree);
      paint(); persist();
    };
    box.onclick = async (e) => {
      const btn = e.target.closest('[data-c-act]');
      if (!btn) return;
      e.preventDefault();
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      const ci = Number(btn.dataset.ci);
      const ri = btn.dataset.ri != null ? Number(btn.dataset.ri) : null;
      const c = comments[ci];
      if (!c) return;
      const target = ri != null ? (c.replies || [])[ri] : c;
      if (!target) return;
      const act = btn.dataset.cAct;
      if (act === 'like' || act === 'down') {
        const type = act === 'like' ? 'like' : 'dislike';
        if (SN.apiMode && target.id) {
          try {
            const res = await SN.api.post('/api/comments/' + encodeURIComponent(target.id) + '/react', { type });
            target.likes = res.likes; target.dislikes = res.dislikes;
            target.liked = res.liked; target.disliked = res.disliked;
            paint(); persist();
          } catch (error) { SN.toast(error.message || '操作失败'); }
          return;
        }
        if (type === 'like') {
          target.likes = Number(target.likes) || 0;
          if (target.liked) { target.likes = Math.max(0, target.likes - 1); target.liked = false; }
          else { target.likes += 1; target.liked = true; target.disliked = false; }
        } else if (target.disliked) {
          target.disliked = false;
        } else {
          if (target.liked) { target.liked = false; target.likes = Math.max(0, (Number(target.likes) || 0) - 1); }
          target.disliked = true;
        }
        paint(); persist();
        return;
      }
      if (act === 'report') {
        SN.openReportModal({ targetType: 'comment', targetId: target.id, label: target.name });
        return;
      }
      if (act === 'reply') {
        SN.openModal('<h2>回复 ' + SN.esc(target.name) + '</h2><p class="m-sub">回复会立即展示。</p>' +
          '<form class="auth-form" data-comment-reply-form><div class="field"><label>回复内容</label><textarea class="textarea" name="reply" placeholder="写下你的回复…" style="min-height:90px" required></textarea></div><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">发布回复</button></div></form>');
        const form = SN.qs('[data-comment-reply-form]');
        if (form) form.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const text = (form.querySelector('[name="reply"]').value || '').trim();
          if (!text) { SN.toast('请填写回复内容'); return; }
          if (useApi && target.id) {
            try {
              const res = await SN.api.post(endpoint, { content: text, parentId: target.id });
              SN.closeModal();
              replaceTree(res.comments || []);
              SN.toast('回复已发布');
            } catch (error) { SN.toast(error.message || '回复失败'); }
            return;
          }
          c.replies = c.replies || [];
          c.replies.push({ name: user ? user.name : '用户', color: user ? user.color : 'c1', time: '刚刚', text, likes: 0 });
          SN.closeModal();
          paint(); persist();
          SN.toast('回复已发布');
        });
      }
    };
    paint();
  };

  /* ---------- quarterly call: pick an existing article or write a new one ---------- */
  SN.openCallModal = function (preselectId) {
    if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
    const call = SN.data.currentCall;
    if (!call) { SN.toast('本期征稿暂未开启'); return; }
    const meId = SN.auth.currentUserId();
    const owned = SN.data.articles.filter((a) => {
      if (SN.apiMode && a.statusKey && a.statusKey !== 'published') return false;
      if (a.isOwner) return true;
      if (a.author.kind === 'self') return a.author.id === meId;
      return SN.data.identities.some((i) => (i.id === a.author.id || i.id === a.author.identityId) && i.owner === meId);
    });
    const submitted = SN.store ? SN.store.getCallSubmissions() : [];
    const rows = owned.map((a) => `<label class="call-pick">
      <input type="radio" name="call-article" value="${a.id}"${preselectId === a.id ? ' checked' : ''}>
      <span class="call-pick__body"><strong>${SN.esc(a.title)}</strong><span class="call-pick__meta">${SN.zoneTag(a.zone)}<em>${SN.esc(a.no)}${a.journal ? ' · ' + SN.esc(a.journal) : ''}</em></span></span>
      ${submitted.includes(a.id) ? '<span class="badge badge--pine">已应征</span>' : ''}
    </label>`).join('');
    SN.openModal(`<p class="eyebrow">CALL FOR PAPERS · ${SN.esc(call.season)}</p><h2 style="margin-top:8px">选择稿件应征「${SN.esc(call.theme)}」</h2>
      <p class="m-sub">可以直接从往期稿件中选择一篇，也可以写一篇新稿。应征后文章会进入本期季刊候选池，投稿不会改变文章在文献库中的展示。</p>
      <form class="auth-form" data-call-form>
        ${rows ? `<div class="call-pick-list">${rows}</div>` : SN.empty('你还没有可应征的文章', '先写一篇新稿吧。')}
        <div class="row" style="justify-content:space-between;margin-top:16px"><button class="btn btn--ghost" type="button" data-call-new>写一篇新稿</button><button class="btn btn--accent" type="submit">确认应征</button></div>
      </form>
      <p class="tiny muted" style="margin-top:10px">截稿日期 ${call.deadline ? SN.esc(call.deadline) : '待定'} · 当前已接收 ${call.submitted} 篇稿件审核中</p>`);
    const form = SN.qs('[data-call-form]');
    if (!form) return;
    const newBtn = SN.qs('[data-call-new]');
    if (newBtn) newBtn.addEventListener('click', () => {
      SN.closeModal();
      location.href = 'publish.html?call=2027-spring';
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const checked = form.querySelector('input[name="call-article"]:checked');
      if (!checked) { SN.toast('请先选择一篇稿件，或写一篇新稿'); return; }
      if (SN.store) SN.store.submitCall(checked.value);
      SN.closeModal();
      SN.toast('已应征本期季刊，等待编辑评审');
      SN.qsa('[data-open-call]').forEach((b) => { if (b.dataset.openCall === checked.value) b.textContent = '已应征'; });
    });
  };

  SN.openPeopleModal = function (title, subtitle, peopleIds) {
    const people = (peopleIds && peopleIds.length ? peopleIds.map((id) => SN.person(id)) : SN.allPeople().slice(0, 8)).filter(Boolean);
    SN.openModal('<p class="eyebrow">PEOPLE / 用户</p><h2 style="margin-top:8px">' + title + '</h2><p class="m-sub">' + subtitle + '</p>' +
      '<div class="people-list">' + people.map((p) => {
        const isUser = p.id === SN.auth.currentUserId();
        return '<div class="person-row">' +
          '<a href="profile.html?id=' + encodeURIComponent(p.id) + '" target="_blank" rel="noopener">' + SN.avatar(p.name, p.color || 'c1', 'sm') + '</a>' +
          '<div><h4><a href="profile.html?id=' + encodeURIComponent(p.id) + '" target="_blank" rel="noopener">' + SN.esc(p.name) + '</a></h4><span class="p-handle">@' + SN.esc(p.handle || p.id) + ' · ' + SN.esc(p.role || '读者') + '</span><p class="p-bio">' + SN.esc(p.bio || '') + '</p></div>' +
          '<div class="p-actions">' + (isUser ? '<span class="tiny dim">你自己</span>' : '<button class="btn btn--ghost btn--sm ' + (SN.store && SN.store.isFollowing(p.id) ? 'is-following' : '') + '" type="button" data-follow-person="' + SN.esc(p.id) + '">' + (SN.store && SN.store.isFollowing(p.id) ? '已关注' : '关注') + '</button><a class="btn btn--quiet btn--sm" href="mailbox.html?section=dm&user=' + encodeURIComponent(p.id) + '">私信</a>') + '</div>' +
          '</div>';
      }).join('') + '</div>');
    SN.qsa('[data-follow-person]').forEach((b) => b.addEventListener('click', () => {
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      const id = b.dataset.followPerson;
      const next = SN.store ? SN.store.toggleFollow(id) : !b.classList.contains('is-following');
      b.classList.toggle('is-following', next);
      b.textContent = next ? '已关注' : '关注';
      SN.toast(next ? '已关注，已加入关注列表' : '已取消关注');
    }));
  };

  SN.openReportModal = function (target) {
    const info = target && typeof target === 'object' ? target : { label: target, targetType: null, targetId: null };
    const label = info.label || info.title || '内容';
    SN.openModal('<p class="eyebrow">REPORT / 举报</p><h2 style="margin-top:8px">举报 ' + SN.esc(label) + '</h2><p class="m-sub">请选择举报类型并补充说明。处理结果会通过站内消息通知你。</p>' +
      '<form class="auth-form" data-report-msg><div class="field"><label>举报类型</label><select class="select" name="reasonCode"><option>私信骚扰</option><option>人身攻击 / 辱骂</option><option>垃圾广告</option><option>冒充身份</option><option>违规内容</option><option>分区不符</option><option>转载未声明</option><option>其他</option></select></div><div class="field"><label>补充说明</label><textarea class="textarea" name="reasonText" placeholder="请描述发生了什么，便于管理员核查。" style="min-height:86px"></textarea></div><p class="tiny" data-report-error style="color:var(--accent);margin:0 0 8px"></p><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">提交举报</button></div></form>');
    const form = SN.qs('[data-report-msg]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      const reasonCode = form.querySelector('[name="reasonCode"]')?.value || '其他';
      const reasonText = form.querySelector('[name="reasonText"]')?.value || '';
      if (!SN.apiMode || !info.targetType || !info.targetId) {
        SN.closeModal(); SN.toast('举报已提交，工单已生成'); return;
      }
      try {
        const res = await SN.api.post('/api/reports', { targetType: info.targetType, targetId: info.targetId, reasonCode, reasonText });
        SN.closeModal();
        SN.toast('举报已提交，工单号 ' + (res.reportId || '已生成'));
      } catch (error) {
        const err = form.querySelector('[data-report-error]');
        if (err) err.textContent = error.message || '提交失败';
      }
    });
  };

  SN.openBlockModal = function (target, onConfirm) {
    SN.openModal('<h2>拉黑 ' + SN.esc(target) + '？</h2><p class="m-sub">拉黑后对方不能给你发私信、评论你的文章或向你发起论战。你可以在设置中解除拉黑。</p>' +
      '<div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="button" data-confirm-block>确认拉黑</button></div>');
    const btn = SN.qs('[data-confirm-block]');
    if (btn) btn.addEventListener('click', () => { SN.closeModal(); if (typeof onConfirm === 'function') onConfirm(); });
  };

  SN.toast = function (text) {
    let wrap = SN.qs('.toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'toast-wrap';
      document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    wrap.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 220); }, 2400);
  };

  /* ---------- misc ---------- */
  SN.articleBody = function (a) {
    if (a.body && a.body.length) {
      return a.body.map((b) => {
        if (b.t === 'h2') return '<h2>' + SN.esc(b.x) + '</h2>';
        if (b.t === 'quote') return '<blockquote>' + SN.esc(b.x) + '</blockquote>';
        if (b.t === 'fig') return '<div class="fig">' + b.x + '</div>';
        return '<p>' + SN.esc(b.x) + '</p>';
      }).join('');
    }
    return '';
  };
})();
