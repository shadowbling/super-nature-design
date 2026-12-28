(function () {
  const SN = window.SN;
  const d = SN.data;

  window.SN_PAGE = function () {
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head">
        <div class="container">
          <div class="head-row">
            <div><p class="eyebrow">CHANNEL / 频道</p><h1 class="page-title">先随便聊聊，再写成文献。</h1><p class="lead" style="margin-top:12px">这里放那些篇幅太小、还算不上文章的内容：吐槽、求助、灵感、失败设定，或者一句还没想清楚的暴论。</p></div>
            <div class="head-side"><button class="btn btn--accent" type="button" data-compose-post>${SN.icon('plus')}发帖</button></div>
          </div>
        </div>
      </section>
      <div class="container channel-layout">
        <div>
          <div class="row-between" style="padding:16px 0;border-bottom:1px solid var(--rule)">
            <div class="tabs" style="border-bottom:0"><button class="tab is-active">全部</button><button class="tab">求助</button><button class="tab">分享</button><button class="tab">吐槽</button><button class="tab">失败设定</button></div>
            <span class="small muted">按最新回复</span>
          </div>
          <div>${d.posts.map((p, i) => `
            <article class="post-card">
              ${SN.avatar(p.author.name, p.author.color)}
              <div class="post-card__body">
                <div class="post-card__head"><a href="profile.html" style="color:var(--ink-2)">${SN.esc(p.author.name)}</a><span>·</span><span>${p.date}</span>${i === 0 ? '<span class="badge badge--gold">讨论热帖</span>' : ''}</div>
                <h3><a href="channel-post.html?id=${p.id}" target="_blank" rel="noopener">${SN.esc(p.title)}</a></h3>
                <p>${SN.esc(p.excerpt)}</p>
                <div class="post-card__foot"><span>${SN.icon('eye')} ${p.views}</span><span>${SN.icon('comment')} ${p.comments}</span><span>${SN.icon('heart')} ${p.likes}</span>${p.linked ? `<span>关联 ${SN.esc(SN.article(p.linked).no)}</span>` : ''}</div>
              </div>
              <div class="post-card__num">#${String(i + 1).padStart(2, '0')}</div>
            </article>`).join('')}</div>
          ${SN.pagination(128, 1, 8)}
        </div>
        <aside class="home-side">
          <div class="panel">
            <div class="side-title"><h3>频道规则</h3><span>RULES</span></div>
            <p class="small muted" style="line-height:1.85">可以短，可以不严谨，但要具体。求助请说明你已经试过什么；吐槽请对准问题，不要对准人。</p>
            <div class="data-list" style="margin-top:10px"><div class="data-row"><dt>发帖</dt><dd>不限身份</dd></div><div class="data-row"><dt>关联文章</dt><dd>可选，最多 1 篇</dd></div><div class="data-row"><dt>举报</dt><dd>24 小时内处理</dd></div></div>
          </div>
          <div class="panel">
            <div class="side-title"><h3>本周话题</h3><span>TRENDING</span></div>
            ${['# 设定集是不是写得太多了', '# 没有森林怎么做弓', '# 你最想删掉的旧设定', '# 论战礼仪'].map((t, i) => `<a class="row-between" style="padding:8px 0;border-bottom:1px solid var(--rule);font-size:11px" href="search.html?q=${encodeURIComponent(t.slice(2))}"><span>${t}</span><span class="tiny dim">${[42, 31, 27, 18][i]}</span></a>`).join('')}
          </div>
          <div class="panel">
            <div class="side-title"><h3>活跃作者</h3><span>ACTIVE</span></div>
            ${d.users ? Object.values(d.users).slice(0, 4).map((u) => `<a class="row" style="padding:7px 0;gap:8px" href="profile.html">${SN.avatar(u.name, u.color, 'sm')}<span style="flex:1;font-size:11px">${SN.esc(u.name)}</span><span class="tiny dim">${u.works} 篇</span></a>`).join('') : ''}
          </div>
        </aside>
      </div>`;

    SN.qsa('.tab').forEach((tab) => tab.addEventListener('click', () => {
      SN.qsa('.tab').forEach((t) => t.classList.remove('is-active'));
      tab.classList.add('is-active');
      SN.toast('已切换到「' + tab.textContent + '」（演示）');
    }));
    SN.qsa('[data-compose-post]').forEach((b) => b.addEventListener('click', openComposer));
  };

  function openComposer() {
    if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
    const me = SN.auth.user();
    const identities = (d.identities || []).filter((i) => i.owner === (me ? me.id : '') || i.owner === (me ? me.userId : ''));
    const owned = (d.articles || []).filter((a) => a.isOwner || (me && a.ownerUserId === me.id));
    const identityOptions = identities.map((i) => `<option value="${SN.esc(i.id)}">${SN.esc(i.name)}${i.kind === 'self' ? '（本尊）' : '（虚拟身份）'}</option>`).join('');
    const articleOptions = owned.map((a) => `<option value="${SN.esc(a.id)}">${SN.esc(a.no)} · ${SN.esc(a.title)}</option>`).join('');
    SN.openModal(`<p class="eyebrow">NEW POST</p><h2 style="margin-top:8px">发一条频道帖子</h2>
      <p class="m-sub">频道适合短想法、求助、灵感、吐槽和失败设定；超过篇幅后再写成文章。</p>
      <form class="auth-form" data-channel-form>
        <div class="form-grid">
          <div class="field"><label>发帖身份</label><select class="select" id="channel-identity">${identityOptions || '<option value="">本尊身份</option>'}</select></div>
          <div class="field"><label>关联文章（可选）</label><select class="select" id="channel-linked"><option value="">不关联文章</option>${articleOptions}</select></div>
        </div>
        <div class="field"><label>标题</label><input class="input" id="channel-title" placeholder="一句话说清楚你想聊什么" required></div>
        <div class="field"><label>正文</label><textarea class="textarea" id="channel-content" style="min-height:120px" placeholder="空行分段；可以短，但要具体。" required></textarea></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">发布帖子</button></div>
      </form>`);
    const form = SN.qs('[data-channel-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = (document.getElementById('channel-title').value || '').trim();
      const content = (document.getElementById('channel-content').value || '').trim();
      if (title.length < 4) { SN.toast('标题至少需要 4 个字'); return; }
      if (!content) { SN.toast('请填写帖子正文'); return; }
      if (!SN.apiMode) { SN.closeModal(); SN.toast('频道发帖需要连接后端'); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const res = await SN.api.post('/api/posts', {
          title, content,
          identityId: document.getElementById('channel-identity').value || undefined,
          linkedArticleId: document.getElementById('channel-linked').value || undefined
        });
        SN.closeModal();
        SN.toast('帖子已发布');
        if (res.post && res.post.id) setTimeout(() => { location.href = 'channel-post.html?id=' + encodeURIComponent(res.post.id); }, 250);
        else setTimeout(() => location.reload(), 300);
      } catch (error) { btn.disabled = false; SN.toast(error.message || '发帖失败'); }
    });
  }
})();
