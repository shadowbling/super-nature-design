(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const meId = SN.auth.currentUserId();
  const targetId = params.get('id') || meId || 'u10086';
  const isSelf = !!meId && targetId === meId;
  let user = SN.person(targetId) || d.users[targetId] || d.users[meId] || d.users.u10086;
  let accessFollowing = null;
  let accessBlocked = null;
  let favoriteArticles = [];
  let activity = [];
  let favoritesAccess = isSelf ? 'loading' : 'private';
  let favoritesError = '';

  const themes = ['forest', 'vermilion', 'indigo', 'gold', 'violet'];
  const patterns = ['grid', 'ridge', 'stars'];
  const appearance = (user && user.appearance) || {};
  let theme = appearance.theme || (isSelf ? readPref('sn_profile_theme', 'forest') : themes[hash(user.id) % themes.length]);
  let pattern = appearance.pattern || (isSelf ? readPref('sn_profile_pattern', 'grid') : 'grid');
  let tab = 'articles';

  function readPref(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v || fallback;
    } catch (e) { return fallback; }
  }

  function hash(s) {
    let n = 0;
    for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) % 997;
    return n;
  }

  function worksFor(user) {
    const list = d.articles.filter((a) => {
      if (a.ownerUserId) return a.ownerUserId === user.id;
      return a.author && a.author.name === user.name;
    });
    return isSelf ? list : list.filter((a) => a.status !== '待审核' && a.status !== '已退回' && a.status !== '已隐藏' && a.status !== '已撤回');
  }

  function quoteFor(user) {
    const first = String(user.bio || '').split('。')[0];
    return first ? first + '。' : '把设定写成可以被引用的文献。';
  }

  function badgesFor(user) {
    const badges = [];
    const role = user.role || '读者';
    if (role !== '读者') badges.push([role, role.includes('管理员') ? 'gold' : 'pine']);
    for (const title of (user.titles || []).slice(0, 3)) badges.push([title, '']);
    if (!badges.length) badges.push([role, '']);
    return badges;
  }

  function fallbackActivity(works) {
    const items = [];
    for (const article of works) {
      if (article.date) items.push({
        text: '发表《' + article.title + '》', time: SN.date(article.date), href: SN.articleHref(article), at: article.date
      });
      if (article.status === '待审核') items.push({
        text: '投稿《' + article.title + '》', time: SN.date(article.updatedAt || article.date), href: SN.articleHref(article), at: article.updatedAt || article.date
      });
      if (article.status === '已退回') items.push({
        text: '《' + article.title + '》被退回修改', time: SN.date(article.reviewedAt || article.date), href: SN.articleHref(article), at: article.reviewedAt || article.date
      });
    }
    return items.sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, 8);
  }

  window.SN_PAGE = async function () {
    if (isSelf && !SN.auth.isLoggedIn()) { document.getElementById('main').innerHTML = SN.auth.gate('登录后查看个人主页', '个人主页包含你的资料、身份、收藏与私信入口，登录后即可查看。'); return; }
    if (SN.apiMode) {
      try {
        const res = await SN.api.get('/api/users/' + encodeURIComponent(targetId));
        if (res.user) user = res.user;
        activity = Array.isArray(res.activity) ? res.activity : [];
        accessFollowing = !!res.following;
        accessBlocked = !!res.blocked;
      } catch (error) {
        renderAccessError(error);
        return;
      }
      try {
        const fav = await SN.api.get('/api/users/' + encodeURIComponent(targetId) + '/favorites');
        favoriteArticles = fav.articles || [];
        favoritesAccess = 'public';
      } catch (error) {
        favoriteArticles = [];
        favoritesAccess = error && error.code === 'private_favorites' ? 'private' : 'error';
        favoritesError = (error && error.message) || '请稍后重试。';
      }
    } else {
      favoriteArticles = isSelf && SN.store ? SN.store.getFavorites().map((id) => SN.article(id)).filter(Boolean) : [];
      favoritesAccess = isSelf ? 'public' : 'private';
    }
    if (!SN.apiMode) activity = fallbackActivity(worksFor(user));
    render();
  };

  function renderAccessError(error) {
    const code = error && error.code;
    const title = code === 'user_not_found' ? '用户不存在' : (code === 'network_error' ? '无法加载主页' : '无法查看该主页');
    const desc = code === 'private_profile'
      ? '因为隐私设置，无法查看该主页。'
      : code === 'blocked_profile'
        ? '因为隐私设置，无法查看该主页。'
        : (error && error.message) || '请稍后重试。';
    document.getElementById('main').innerHTML = `<section class="page-head"><div class="container"><div class="auth-gate"><div class="auth-gate__mark">SN</div><p class="eyebrow">PRIVATE / 隐私设置</p><h1>${SN.esc(title)}</h1><p>${SN.esc(desc)}</p><div class="row" style="justify-content:center;margin-top:18px"><a class="btn btn--accent" href="index.html">返回首页</a><a class="btn btn--ghost" href="library.html">浏览文献库</a></div></div></div></section>`;
  }

  function render() {
    const works = worksFor(user);
    const ids = d.identities.filter((i) => i.owner === user.id);
    const fallback = d.users.palala;
    const worksCount = user.works != null ? user.works : works.length;
    const followers = user.followers || 0;
    const following = user.following || 0;
    const likes = works.reduce((s, a) => s + (SN.store ? SN.store.stats(a).up : a.up), 0);
    const isFollowing = !isSelf && (accessFollowing != null ? accessFollowing : (SN.store ? SN.store.isFollowing(user.id) : false));
    const isBlocked = !isSelf && (accessBlocked != null ? accessBlocked : (SN.store ? SN.store.isBlocked(user.id) : false));

    const main = document.getElementById('main');
    main.innerHTML = `
      <div class="container">
        <div class="profile-banner theme-${theme} pattern-${pattern}" id="profile-banner">
          <span class="pb-mark">SN</span>
          <div class="pb-copy"><span>PERSONAL ARCHIVE / 个人档案</span><strong>${SN.esc(user.name)}</strong><em>“${SN.esc(quoteFor(user))}”</em></div>
          <span class="pb-no">${isSelf ? 'NO. 001086' : 'NO. ' + String(hash(user.id) % 900 + 100).padStart(3, '0')}</span>
          ${isSelf ? `<button class="pb-edit" type="button" data-decor>${SN.icon('edit')}编辑装饰</button>` : ''}
        </div>

        <div class="profile-head">
          ${SN.avatar(user.name, user.color, 'xl')}
          <div>
            <div class="p-name"><h1>${SN.esc(user.name)}</h1><span class="small muted">@${SN.esc(user.handle || user.id)}</span></div>
            <div class="p-badges">${badgesFor(user).map((b) => `<span class="profile-badge ${b[1]}">${SN.esc(b[0])}</span>`).join('')}</div>
            <p class="p-bio">${SN.esc(user.bio)}</p>
            <div class="p-meta">
              <span>${user.joined || '2024-03-18'} 加入</span>
              <span>${worksCount} 篇作品</span>
              <a href="connections.html?tab=followers&id=${encodeURIComponent(user.id)}">${SN.num(followers)} 关注者 / 观众</a>
              <a href="connections.html?tab=following&id=${encodeURIComponent(user.id)}">关注 ${following}</a>
            </div>
          </div>
          <div class="p-actions">
            ${isSelf
              ? `<a class="btn btn--ghost" href="settings.html">${SN.icon('settings')}编辑资料</a><a class="btn btn--ghost" href="manuscripts.html">${SN.icon('file')}我的稿件</a><a class="btn" href="publish.html">${SN.icon('plus')}投稿</a>`
              : `<button class="btn ${isFollowing ? 'is-on' : ''}" type="button" data-follow>${isFollowing ? '已关注' : '关注'}</button><a class="btn btn--ghost" href="mailbox.html?section=dm&user=${encodeURIComponent(user.id)}">${SN.icon('message')}私信</a><button class="btn btn--quiet" type="button" data-block ${isBlocked ? 'disabled' : ''} style="color:var(--danger)">${isBlocked ? '已拉黑' : '拉黑'}</button>`}
          </div>
        </div>

        <div class="stat-grid" style="margin-top:22px">
          <a class="stat-cell is-link" href="#profile-body"><b>${worksCount}</b><span>篇文献</span></a>
          <button class="stat-cell is-link" type="button" data-jump-tab="identities"><b>${ids.length}</b><span>个身份</span></button>
          <a class="stat-cell is-link" href="connections.html?tab=followers&id=${encodeURIComponent(user.id)}"><b>${SN.num(followers)}</b><span>关注者 / 观众</span></a>
          <div class="stat-cell"><b>${SN.num(likes)}</b><span>累计获赞</span></div>
        </div>

        <div class="profile-grid">
          <div>
            <div class="tabs profile-tabs">
              <button class="tab ${tab === 'articles' ? 'is-active' : ''}" data-tab="articles">文章 <span class="tiny dim">${works.length}</span></button>
              <button class="tab ${tab === 'identities' ? 'is-active' : ''}" data-tab="identities">身份 <span class="tiny dim">${ids.length}</span></button>
              <button class="tab ${tab === 'about' ? 'is-active' : ''}" data-tab="about">关于</button>
              ${isSelf || favoritesAccess === 'public' ? `<button class="tab ${tab === 'saved' ? 'is-active' : ''}" data-tab="saved">收藏 <span class="tiny dim">${favoriteArticles.length}</span></button>` : ''}
            </div>
            <div id="profile-body" style="margin-top:8px">${body(works, ids)}</div>
          </div>
          <aside class="profile-side">
            <div class="panel">
              <div class="side-title"><h3>身份</h3>${isSelf ? '<a class="text-link" href="identities.html">管理 ' + SN.icon('arrow') + '</a>' : '<span>IDENTITIES</span>'}</div>
              ${ids.length ? ids.slice(0, 3).map((i) => `<a class="identity-card" style="margin-bottom:8px" href="identity.html?id=${i.id}" target="_blank" rel="noopener"><div class="identity-card__head">${SN.avatar(i.name, i.color, 'sm')}<div><h4>${SN.esc(i.name)}</h4><span>${i.kind === 'virtual' ? 'VIRTUAL' : 'SELF'} · ${i.role}</span></div><span class="identity-card__arrow">${SN.icon('arrow')}</span></div></a>`).join('') : '<p class="small muted">这个用户还没有公开身份。</p>'}
            </div>
            <div class="panel">
              <div class="side-title"><h3>最近动态</h3><span>ACTIVITY</span></div>
              ${activity.length
                ? activity.map((a) => {
                  const href = a.href || '#profile-body';
                  return `<a class="activity-link" href="${href}"${href.startsWith('journals.html') || href.startsWith('#') ? '' : ' target="_blank" rel="noopener"'}><p>${SN.esc(a.text)}</p><span>${SN.esc(a.time || '')}</span></a>`;
                }).join('')
                : '<p class="small muted" style="margin:8px 0 0">还没有动态</p>'}
            </div>
            ${user.bio ? `<div class="quote-block"><p>“${SN.esc(quoteFor(user))}”</p><cite>—— ${SN.esc(user.name)}</cite></div>` : ''}
          </aside>
        </div>
      </div>`;

    SN.qsa('[data-tab]').forEach((btn) => btn.addEventListener('click', () => { tab = btn.dataset.tab; render(); }));
    SN.qsa('[data-jump-tab]').forEach((btn) => btn.addEventListener('click', () => { tab = btn.dataset.jumpTab; render(); }));
    SN.qsa('[data-follow]').forEach((b) => b.addEventListener('click', () => {
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      const next = SN.store ? SN.store.toggleFollow(user.id) : !b.classList.contains('is-on');
      accessFollowing = next;
      b.textContent = next ? '已关注' : '关注';
      b.classList.toggle('is-on', next);
      SN.toast(next ? '已关注，已加入关注列表' : '已取消关注');
    }));
    SN.qsa('[data-block]').forEach((b) => b.addEventListener('click', () => {
      SN.openBlockModal(user.name, () => {
        if (SN.store) SN.store.toggleBlock(user.id);
        accessBlocked = true;
        b.textContent = '已拉黑';
        b.disabled = true;
        SN.toast('已拉黑 ' + user.name);
      });
    }));
    SN.qsa('[data-decor]').forEach((b) => b.addEventListener('click', openDecor));
  }

  function body(works, ids) {
    if (tab === 'identities') {
      return `<div class="identity-list" style="margin-top:12px">${ids.map((i) => `<div class="identity-row">${SN.avatar(i.name, i.color)}<div><h3>${SN.esc(i.name)}</h3><p>${SN.esc(i.desc)}</p></div><div class="meta"><span class="badge ${i.kind === 'virtual' ? 'badge--ink' : 'badge--pine'}">${i.kind === 'virtual' ? '虚拟身份' : '本尊'}</span><span>${i.works} 篇</span></div><div class="act"><a class="text-link" href="identity.html?id=${i.id}" target="_blank" rel="noopener">查看作品 ${SN.icon('arrow')}</a></div></div>`).join('')}</div>`;
    }
    if (tab === 'about') {
      const virtuals = ids.filter((i) => i.kind === 'virtual').length;
      const selfIdentities = ids.filter((i) => i.kind !== 'virtual').length;
      const published = works.filter((a) => a.statusKey
        ? a.statusKey === 'published'
        : !['待审核', '已退回', '已隐藏', '已撤回', '已删除', '草稿'].includes(a.status));
      const zoneCounts = {};
      for (const article of published) zoneCounts[article.zone] = (zoneCounts[article.zone] || 0) + 1;
      const topZones = Object.entries(zoneCounts).sort((a, b) => b[1] - a[1]).slice(0, 2)
        .map(([zone]) => `${SN.zone(zone).key} 区 · ${SN.zone(zone).name}`);
      const journalCount = published.filter((article) => article.journal).length;
      const identityText = ids.length
        ? `${selfIdentities ? '本尊' : ''}${selfIdentities && virtuals ? ' + ' : ''}${virtuals ? virtuals + ' 个虚拟身份' : ''}`
        : '暂无公开身份';
      return `<div class="panel" style="margin-top:12px"><h3 style="font-size:17px;margin-bottom:10px">关于 ${SN.esc(user.name)}</h3><p class="small" style="line-height:1.9;color:var(--ink-2)">${SN.esc(user.bio || '这个用户还没有填写简介。')}</p><dl class="data-list" style="margin-top:16px"><div class="data-row"><dt>加入时间</dt><dd>${SN.esc(user.joined || '—')}</dd></div><div class="data-row"><dt>主要分区</dt><dd>${SN.esc(topZones.length ? topZones.join(' / ') : '暂无公开文章')}</dd></div><div class="data-row"><dt>身份</dt><dd>${SN.esc(identityText)}</dd></div><div class="data-row"><dt>季刊收录</dt><dd>${journalCount ? journalCount + ' 次' : '—'}</dd></div></dl></div>`;
    }
    if (tab === 'saved') {
      if (favoritesAccess === 'error') return `<div class="article-list" style="margin-top:12px">${SN.empty('收藏夹暂时无法读取', SN.esc(favoritesError || '请稍后重试。'))}</div>`;
      if (favoritesAccess === 'private') return `<div class="article-list" style="margin-top:12px">${SN.empty('收藏夹未公开', '该用户没有公开收藏夹。')}</div>`;
      return `<div class="article-list" style="margin-top:12px">${favoriteArticles.length ? favoriteArticles.map((a, i) => SN.articleRow(a, i + 1)).join('') : SN.empty('还没有收藏文章', '在文章阅读页点击“收藏”，文章会出现在这里。')}</div>`;
    }
    return `<div class="article-list" style="margin-top:12px">${works.slice(0, 6).map((a, i) => SN.articleRow(a, i + 1)).join('') || SN.empty('还没有发表文章', '通过审核的文章会显示在这里。')}</div>`;
  }

  function openDecor() {
    SN.openModal(`<p class="eyebrow">DECORATION / 主页装饰</p><h2 style="margin-top:8px">给主页换一套气质</h2><p class="m-sub">选择封面主题与纹理。装饰只影响你的主页封面，不影响文章与身份。</p>
      <div class="decor-section"><h3>封面主题</h3><div class="decor-swatches">
        ${[['forest', '松墨'], ['vermilion', '朱砂'], ['indigo', '靛青'], ['gold', '赭金'], ['violet', '紫檀']].map((t) => `<button class="decor-swatch ${t[0]} ${theme === t[0] ? 'is-active' : ''}" type="button" data-decor-theme="${t[0]}"><span>${t[1]}</span></button>`).join('')}
      </div></div>
      <div class="decor-section"><h3>封面纹理</h3><div class="decor-patterns">
        ${[['grid', '档案格线'], ['ridge', '山形'], ['stars', '星图']].map((p) => `<button class="decor-pattern ${pattern === p[0] ? 'is-active' : ''}" type="button" data-decor-pattern="${p[0]}">${p[1]}</button>`).join('')}
      </div></div>
      <div class="row" style="justify-content:flex-end;margin-top:22px"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="button" data-decor-save>保存装饰</button></div>`);

    let nextTheme = theme;
    let nextPattern = pattern;
    const preview = document.getElementById('profile-banner');
    const apply = () => {
      if (preview) preview.className = 'profile-banner theme-' + nextTheme + ' pattern-' + nextPattern;
    };
    SN.qsa('[data-decor-theme]').forEach((b) => b.addEventListener('click', () => {
      nextTheme = b.dataset.decorTheme;
      SN.qsa('[data-decor-theme]').forEach((x) => x.classList.toggle('is-active', x === b));
      apply();
    }));
    SN.qsa('[data-decor-pattern]').forEach((b) => b.addEventListener('click', () => {
      nextPattern = b.dataset.decorPattern;
      SN.qsa('[data-decor-pattern]').forEach((x) => x.classList.toggle('is-active', x === b));
      apply();
    }));
    const save = SN.qs('[data-decor-save]');
    if (save) save.addEventListener('click', async () => {
      if (SN.apiMode) {
        save.disabled = true;
        try {
          const res = await SN.api.patch('/api/me', { appearance: { theme: nextTheme, pattern: nextPattern } });
          const savedUser = res.user || {};
          theme = nextTheme;
          pattern = nextPattern;
          user.appearance = savedUser.appearance || { theme: nextTheme, pattern: nextPattern };
          if (SN.session && SN.session.user) Object.assign(SN.session.user, savedUser);
          if (SN.data.users && SN.data.users[user.id]) Object.assign(SN.data.users[user.id], { appearance: user.appearance });
          SN.closeModal();
          render();
          SN.toast('主页装饰已保存');
        } catch (error) {
          save.disabled = false;
          SN.toast(error.message || '保存失败');
        }
        return;
      }
      theme = nextTheme;
      pattern = nextPattern;
      try { localStorage.setItem('sn_profile_theme', theme); localStorage.setItem('sn_profile_pattern', pattern); } catch (e) { /* ignore */ }
      SN.closeModal();
      render();
      SN.toast('主页装饰已保存');
    });
  }
})();
