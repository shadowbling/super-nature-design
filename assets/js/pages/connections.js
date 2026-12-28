(function () {
  const SN = window.SN;
  const params = new URLSearchParams(location.search);
  const meId = SN.auth.currentUserId();
  let targetId = params.get('id') || meId || '';
  let tab = params.get('tab') === 'following' ? 'following' : 'followers';
  let query = '';
  let followed = new Set(SN.store ? SN.store.getFollows() : []);
  let followersOfMe = new Set();
  let target = null;
  let listUsers = [];
  let listPrivate = false;
  let listError = null;

  window.SN_PAGE = async function () {
    if (!targetId) {
      if (!SN.auth.isLoggedIn()) {
        document.getElementById('main').innerHTML = SN.auth.gate('登录后查看关注与观众', '该页面包含账号相关内容，登录后即可查看和操作。');
        return;
      }
      targetId = meId;
    }
    if (!SN.apiMode) {
      document.getElementById('main').innerHTML = `<section class="page-head"><div class="container"><div class="auth-gate"><div class="auth-gate__mark">SN</div><p class="eyebrow">NETWORK / 关注与观众</p><h1>关注关系需要连接服务器</h1><p>关注列表已迁移到服务端，请通过部署后的网站访问。</p><div class="row" style="justify-content:center;margin-top:18px"><a class="btn btn--accent" href="index.html">返回首页</a></div></div></div></section>`;
      return;
    }
    document.getElementById('main').innerHTML = `<section class="page-head"><div class="container"><p class="eyebrow">NETWORK / 关注与观众</p><h1>正在读取关注关系…</h1><p class="lead" style="margin-top:12px">正在从服务器加载公开的关注列表。</p></div></section>`;
    try {
      const requests = [SN.api.get('/api/users/' + encodeURIComponent(targetId))];
      if (SN.auth.isLoggedIn() && meId) requests.push(SN.api.get('/api/users/' + encodeURIComponent(meId) + '/followers'));
      const results = await Promise.all(requests);
      target = results[0].user;
      if (results[1]) followersOfMe = new Set((results[1].users || []).map((u) => u.id));
      await loadList();
    } catch (error) {
      renderAccessError(error);
      return;
    }
    render();
  };

  function renderAccessError(error) {
    const code = error && error.code;
    const title = code === 'user_not_found' ? '用户不存在' : (code === 'network_error' ? '无法加载关注关系' : '无法查看该主页');
    const desc = code === 'private_profile'
      ? '因为隐私设置，无法查看该主页。'
      : code === 'blocked_profile'
        ? '因为隐私设置，无法查看该主页。'
        : (error && error.message) || '请稍后重试。';
    document.getElementById('main').innerHTML = `<section class="page-head"><div class="container"><div class="auth-gate"><div class="auth-gate__mark">SN</div><p class="eyebrow">PRIVATE / 隐私设置</p><h1>${SN.esc(title)}</h1><p>${SN.esc(desc)}</p><div class="row" style="justify-content:center;margin-top:18px"><a class="btn btn--accent" href="index.html">返回首页</a><a class="btn btn--ghost" href="library.html">浏览文献库</a></div></div></div></section>`;
  }

  async function loadList() {
    listPrivate = false;
    listError = null;
    listUsers = [];
    if (tab === 'following' && targetId !== meId && target && target.privacy && target.privacy.show_following === false) {
      listPrivate = true;
      return;
    }
    try {
      const res = await SN.api.get('/api/users/' + encodeURIComponent(targetId) + '/' + (tab === 'following' ? 'following' : 'followers'));
      listUsers = res.users || [];
    } catch (error) {
      if (error.code === 'private_following') listPrivate = true;
      else listError = error;
    }
  }

  function render() {
    if (!target) return;
    const self = targetId === meId;
    const title = self ? '谁在关注你，<br>你又在关注谁。' : '谁在关注 TA，<br>TA 又在关注谁。';
    const lead = self
      ? '这里可以查看你的关注列表与关注者（观众）。点进任意用户可以看主页、关注或私信。列表为本站注册用户的真实关注记录。'
      : `查看 <a class="text-link" href="profile.html?id=${encodeURIComponent(target.id)}">${SN.esc(target.name)}</a> 的公开关注关系。点进任意用户可以看主页、关注或私信。`;
    const mutualCount = listUsers.filter((p) => p.id !== meId && followed.has(p.id) && followersOfMe.has(p.id)).length;
    const list = listUsers.filter((p) => !query || (p.name + ' ' + (p.handle || '') + ' ' + (p.bio || '')).toLowerCase().includes(query.toLowerCase()));
    const visibleList = listPrivate
      ? `<div class="connections-list">${SN.empty('该用户没有公开关注列表', '对方将关注列表设置为私密，只有本人可以查看。')}</div>`
      : listError
        ? `<div class="connections-list">${SN.empty('关注列表暂时无法读取', SN.esc(listError.message || '请稍后重试。'))}</div>`
        : `<div class="connections-list">${list.length ? list.map((p) => {
          const isFollowing = followed.has(p.id);
          const isMutual = isFollowing && followersOfMe.has(p.id) && p.id !== meId;
          const isMe = p.id === meId;
          return `<div class="person-row">
            <a href="profile.html?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">${SN.avatar(p.name, p.color || 'c1')}</a>
            <div><h4><a href="profile.html?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">${SN.esc(p.name)}</a></h4><span class="p-handle">@${SN.esc(p.handle || p.id)} · ${SN.esc(p.role || '读者')} · ${p.works || 0} 篇</span><p class="p-bio">${SN.esc(p.bio || '')}</p></div>
            <div class="p-actions">
              ${isMe ? '<span class="badge badge--pine">这是你</span>' : `<button class="btn btn--ghost btn--sm ${isFollowing ? 'is-following' : ''} ${isMutual ? 'is-mutual' : ''}" type="button" data-follow-user="${p.id}">${isMutual ? '已互关' : isFollowing ? '已关注' : '关注'}</button><a class="btn btn--quiet btn--sm" href="mailbox.html?section=dm&user=${encodeURIComponent(p.id)}">私信</a>`}
            </div>
          </div>`;
        }).join('') : SN.empty('没有找到用户', query ? '换个关键词搜索。' : '关注关系还是空的。')}</div>`;
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="connections-head">
        <div class="container">
          <p class="eyebrow">NETWORK / 关注与观众</p>
          <h1>${title}</h1>
          <p class="lead" style="margin-top:12px">${lead}</p>
          <div class="stat-grid" style="margin-top:24px;max-width:720px">
            <div class="stat-cell"><b>${SN.num(target.followers || 0)}</b><span>关注者 / 观众</span></div>
            <div class="stat-cell"><b>${SN.num(target.following || 0)}</b><span>正在关注</span></div>
            <div class="stat-cell"><b>${SN.num(mutualCount)}</b><span>互相关注</span></div>
            <div class="stat-cell"><b>${SN.num(listUsers.length)}</b><span>当前列表</span></div>
          </div>
        </div>
      </section>
      <div class="container connections-grid">
        <aside class="connections-side">
          <button class="${tab === 'followers' ? 'is-active' : ''}" type="button" data-tab="followers"><span>${self ? '关注者 / 观众' : 'TA 的关注者'}</span><span class="n">${SN.num(target.followers || 0)}</span></button>
          <button class="${tab === 'following' ? 'is-active' : ''}" type="button" data-tab="following"><span>${self ? '我的关注' : 'TA 的关注'}</span><span class="n">${SN.num(target.following || 0)}</span></button>
          <div class="filter-note" style="margin-top:16px"><b>关于列表</b><br>列表按最近关注时间排序，仅展示本站注册用户。关注者 / 观众总数包含原型阶段导入的历史基数，因此总数可能大于此处列出的注册用户数。</div>
          <div class="filter-note" style="margin-top:10px"><b>隐私设置</b><br>如果用户隐藏主页，将无法进入此页；如果关闭“公开订阅 / 关注列表”，他人无法查看“关注”列表。</div>
        </aside>
        <section class="connections-panel">
          <div class="connections-toolbar">
            <label class="searchbox">${SN.icon('search')}<input id="people-search" value="${SN.esc(query)}" placeholder="搜索昵称、用户名或简介…" aria-label="搜索用户"${listPrivate ? ' disabled' : ''}></label>
            <span class="small muted">${listPrivate ? '未公开' : list.length + ' 位用户'}</span>
          </div>
          ${visibleList}
        </section>
      </div>`;

    SN.qsa('[data-tab]').forEach((b) => b.addEventListener('click', async () => {
      tab = b.dataset.tab;
      history.replaceState(null, '', 'connections.html?tab=' + tab + '&id=' + encodeURIComponent(targetId));
      await loadList();
      render();
    }));
    SN.qsa('[data-follow-user]').forEach((b) => b.addEventListener('click', () => {
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      const id = b.dataset.followUser;
      const next = SN.store ? SN.store.toggleFollow(id) : !followed.has(id);
      followed = new Set(SN.store ? SN.store.getFollows() : (next ? [...followed, id] : [...followed].filter((x) => x !== id)));
      render();
      SN.toast(followed.has(id) ? (followed.has(id) && followersOfMe.has(id) ? '已互关' : '已关注') : '已取消关注');
    }));
    const search = document.getElementById('people-search');
    if (search) {
      search.addEventListener('input', () => {
        query = search.value;
        const pos = search.selectionStart;
        render();
        const next = document.getElementById('people-search');
        if (next) { next.focus(); next.setSelectionRange(pos, pos); }
      });
    }
  }
})();
