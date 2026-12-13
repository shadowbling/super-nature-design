(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  let keyword = (params.get('q') || '').trim();
  let type = params.get('type') || 'all';
  let zone = 'all';
  let sort = 'relevance';

  const base = d.articles.filter((a) => a.status !== '待审核' && a.status !== '锁定');

  function filtered() {
    let list = base.slice();
    if (keyword) {
      const k = keyword.toLowerCase();
      list = list.filter((a) => {
        if (type === 'title') return a.title.toLowerCase().includes(k);
        if (type === 'author') return a.author.name.toLowerCase().includes(k) || a.no.toLowerCase().includes(k);
        if (type === 'no') return a.no.toLowerCase().includes(k);
        if (type === 'keyword') return a.tags.some((t) => t.toLowerCase().includes(k));
        return (a.title + a.abstract + a.author.name + a.no + a.tags.join('')).toLowerCase().includes(k);
      });
    }
    if (zone !== 'all') list = list.filter((a) => a.zone === zone);
    if (sort === 'latest') list.sort((a, b) => b.date.localeCompare(a.date));
    else if (sort === 'score') list.sort((a, b) => SN.score(b.up, b.down) - SN.score(a.up, a.down));
    else if (sort === 'views') list.sort((a, b) => b.views - a.views);
    return list;
  }

  function render() {
    const list = filtered();
    const shown = list.slice(0, 8);
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head" style="padding-bottom:26px">
        <div class="container">
          <p class="eyebrow">SEARCH / 检索</p>
          <h1 class="page-title" style="font-size: clamp(30px, 3vw, 38px); margin-bottom: 16px">检索结果</h1>
          <form class="search-bar-lg" role="search" style="margin-bottom:14px">
            <select name="type" aria-label="检索类型">
              <option value="all"${type === 'all' ? ' selected' : ''}>全部字段</option>
              <option value="title"${type === 'title' ? ' selected' : ''}>标题</option>
              <option value="author"${type === 'author' ? ' selected' : ''}>作者</option>
              <option value="no"${type === 'no' ? ' selected' : ''}>文章编号</option>
              <option value="keyword"${type === 'keyword' ? ' selected' : ''}>关键词</option>
            </select>
            <input name="q" value="${SN.esc(keyword)}" placeholder="搜标题、作者、编号或关键词…" aria-label="搜索关键词">
            <button type="submit">检索</button>
          </form>
          <div class="hot-keywords"><span>热门</span><a href="search.html?q=魔法系统">魔法系统</a><a href="search.html?q=叙事学">叙事学</a><a href="search.html?q=地底世界">地底世界</a><a href="search.html?q=论战">论战</a><a href="search.html?q=季刊">季刊</a></div>
        </div>
      </section>
      <div class="container search-layout">
        <aside class="filter-side">
          <div class="filter-group">
            <h4>分区</h4>
            <a class="filter-option${zone === 'all' ? ' is-active' : ''}" href="#" data-zone="all">全部分区 <span class="count">${base.length}</span></a>
            ${d.zones.map((z) => `<a class="filter-option${zone === z.key ? ' is-active' : ''}" href="#" data-zone="${z.key}">${z.key} · ${z.name} <span class="count">${base.filter((a) => a.zone === z.key).length}</span></a>`).join('')}
          </div>
          <div class="filter-group"><h4>时间</h4><a class="filter-option" href="#">近一周</a><a class="filter-option" href="#">近一月</a><a class="filter-option is-active" href="#">全部时间</a></div>
          <div class="filter-group"><h4>评分</h4><a class="filter-option" href="#">精品（> 8.0）</a><a class="filter-option" href="#">正常（-5 – 8）</a><a class="filter-option" href="#">预警（< -5）</a></div>
          <div class="filter-group"><h4>收录</h4><a class="filter-option" href="#">已入季刊</a><a class="filter-option is-active" href="#">全部</a></div>
        </aside>
        <div>
          <div class="result-head">
            <div class="count">${list.length} <small>篇相关文献</small></div>
            <div class="result-tools"><span class="tiny muted">排序</span>
              <select class="select" id="sort">
                <option value="relevance"${sort === 'relevance' ? ' selected' : ''}>相关性</option>
                <option value="latest"${sort === 'latest' ? ' selected' : ''}>最新发布</option>
                <option value="score"${sort === 'score' ? ' selected' : ''}>评分最高</option>
                <option value="views"${sort === 'views' ? ' selected' : ''}>阅读最多</option>
              </select>
            </div>
          </div>
          ${keyword ? `<p class="small muted" style="margin:14px 0 0">“${SN.esc(keyword)}” 的检索结果 · 仅展示设计样例</p>` : '<p class="small muted" style="margin:14px 0 0">未输入关键词，展示全部设计样例</p>'}
          <div class="article-list" style="margin-top:16px">${shown.map((a, i) => SN.articleRow(a, i + 1)).join('') || SN.empty('没有找到相关文献', '换一个关键词，或减少筛选条件。')}</div>
          ${SN.pagination(list.length, 1, Math.max(1, Math.ceil(list.length / 8)))}
        </div>
      </div>`;

    SN.qsa('[data-zone]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      zone = a.dataset.zone;
      render();
    }));
    const sortEl = document.getElementById('sort');
    if (sortEl) sortEl.addEventListener('change', () => { sort = sortEl.value; render(); });
    const form = SN.qs('.search-bar-lg');
    if (form) form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = form.querySelector('input').value.trim();
      const t = form.querySelector('select').value;
      location.href = 'search.html?q=' + encodeURIComponent(q) + '&type=' + t;
    });
  }

  window.SN_PAGE = render;
})();
