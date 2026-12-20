(function () {
  const SN = window.SN;
  const d = SN.data;

  window.SN_PAGE = function () {
    if (!SN.auth.isLoggedIn()) { document.getElementById('main').innerHTML = SN.auth.gate('登录后查看浏览历史', '该页面包含账号相关内容，登录后即可查看和操作。'); return; }
    const groups = [
      { label: '今天 · 2026.12.13', items: [d.articles[0], d.articles[6], d.articles[8]] },
      { label: '昨天 · 2026.12.12', items: [d.articles[3], d.articles[4], d.articles[12]] },
      { label: '更早 · 2026.12.10 之前', items: [d.articles[1], d.articles[7], d.articles[9], d.articles[13]] }
    ];
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head">
        <div class="container">
          <div class="head-row"><div><p class="eyebrow">HISTORY / 浏览历史</p><h1 class="page-title">最近三个月，你读过的。</h1><p class="lead" style="margin-top:10px">共 24 条记录。历史仅自己可见，可随时关闭记录或清空。</p></div><div class="head-side"><a class="btn btn--ghost" href="settings.html">${SN.icon('settings')}隐私设置</a><button class="btn btn--quiet" data-clear>清空历史</button></div></div>
        </div>
      </section>
      <div class="container" style="padding-top:22px">
        <div class="simple-toolbar"><div class="left"><span>按浏览时间倒序</span><span>·</span><span>保留 90 天</span></div><div class="right"><span class="small muted">今天已读 3 篇</span></div></div>
        ${groups.map((g) => `<div class="history-day"><h3>${g.label}</h3><div class="article-list">${g.items.map((a, i) => SN.articleRow(a, i + 1, { compact: true, showNo: false })).join('')}</div></div>`).join('')}
        <div class="row" style="justify-content:center;margin-top:24px"><button class="btn btn--ghost">加载更早记录</button></div>
      </div>`;

    SN.qsa('[data-clear]').forEach((b) => b.addEventListener('click', () => {
      SN.openModal(`<h2>清空浏览历史？</h2><p class="m-sub">清空后无法恢复。你的收藏与阅读进度不会受影响。</p><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" data-close>取消</button><button class="btn btn--accent" data-confirm-clear>确认清空</button></div>`);
    }));
    document.addEventListener('click', (e) => { if (e.target.closest('[data-confirm-clear]')) { SN.closeModal(); SN.toast('浏览历史已清空（演示）'); } });
  };
})();
