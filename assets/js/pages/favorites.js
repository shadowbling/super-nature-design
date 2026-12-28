(function () {
  const SN = window.SN;
  const d = SN.data;

  window.SN_PAGE = function () {
    if (!SN.auth.isLoggedIn()) { document.getElementById('main').innerHTML = SN.auth.gate('登录后查看收藏夹', '该页面包含账号相关内容，登录后即可查看和操作。'); return; }
    const fallbackIds = [d.articles[0], d.articles[3], d.articles[6], d.articles[8], d.articles[13]].map((a) => a.id);
    const ids = SN.store ? SN.store.getFavorites() : fallbackIds;
    const saved = ids.map((id) => SN.article(id)).filter(Boolean);
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head">
        <div class="container">
          <div class="head-row"><div><p class="eyebrow">FAVORITES / 收藏夹</p><h1 class="page-title">你收起来的那些设定。</h1><p class="lead" style="margin-top:10px">共 ${saved.length} 篇文献 · 收藏夹可在隐私设置中选择公开或仅自己可见</p></div><div class="head-side"><button class="btn btn--ghost" data-new-folder>${SN.icon('plus')}新建收藏夹</button></div></div>
        </div>
      </section>
      <div class="container search-layout">
        <aside class="filter-side">
          <div class="filter-group"><h4>收藏夹</h4><a class="filter-option is-active" href="#">全部收藏 <span class="count">${saved.length}</span></a><a class="filter-option" href="#">叙事与设定 <span class="count">3</span></a><a class="filter-option" href="#">地底世界 <span class="count">2</span></a><a class="filter-option" href="#">待读 <span class="count">5</span></a></div>
          <div class="filter-group"><h4>类型</h4><a class="filter-option is-active" href="#">文章 <span class="count">${saved.length}</span></a><a class="filter-option" href="#">帖子 <span class="count">2</span></a><a class="filter-option" href="#">季刊 <span class="count">1</span></a></div>
          <div class="notice" style="margin-top:16px">默认仅自己可见，可在隐私设置里选择公开收藏夹。作者不会看到谁收藏了文章，但会看到收藏总数。</div>
        </aside>
        <div>
          <div class="simple-toolbar"><div class="left"><span>按收藏时间排序</span><span>·</span><span>公开状态由隐私设置控制</span></div><div class="right"><button class="btn btn--quiet btn--sm">批量管理</button></div></div>
          <div class="article-list" style="margin-top:0">${saved.length ? saved.map((a, i) => SN.articleRow(a, i + 1)).join('') : SN.empty('收藏夹还是空的', '在文章阅读页点击“收藏”，文章会出现在这里。')}</div>
          ${saved.length ? SN.pagination(saved.length, 1, 1) : ''}
        </div>
      </div>`;

    SN.qsa('[data-new-folder]').forEach((b) => b.addEventListener('click', () => {
      SN.openModal(`<h2>新建收藏夹</h2><p class="m-sub">给一组文章一个更容易找到的名字。</p><form class="auth-form" data-folder><div class="field"><label>收藏夹名称</label><input class="input" placeholder="例如：待读的地底世界设定"></div><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">创建</button></div></form>`);
      const f = SN.qs('[data-folder]');
      if (f) f.addEventListener('submit', (e) => { e.preventDefault(); SN.closeModal(); SN.toast('收藏夹已创建'); });
    }));
  };
})();
