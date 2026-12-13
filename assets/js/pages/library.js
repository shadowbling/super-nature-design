(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  let zone = params.get('zone') || 'all';
  let sort = 'latest';

  const base = d.articles.filter((a) => a.status !== '待审核' && a.status !== '锁定');

  function render() {
    const list = base.filter((a) => zone === 'all' || a.zone === zone).slice().sort((a, b) => {
      if (sort === 'score') return SN.score(b.up, b.down) - SN.score(a.up, a.down);
      if (sort === 'views') return b.views - a.views;
      return b.date.localeCompare(a.date);
    });
    const current = zone === 'all' ? null : SN.zone(zone);
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head" style="padding-bottom:26px">
        <div class="container">
          <div class="breadcrumb-row" style="margin-bottom:14px"><span class="crumb"><a href="index.html">首页</a><span>/</span><span class="cur">文献库</span></span></div>
          <div class="library-hero" style="padding-top:0;border-bottom:0">
            <div>
              <p class="eyebrow">LIBRARY / 文献库</p>
              <h1>${current ? current.key + ' 区 · ' + current.name : '全部文献，按你的方式读。'}</h1>
              <p class="lead">${current ? current.desc : '五个分区分别对应不同的写作伦理与审核标准。你可以按分区、题材、评分或收录状态筛选，也可以直接检索一个具体的设定。'}</p>
            </div>
            <div class="library-summary"><div><b>${SN.num(12846)}</b><span>篇文献</span></div><div><b>${SN.num(2317)}</b><span>位作者</span></div><div><b>12</b><span>期季刊</span></div></div>
          </div>
          <div class="zone-card-grid">
            ${d.zones.map((z) => `<a class="zone-card" style="--zone-ink:var(--${z.color})" href="library.html?zone=${z.key}"><div><span class="letter">${z.key}</span><h3>${z.name}</h3><p>${z.desc.slice(0, 34)}…</p></div><div class="count">${SN.num(z.count)} 篇 · 本周 +${z.week}</div></a>`).join('')}
          </div>
        </div>
      </section>
      <div class="container library-layout">
        <aside class="filter-side">
          <div class="filter-group">
            <h4>分区</h4>
            <a class="filter-option${zone === 'all' ? ' is-active' : ''}" href="#" data-zone="all">全部分区 <span class="count">${base.length}</span></a>
            ${d.zones.map((z) => `<a class="filter-option${zone === z.key ? ' is-active' : ''}" href="#" data-zone="${z.key}">${z.key} · ${z.name} <span class="count">${base.filter((a) => a.zone === z.key).length}</span></a>`).join('')}
          </div>
          <div class="filter-group"><h4>题材</h4><a class="filter-option" href="#">叙事学 <span class="count">42</span></a><a class="filter-option" href="#">世界观 <span class="count">86</span></a><a class="filter-option" href="#">魔法系统 <span class="count">64</span></a><a class="filter-option" href="#">设定集 <span class="count">128</span></a><a class="filter-option" href="#">论战 <span class="count">37</span></a></div>
          <div class="filter-group"><h4>时间</h4><a class="filter-option" href="#">近一周 <span class="count">6</span></a><a class="filter-option" href="#">近一月 <span class="count">14</span></a><a class="filter-option is-active" href="#">全部时间</a></div>
          <div class="filter-group"><h4>身份</h4><a class="filter-option is-active" href="#">全部身份</a><a class="filter-option" href="#">本尊 <span class="count">11</span></a><a class="filter-option" href="#">虚拟身份 <span class="count">6</span></a></div>
          <div class="filter-group"><h4>评分</h4><a class="filter-option" href="#">精品 <span class="count">213</span></a><a class="filter-option is-active" href="#">全部 <span class="count">19</span></a></div>
          <div class="filter-group"><h4>收录</h4><a class="filter-option" href="#">已入季刊 <span class="count">36</span></a><a class="filter-option is-active" href="#">全部</a></div>
          <div class="notice" style="margin-top:18px">当前为设计样例，共 ${base.length} 篇；真实数据接入后由后端分页。</div>
        </aside>
        <div>
          <div class="result-head">
            <div class="count">${list.length} <small>篇文献</small></div>
            <div class="result-tools"><span class="tiny muted">排序</span>
              <select class="select" id="sort">
                <option value="latest"${sort === 'latest' ? ' selected' : ''}>最新发布</option>
                <option value="score"${sort === 'score' ? ' selected' : ''}>评分最高</option>
                <option value="views"${sort === 'views' ? ' selected' : ''}>阅读最多</option>
              </select>
            </div>
          </div>
          <div class="article-list" style="margin-top:14px">${list.slice(0, 8).map((a, i) => SN.articleRow(a, i + 1)).join('') || SN.empty('这个分区还没有文章', '换一个分区看看。')}</div>
          ${SN.pagination(list.length, 1, Math.max(1, Math.ceil(list.length / 8)))}
        </div>
      </div>`;

    SN.qsa('[data-zone]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      zone = a.dataset.zone;
      history.replaceState(null, '', 'library.html' + (zone === 'all' ? '' : '?zone=' + zone));
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
    const sortEl = document.getElementById('sort');
    if (sortEl) sortEl.addEventListener('change', () => { sort = sortEl.value; render(); });
  }

  window.SN_PAGE = render;
})();
