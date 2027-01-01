(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const REF = new Date();
  const PAGE_SIZE = 8;

  const state = {
    q: (params.get('q') || '').trim(),
    type: params.get('type') || 'all',
    zone: params.get('zone') || 'all',
    time: params.get('time') || 'all',
    score: params.get('score') || 'all',
    journal: params.get('journal') === 'only' ? 'only' : 'all',
    sort: params.get('sort') || 'relevance',
    page: Math.max(1, parseInt(params.get('page') || '1', 10) || 1)
  };

  const base = d.articles.filter((a) => SN.isPublicArticle(a) && !SN.articleBlocked(a));

  function qMatches() {
    if (!state.q) return base.slice();
    const k = state.q.toLowerCase();
    return base.filter((a) => {
      if (state.type === 'title') return a.title.toLowerCase().includes(k);
      if (state.type === 'author') return a.author.name.toLowerCase().includes(k) || a.author.handle && a.author.handle.toLowerCase().includes(k) || (a.coauthors || []).some((c) => (c.name || '').toLowerCase().includes(k));
      if (state.type === 'no') return a.no.toLowerCase().includes(k);
      if (state.type === 'keyword') return a.tags.some((t) => t.toLowerCase().includes(k));
      return (a.title + a.abstract + a.author.name + (a.coauthors || []).map((c) => c.name).join('') + a.no + a.tags.join('')).toLowerCase().includes(k);
    });
  }

  function daysAgo(date) {
    return Math.floor((REF - new Date(date + 'T23:59:59')) / 86400000);
  }

  function scoreBucket(a) {
    const state = a.manualQualityState || a.qualityState;
    if (state === 'featured') return 'gold';
    if (state === 'warning' || state === 'locked') return 'warn';
    if (state === 'normal' || state === 'new') return 'normal';
    const s = SN.score(a.up, a.down);
    if (s > 8) return 'gold';
    if (s < -5) return 'warn';
    return 'normal';
  }

  function relevance(a) {
    const k = state.q.trim().toLowerCase();
    if (!k) return 0;
    let score = 0;
    if ((a.title || '').toLowerCase().includes(k)) score += 8;
    if ((a.tags || []).some((t) => String(t).toLowerCase().includes(k))) score += 4;
    if ((a.abstract || '').toLowerCase().includes(k)) score += 2;
    if ((a.author && a.author.name || '').toLowerCase().includes(k)) score += 3;
    if ((a.coauthors || []).some((c) => String(c.name || '').toLowerCase().includes(k))) score += 1;
    if ((a.no || '').toLowerCase().includes(k)) score += 2;
    return score;
  }

  function filtered() {
    return qMatches().filter((a) => {
      if (state.zone !== 'all' && a.zone !== state.zone) return false;
      if (state.time === 'week' && daysAgo(a.date) > 7) return false;
      if (state.time === 'month' && daysAgo(a.date) > 30) return false;
      if (state.score !== 'all' && scoreBucket(a) !== state.score) return false;
      if (state.journal === 'only' && !a.journal) return false;
      return true;
    }).slice().sort((a, b) => {
      if (state.sort === 'latest') return b.date.localeCompare(a.date);
      if (state.sort === 'score') return SN.score(b.up, b.down) - SN.score(a.up, a.down);
      if (state.sort === 'views') return b.views - a.views;
      return relevance(b) - relevance(a) || b.date.localeCompare(a.date);
    });
  }

  function syncUrl() {
    const q = new URLSearchParams();
    if (state.q) q.set('q', state.q);
    if (state.type !== 'all') q.set('type', state.type);
    if (state.zone !== 'all') q.set('zone', state.zone);
    if (state.time !== 'all') q.set('time', state.time);
    if (state.score !== 'all') q.set('score', state.score);
    if (state.journal === 'only') q.set('journal', 'only');
    if (state.sort !== 'relevance') q.set('sort', state.sort);
    if (state.page > 1) q.set('page', state.page);
    const s = q.toString();
    history.replaceState(null, '', 'search.html' + (s ? '?' + s : ''));
  }

  function option(group, value, label, active, count) {
    return `<button type="button" class="filter-option${active ? ' is-active' : ''}" data-filter="${group}" data-value="${value}">${label}<span class="count">${count}</span></button>`;
  }

  function activeChips() {
    const chips = [];
    if (state.zone !== 'all') chips.push(['zone', '分区：' + state.zone + ' 区']);
    if (state.time !== 'all') chips.push(['time', state.time === 'week' ? '时间：近一周' : '时间：近一月']);
    if (state.score !== 'all') chips.push(['score', '评分：' + ({ gold: '精品', normal: '正常', warn: '预警' }[state.score] || state.score)]);
    if (state.journal === 'only') chips.push(['journal', '收录：已入季刊']);
    return chips.length ? `<div class="active-filters">${chips.map((c) => `<span class="active-chip">${c[1]}<button type="button" data-clear-filter="${c[0]}" aria-label="移除">×</button></span>`).join('')}<button type="button" class="filter-reset" data-clear-all>清除全部</button></div>` : '';
  }

  function render() {
    const matches = qMatches();
    const list = filtered();
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    state.page = Math.min(Math.max(1, Number(state.page) || 1), totalPages);
    const page = state.page;
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head" style="padding-bottom:26px">
        <div class="container">
          <p class="eyebrow">SEARCH / 检索</p>
          <h1 class="page-title" style="font-size: clamp(30px, 3vw, 38px); margin-bottom: 16px">检索结果</h1>
          <form class="search-bar-lg" role="search" style="margin-bottom:14px">
            <select name="type" aria-label="检索类型">
              <option value="all"${state.type === 'all' ? ' selected' : ''}>全部字段</option>
              <option value="title"${state.type === 'title' ? ' selected' : ''}>标题</option>
              <option value="author"${state.type === 'author' ? ' selected' : ''}>作者</option>
              <option value="no"${state.type === 'no' ? ' selected' : ''}>文章编号</option>
              <option value="keyword"${state.type === 'keyword' ? ' selected' : ''}>关键词</option>
            </select>
            <input name="q" value="${SN.esc(state.q)}" placeholder="搜标题、作者、编号或关键词…" aria-label="搜索关键词">
            <button type="submit">检索</button>
          </form>
          <div class="hot-keywords"><span>热门</span><a href="search.html?q=魔法系统">魔法系统</a><a href="search.html?q=叙事学">叙事学</a><a href="search.html?q=地底世界">地底世界</a><a href="search.html?q=论战">论战</a><a href="search.html?q=季刊">季刊</a></div>
        </div>
      </section>
      <div class="container search-layout">
        <aside class="filter-side">
          <div class="filter-group">
            <h4>分区</h4>
            ${option('zone', 'all', '全部分区', state.zone === 'all', matches.length)}
            ${d.zones.map((z) => option('zone', z.key, z.key + ' · ' + z.name, state.zone === z.key, matches.filter((a) => a.zone === z.key).length)).join('')}
          </div>
          <div class="filter-group"><h4>时间</h4>
            ${option('time', 'week', '近一周', state.time === 'week', matches.filter((a) => daysAgo(a.date) <= 7).length)}
            ${option('time', 'month', '近一月', state.time === 'month', matches.filter((a) => daysAgo(a.date) <= 30).length)}
            ${option('time', 'all', '全部时间', state.time === 'all', matches.length)}
          </div>
          <div class="filter-group"><h4>评分</h4>
            ${option('score', 'gold', '精品', state.score === 'gold', matches.filter((a) => scoreBucket(a) === 'gold').length)}
            ${option('score', 'normal', '正常', state.score === 'normal', matches.filter((a) => scoreBucket(a) === 'normal').length)}
            ${option('score', 'warn', '预警', state.score === 'warn', matches.filter((a) => scoreBucket(a) === 'warn').length)}
            ${option('score', 'all', '全部', state.score === 'all', matches.length)}
          </div>
          <div class="filter-group"><h4>收录</h4>
            ${option('journal', 'all', '全部', state.journal === 'all', matches.length)}
            ${option('journal', 'only', '已入季刊', state.journal === 'only', matches.filter((a) => !!a.journal).length)}
          </div>
          <div class="filter-note"><b>在哪里聚合题材？</b> 想按题材集中查看，请到文献库点击侧栏“题材”，或直接点击文章卡片上的标签。</div>
        </aside>
        <div>
          <div class="result-head">
            <div class="count">${list.length} <small>篇相关文献</small></div>
            <div class="result-tools"><span class="tiny muted">排序</span>
              <select class="select" id="sort">
                <option value="relevance"${state.sort === 'relevance' ? ' selected' : ''}>相关性</option>
                <option value="latest"${state.sort === 'latest' ? ' selected' : ''}>最新发布</option>
                <option value="score"${state.sort === 'score' ? ' selected' : ''}>评分最高</option>
                <option value="views"${state.sort === 'views' ? ' selected' : ''}>阅读最多</option>
              </select>
            </div>
          </div>
          ${activeChips()}
          ${state.q ? `<p class="small muted" style="margin:14px 0 0">“${SN.esc(state.q)}” 的检索结果 · 已排除被拉黑作者的文章</p>` : '<p class="small muted" style="margin:14px 0 0">未输入关键词，展示全部可检索文献 · 已排除被拉黑作者的文章</p>'}
          <div class="article-list" style="margin-top:16px">${list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((a, i) => SN.articleRow(a, (page - 1) * PAGE_SIZE + i + 1)).join('') || SN.empty('没有找到相关文献', '换一个关键词，或减少筛选条件。')}</div>
          ${totalPages > 1 ? SN.pagination(list.length, page, totalPages) : ''}
        </div>
      </div>`;

    SN.qsa('[data-filter]').forEach((b) => b.addEventListener('click', () => {
      state[b.dataset.filter] = b.dataset.value;
      state.page = 1;
      syncUrl();
      render();
    }));
    SN.qsa('[data-clear-filter]').forEach((b) => b.addEventListener('click', () => {
      state[b.dataset.clearFilter] = 'all';
      state.page = 1;
      syncUrl();
      render();
    }));
    SN.qsa('[data-clear-all]').forEach((b) => b.addEventListener('click', () => {
      state.zone = state.time = state.score = state.journal = 'all';
      state.page = 1;
      syncUrl();
      render();
    }));
    const sortEl = document.getElementById('sort');
    if (sortEl) sortEl.addEventListener('change', () => { state.sort = sortEl.value; state.page = 1; syncUrl(); render(); });
    const form = SN.qs('.search-bar-lg');
    if (form) form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = form.querySelector('input').value.trim();
      const t = form.querySelector('select').value;
      location.href = 'search.html?q=' + encodeURIComponent(q) + '&type=' + t;
    });
    SN.bindPagination((nextPage) => {
      if (nextPage < 1 || nextPage === page) return;
      state.page = nextPage;
      syncUrl();
      render();
      const target = document.querySelector('.result-head');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  window.SN_PAGE = render;
})();
