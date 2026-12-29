(function () {
  const SN = window.SN;
  const d = SN.data;
  const PAGE_SIZE = 8;
  const params = new URLSearchParams(location.search);
  let view = ['all', 'latest', 'hot', 'mine'].includes(params.get('view')) ? params.get('view') : 'all';
  let page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);

  function syncUrl() {
    const u = new URL(location.href);
    if (view !== 'all') u.searchParams.set('view', view);
    else u.searchParams.delete('view');
    if (page > 1) u.searchParams.set('page', page);
    else u.searchParams.delete('page');
    history.replaceState(null, '', u.toString());
  }

  function withinDays(value, days) {
    if (!value) return false;
    const time = new Date(value).getTime();
    return Number.isFinite(time) && Date.now() - time <= days * 86400000;
  }

  function sortedDebates() {
    const all = (d.articles || []).filter((a) => a.zone === 'D' && a.statusKey === 'published' && !SN.articleBlocked(a));
    const meId = SN.auth.currentUserId();
    let list = all.slice();
    if (view === 'mine') {
      if (!meId) return { all, list: [], needsLogin: true };
      list = list.filter((a) => a.isOwner || a.ownerUserId === meId);
    }
    if (view === 'latest') list.sort((a, b) => String(b.updatedAt || b.date).localeCompare(String(a.updatedAt || a.date)));
    else if (view === 'hot') list.sort((a, b) => (Number(b.up) + Number(b.comments)) - (Number(a.up) + Number(a.comments)));
    else list.sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date)));
    return { all, list, needsLogin: false };
  }

  function render() {
    const { all, list, needsLogin } = sortedDebates();
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    page = Math.min(Math.max(1, page), totalPages);
    const pageRows = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const weekNew = all.filter((a) => withinDays(a.createdAt || a.publishedAt, 7)).length;
    const withReplies = all.filter((a) => Number(a.comments) > 0).length;
    const repliedPct = all.length ? Math.round(withReplies / all.length * 100) : 0;
    const tabs = [
      ['all', '全部论战'], ['latest', '最新回应'], ['hot', '最热'], ['mine', '我参与的']
    ];
    const sortLabel = view === 'latest' ? '按最新回应' : view === 'hot' ? '按热度' : view === 'mine' ? '我参与的论战' : '按发布时间';
    const hot = all.slice().sort((a, b) => (Number(b.up) + Number(b.comments)) - (Number(a.up) + Number(a.comments))).slice(0, 4);
    const cards = pageRows.map((a) => {
      const target = a.debateTarget ? SN.article(a.debateTarget) : null;
      const targetHtml = a.debateTarget
        ? (target
          ? `<a href="${SN.articleHref(target)}" target="_blank" rel="noopener" style="color:var(--ink-3)">${SN.esc(target.no)} · ${SN.esc(target.title)}</a>`
          : `<span class="relation-dead"><span class="mini-no">${SN.esc(a.debateTarget)}</span>目标已消失</span>`)
        : '<span class="tiny muted">未填写论战目标</span>';
      return `
        <div class="debate-thread">
          <div class="debate-thread__rail"><span></span></div>
          <div>
            <div class="debate-card">
              <div class="debate-card__head">${SN.zoneTag('D')}<span>${SN.date(a.date)}</span><span>·</span><span>${Number(a.comments) || 0} 条回应</span><span>·</span><span>${Number(a.up) || 0} 赞</span></div>
              <h3><a href="${SN.articleHref(a)}" target="_blank" rel="noopener">${SN.esc(a.title)}</a></h3>
              <p>${SN.esc(a.abstract)}</p>
              <div class="debate-card__foot"><a class="text-link" href="${SN.authorHref(a.author)}" target="_blank" rel="noopener">${SN.avatar(a.author.name, a.author.color, 'sm')} ${SN.esc(a.author.name)} · ${a.author.kind === 'virtual' ? '虚拟身份' : '本尊'}</a><span>${SN.icon('heart')} ${Number(a.up) || 0}</span><span>${SN.icon('comment')} ${Number(a.comments) || 0}</span></div>
            </div>
            <div class="debate-card debate-reply" style="background:var(--surface-2)">
              <div class="debate-card__head"><span class="tiny mono dim">回应</span>${targetHtml}</div>
              ${target ? `<p style="font-size:11.5px">目标作者：${SN.esc(target.author.name)}（${target.author.kind === 'virtual' ? '虚拟身份' : '本尊'}）· 身份类别：${target.author.kind === a.author.kind ? '一致' : '需核对'}</p>` : ''}
            </div>
          </div>
        </div>`;
    }).join('');

    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="container debate-hero">
        <div>
          <p class="eyebrow">DEBATE HALL / 论战大厅</p>
          <h1>为一条设定，<br>认真吵一架。</h1>
          <p>对站内任何一篇文章，都可以写一篇 @ 作者的论战。反驳时所用身份类别必须与目标文章作者一致：只有本尊能反驳本尊，只有虚拟身份能反驳虚拟身份。</p>
          <div class="row" style="margin-top:22px"><a class="btn btn--accent" href="publish.html?mode=debate">${SN.icon('flag')}发起论战</a><a class="btn btn--ghost" href="about.html#debate">论战规则</a></div>
        </div>
        <div class="debate-stats"><div><b>${SN.num(all.length)}</b><span>场论战</span></div><div><b>${SN.num(weekNew)}</b><span>近 7 天新增</span></div><div><b>${repliedPct}%</b><span>收到回应</span></div></div>
      </section>
      <div class="container channel-layout" style="padding-top:26px">
        <div>
          <div class="row-between" style="padding:14px 0;border-bottom:1px solid var(--rule)">
            <div class="tabs" style="border-bottom:0">${tabs.map(([key, label]) => `<button class="tab${view === key ? ' is-active' : ''}" type="button" data-debate-view="${key}">${label}</button>`).join('')}</div>
            <span class="small muted">${sortLabel}</span>
          </div>
          ${needsLogin ? `<div class="empty"><b>登录后查看你参与的论战</b><span>发表论战或撰写回应后，会在这里汇总。</span><button class="btn btn--accent" type="button" data-open-login style="margin-top:12px">登录 / 注册</button></div>` : cards || SN.empty('还没有相关论战', '换一个筛选条件，或发起第一场论战。')}
          ${!needsLogin && totalPages > 1 ? SN.pagination(list.length, page, totalPages) : ''}
        </div>
        <aside class="home-side">
          <div class="panel">
            <div class="side-title"><h3>论战规则</h3><span>RULES</span></div>
            <div class="data-list"><div class="data-row"><dt>发起方式</dt><dd>只输入目标文章编号</dd></div><div class="data-row"><dt>身份匹配</dt><dd>本尊对本尊，虚拟对虚拟</dd></div><div class="data-row"><dt>目标消失</dt><dd>编号变灰，标注“目标已消失”</dd></div><div class="data-row"><dt>回应</dt><dd>可继续 @ 回应对手</dd></div></div>
            <a class="text-link" style="margin-top:12px" href="about.html#debate">完整规则 ${SN.icon('arrow')}</a>
          </div>
          <div class="panel">
            <div class="side-title"><h3>最受关注</h3><span>HOT</span></div>
            ${hot.length ? hot.map((a, i) => `<a style="display:flex;gap:9px;padding:10px 0;border-bottom:1px solid var(--rule)" href="${SN.articleHref(a)}" target="_blank" rel="noopener"><span class="mono tiny dim">${String(i + 1).padStart(2, '0')}</span><span style="font-size:11px;line-height:1.6">${SN.esc(a.title)}</span></a>`).join('') : '<p class="small muted">暂无</p>'}
          </div>
          <div class="quote-block"><p>“驳斥一个观点，不等于驳斥一个人。请把火力对准论证。”</p><cite>—— 论战大厅守则 · 第一条</cite></div>
        </aside>
      </div>`;

    SN.qsa('[data-debate-view]').forEach((button) => button.addEventListener('click', () => {
      view = button.dataset.debateView;
      page = 1;
      syncUrl();
      render();
      const target = document.querySelector('.channel-layout');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
    SN.bindPagination((nextPage) => {
      if (nextPage < 1 || nextPage === page) return;
      page = nextPage;
      syncUrl();
      render();
      const target = document.querySelector('.channel-layout');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  window.SN_PAGE = render;
})();
