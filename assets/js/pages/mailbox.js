(function () {
  const SN = window.SN;
  const d = SN.data;
  let filter = '全部';

  window.SN_PAGE = function () {
    render();
  };

  function render() {
    const items = d.notifications.filter((n) => filter === '全部' || (filter === '未读' ? n.unread : n.kind === filter));
    const unread = d.notifications.filter((n) => n.unread).length;
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head">
        <div class="container"><div class="head-row"><div><p class="eyebrow">MAILBOX / 消息中心</p><h1 class="page-title">审核、评论、论战与季刊。</h1><p class="lead" style="margin-top:10px">所有系统通知与站内信都在这里。未读 ${unread} 条。</p></div><div class="head-side"><button class="btn btn--ghost" data-read-all>全部标为已读</button></div></div></div>
      </section>
      <div class="container mail-layout">
        <aside class="mail-nav">
          ${['全部', '未读', '审核', '评论', '论战', '季刊', '系统'].map((k) => `<button class="${filter === k ? 'is-active' : ''}" data-filter="${k}"><span>${k}</span><span class="n">${k === '全部' ? d.notifications.length : k === '未读' ? unread : d.notifications.filter((n) => n.kind === k).length}</span></button>`).join('')}
        </aside>
        <div class="mail-panel">
          <div class="mail-toolbar"><span class="small muted">${items.length} 条消息</span><span class="small muted">按时间倒序</span></div>
          ${items.map((n) => `<div class="mail-item ${n.unread ? 'unread' : 'read'}" data-mail="${n.id}"><span class="mail-dot"></span><div class="mail-from">${SN.esc(n.from)}<span class="badge badge--ink">${SN.esc(n.kind)}</span></div><div class="mail-subject">${SN.esc(n.title)}</div><div class="mail-date">${n.date.slice(5)}</div></div>`).join('') || SN.empty('没有消息', '切换一个分类看看。')}
        </div>
      </div>`;

    SN.qsa('[data-filter]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.filter; render(); }));
    SN.qsa('[data-mail]').forEach((item) => item.addEventListener('click', () => {
      const n = d.notifications.find((x) => x.id === item.dataset.mail);
      if (!n) return;
      SN.openModal(`<p class="eyebrow">${SN.esc(n.kind)} · ${n.date}</p><h2 style="margin-top:8px">${SN.esc(n.title)}</h2><p class="m-sub">来自 ${SN.esc(n.from)}</p><div style="font-size:13px;line-height:1.9;color:var(--ink-2)"><p>${SN.esc(n.body)}</p></div><div class="row" style="justify-content:flex-end;margin-top:22px"><button class="btn btn--ghost" data-close>关闭</button><a class="btn" href="${n.kind === '季刊' ? 'journals.html' : n.kind === '论战' ? 'debate.html' : 'article.html?id=a1'}">前往查看</a></div>`);
    }));
    SN.qsa('[data-read-all]').forEach((b) => b.addEventListener('click', () => { d.notifications.forEach((n) => { n.unread = false; }); SN.toast('全部标为已读'); render(); }));
  }
})();
