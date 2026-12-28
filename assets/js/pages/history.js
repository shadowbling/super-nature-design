(function () {
  const SN = window.SN;
  const d = SN.data;

  function pad(n) { return String(n).padStart(2, '0'); }
  function dayKey(date) {
    const d0 = new Date(date);
    return d0.getFullYear() + '-' + pad(d0.getMonth() + 1) + '-' + pad(d0.getDate());
  }
  function dotDate(date) {
    const d0 = new Date(date);
    return d0.getFullYear() + '.' + pad(d0.getMonth() + 1) + '.' + pad(d0.getDate());
  }
  function groupApiItems(items) {
    const today = new Date();
    const yest = new Date(Date.now() - 86400000);
    const groups = { today: [], yesterday: [], earlier: [] };
    for (const item of items) {
      const article = SN.article(item.articleId);
      if (!article) continue;
      const key = dayKey(item.lastViewedAt);
      const entry = { article, viewedAt: item.lastViewedAt };
      if (key === dayKey(today)) groups.today.push(entry);
      else if (key === dayKey(yest)) groups.yesterday.push(entry);
      else groups.earlier.push(entry);
    }
    return [
      { label: '今天 · ' + dotDate(today), items: groups.today },
      { label: '昨天 · ' + dotDate(yest), items: groups.yesterday },
      { label: '更早', items: groups.earlier }
    ].filter((g) => g.items.length);
  }
  function localGroups() {
    return [
      { label: '今天 · 2026.12.13', items: [d.articles[0], d.articles[6], d.articles[8]].filter(Boolean) },
      { label: '昨天 · 2026.12.12', items: [d.articles[3], d.articles[4], d.articles[12]].filter(Boolean) },
      { label: '更早 · 2026.12.10 之前', items: [d.articles[1], d.articles[7], d.articles[9], d.articles[13]].filter(Boolean) }
    ];
  }

  function pageMarkup(groups, total) {
    const todayCount = groups[0] && groups[0].label.startsWith('今天') ? groups[0].items.length : 0;
    return `
      <section class="page-head">
        <div class="container">
          <div class="head-row"><div><p class="eyebrow">HISTORY / 浏览历史</p><h1 class="page-title">最近三个月，你读过的。</h1><p class="lead" style="margin-top:10px">共 ${total} 条记录。历史仅自己可见，可随时关闭记录或清空。</p></div><div class="head-side"><a class="btn btn--ghost" href="settings.html">${SN.icon('settings')}隐私设置</a><button class="btn btn--quiet" data-clear>清空历史</button></div></div>
        </div>
      </section>
      <div class="container" style="padding-top:22px">
        <div class="simple-toolbar"><div class="left"><span>按浏览时间倒序</span><span>·</span><span>保留 90 天</span></div><div class="right"><span class="small muted">今天已读 ${todayCount} 篇</span></div></div>
        ${groups.length ? groups.map((g) => `<div class="history-day"><h3>${g.label}</h3><div class="article-list">${g.items.map((it, i) => SN.articleRow(it.article || it, i + 1, { compact: true, showNo: false })).join('')}</div></div>`).join('') : SN.empty('还没有浏览记录', '阅读文章后，记录会出现在这里。')}
        <div class="row" style="justify-content:center;margin-top:24px"><button class="btn btn--ghost" disabled>已展示最近记录</button></div>
      </div>`;
  }

  function bindClear() {
    SN.qsa('[data-clear]').forEach((b) => b.addEventListener('click', () => {
      SN.openModal(`<h2>清空浏览历史？</h2><p class="m-sub">清空后无法恢复。你的收藏与阅读进度不会受影响。</p><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" data-close>取消</button><button class="btn btn--accent" data-confirm-clear>确认清空</button></div>`);
      const btn = SN.qs('[data-confirm-clear]');
      if (!btn) return;
      btn.addEventListener('click', async () => {
        if (SN.apiMode) {
          btn.disabled = true;
          try {
            await SN.api.del('/api/history');
            SN.closeModal();
            SN.toast('浏览历史已清空');
            setTimeout(() => location.reload(), 250);
          } catch (error) { btn.disabled = false; SN.toast(error.message || '清空失败'); }
          return;
        }
        SN.closeModal();
        SN.toast('浏览历史已清空（演示）');
      });
    }));
  }

  window.SN_PAGE = function () {
    if (!SN.auth.isLoggedIn()) { document.getElementById('main').innerHTML = SN.auth.gate('登录后查看浏览历史', '该页面包含账号相关内容，登录后即可查看和操作。'); return; }
    const main = document.getElementById('main');
    if (!SN.apiMode) {
      const groups = localGroups();
      main.innerHTML = pageMarkup(groups, 24);
      bindClear();
      return;
    }
    main.innerHTML = `<div class="container"><div class="panel" style="margin-top:30px"><p class="small muted">正在读取浏览历史…</p></div></div>`;
    SN.api.get('/api/history').then((res) => {
      const groups = groupApiItems(res.items || []);
      main.innerHTML = pageMarkup(groups, (res.items || []).length);
      bindClear();
    }).catch((error) => {
      main.innerHTML = `<div class="container"><div class="panel" style="margin-top:30px"><p class="small muted">${SN.esc(error.message || '读取浏览历史失败')}</p></div></div>`;
    });
  };
})();
