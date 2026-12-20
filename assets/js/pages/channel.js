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
            <div class="head-side"><a class="btn btn--accent" href="publish.html">${SN.icon('plus')}发帖</a></div>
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
  };
})();
