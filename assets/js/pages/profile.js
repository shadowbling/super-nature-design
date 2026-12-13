(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const isSelf = params.get('me') === '1' || !params.get('id');
  const user = isSelf ? d.users.u10086 : (d.users[params.get('id')] || d.users.palala);
  let tab = 'articles';

  window.SN_PAGE = function () {
    render();
  };

  function render() {
    const works = d.articles.filter((a) => a.author.name === user.name && a.status !== '待审核');
    const ids = d.identities.filter((i) => i.owner === user.id);
    const main = document.getElementById('main');
    main.innerHTML = `
      <div class="container">
        <div class="profile-head">
          ${SN.avatar(user.name, user.color, 'xl')}
          <div>
            <div class="p-name"><h1>${SN.esc(user.name)}</h1>${user.role.includes('管理员') ? '<span class="badge badge--gold">管理员</span>' : '<span class="badge badge--ink">作者</span>'}<span class="small muted">@${SN.esc(user.handle)}</span></div>
            <p class="p-bio">${SN.esc(user.bio)}</p>
            <div class="p-meta"><span>${user.joined} 加入</span><span>${user.works} 篇作品</span><span>${SN.num(user.followers)} 关注者</span><span>关注 ${user.following}</span></div>
          </div>
          <div class="p-actions">${isSelf ? `<a class="btn btn--ghost" href="settings.html">${SN.icon('settings')}编辑资料</a><a class="btn" href="publish.html">${SN.icon('plus')}投稿</a>` : `<button class="btn" data-follow>关注</button><a class="btn btn--ghost" href="mailbox.html">${SN.icon('mail')}私信</a>`}</div>
        </div>

        <div class="stat-grid" style="margin-top:22px">
          <div class="stat-cell"><b>${user.works}</b><span>篇文献</span></div>
          <div class="stat-cell"><b>${ids.length}</b><span>个身份</span></div>
          <div class="stat-cell"><b>${SN.num(user.followers)}</b><span>关注者</span></div>
          <div class="stat-cell"><b>${works.reduce((s, a) => s + a.up, 0)}</b><span>累计获赞</span></div>
        </div>

        <div class="profile-grid">
          <div>
            <div class="tabs profile-tabs"><button class="tab ${tab === 'articles' ? 'is-active' : ''}" data-tab="articles">文章 <span class="tiny dim">${works.length}</span></button><button class="tab ${tab === 'identities' ? 'is-active' : ''}" data-tab="identities">身份 <span class="tiny dim">${ids.length}</span></button><button class="tab ${tab === 'about' ? 'is-active' : ''}" data-tab="about">关于</button>${isSelf ? `<button class="tab ${tab === 'saved' ? 'is-active' : ''}" data-tab="saved">收藏</button>` : ''}</div>
            <div id="profile-body" style="margin-top:8px">${body(works, ids)}</div>
          </div>
          <aside class="profile-side">
            <div class="panel"><div class="side-title"><h3>身份</h3><a class="text-link" href="identities.html">管理 ${SN.icon('arrow')}</a></div>${ids.slice(0, 3).map((i) => `<div class="identity-card" style="margin-bottom:8px"><div class="identity-card__head">${SN.avatar(i.name, i.color, 'sm')}<div><h4>${SN.esc(i.name)}</h4><span>${i.kind === 'virtual' ? 'VIRTUAL' : 'SELF'} · ${i.role}</span></div></div></div>`).join('')}</div>
            <div class="panel"><div class="side-title"><h3>最近动态</h3><span>ACTIVITY</span></div>${[
              ['发表了《' + (works[0] ? works[0].title.slice(0, 14) + '…' : '新文章') + '》', '2 小时前'],
              ['评论了 SN-C-20261205-6M4P', '昨天'],
              ['应征 2027 春季刊', '3 天前'],
              ['身份“某位古神”通过审核', '5 天前']
            ].map((a) => `<div style="padding:9px 0;border-bottom:1px solid var(--rule)"><p style="font-size:11px;line-height:1.6">${SN.esc(a[0])}</p><span class="tiny dim">${a[1]}</span></div>`).join('')}</div>
            <div class="quote-block"><p>“写设定的人，最终都要回答一个问题：这个世界凭什么值得被记住。”</p><cite>—— ${SN.esc(user.name)}</cite></div>
          </aside>
        </div>
      </div>`;

    SN.qsa('[data-tab]').forEach((btn) => btn.addEventListener('click', () => {
      tab = btn.dataset.tab;
      render();
    }));
    SN.qsa('[data-follow]').forEach((b) => b.addEventListener('click', () => { b.textContent = '已关注'; b.classList.add('is-on'); SN.toast('已关注'); }));
  }

  function body(works, ids) {
    if (tab === 'identities') {
      return `<div class="identity-list" style="margin-top:12px">${ids.map((i) => `<div class="identity-row">${SN.avatar(i.name, i.color)}<div><h3>${SN.esc(i.name)}</h3><p>${SN.esc(i.desc)}</p></div><div class="meta"><span class="badge ${i.kind === 'virtual' ? 'badge--ink' : 'badge--pine'}">${i.kind === 'virtual' ? '虚拟身份' : '本尊'}</span><span>${i.works} 篇</span></div><div class="act"><a class="text-link" href="profile.html">查看 ${SN.icon('arrow')}</a></div></div>`).join('')}</div>`;
    }
    if (tab === 'about') {
      return `<div class="panel" style="margin-top:12px"><h3 style="font-size:17px;margin-bottom:10px">关于 ${SN.esc(user.name)}</h3><p class="small" style="line-height:1.9;color:var(--ink-2)">${SN.esc(user.bio)}</p><dl class="data-list" style="margin-top:16px"><div class="data-row"><dt>加入时间</dt><dd>${user.joined}</dd></div><div class="data-row"><dt>主要分区</dt><dd>A 区 · 严肃文献 / C 区 · 设定分享</dd></div><div class="data-row"><dt>身份类型</dt><dd>本尊 + 1 个虚拟身份</dd></div><div class="data-row"><dt>季刊收录</dt><dd>3 次</dd></div></dl></div>`;
    }
    if (tab === 'saved') {
      return `<div class="article-list" style="margin-top:12px">${d.articles.slice(4, 8).map((a, i) => SN.articleRow(a, i + 1)).join('')}</div>`;
    }
    return `<div class="article-list" style="margin-top:12px">${works.slice(0, 6).map((a, i) => SN.articleRow(a, i + 1)).join('') || SN.empty('还没有发表文章', '通过审核的文章会显示在这里。')}</div>`;
  }
})();
