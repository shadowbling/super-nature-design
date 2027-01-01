(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const REF = new Date();
  const PAGE_SIZE = 8;

  const state = {
    zone: params.get('zone') || 'all',
    tag: params.get('tag') || 'all',
    time: params.get('time') || 'all',
    kind: params.get('kind') || 'all',
    score: params.get('score') || 'all',
    journal: params.get('journal') === 'only' ? 'only' : 'all',
    kw: params.get('kw') || '',
    author: params.get('author') || '',
    no: params.get('no') || '',
    sort: params.get('sort') || 'latest',
    page: Math.max(1, parseInt(params.get('page') || '1', 10) || 1)
  };

  const base = d.articles.filter((a) => SN.isPublicArticle(a));
  const tagSet = new Set();
  base.forEach((a) => a.tags.forEach((t) => tagSet.add(t)));
  const tagList = Array.from(tagSet).map((t) => ({ name: t, count: base.filter((a) => matchesTag(a, t)).length })).sort((a, b) => b.count - a.count);
  const libraryAuthors = new Set(base.map((a) => a.ownerUserId || (a.author && (a.author.id || a.author.name))).filter(Boolean)).size;
  const zoneStats = {};
  for (const article of base) {
    if (!zoneStats[article.zone]) zoneStats[article.zone] = { count: 0, week: 0 };
    zoneStats[article.zone].count++;
    const time = new Date(article.publishedAt || article.date).getTime();
    if (Number.isFinite(time) && REF.getTime() - time <= 7 * 86400000) zoneStats[article.zone].week++;
  }

  function matchesTag(a, tag) {
    if (!tag || tag === 'all') return true;
    return a.tags.includes(tag) || a.title.includes(tag) || a.abstract.includes(tag);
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

  function filtered() {
    const kw = state.kw.trim().toLowerCase();
    const author = state.author.trim().toLowerCase();
    const no = state.no.trim().toLowerCase();
    return base.filter((a) => {
      if (state.zone !== 'all' && a.zone !== state.zone) return false;
      if (!matchesTag(a, state.tag)) return false;
      if (kw && !(a.title + a.abstract + a.tags.join('')).toLowerCase().includes(kw)) return false;
      if (author && !a.author.name.toLowerCase().includes(author)) return false;
      if (no && !a.no.toLowerCase().includes(no)) return false;
      if (state.time === 'week' && daysAgo(a.date) > 7) return false;
      if (state.time === 'month' && daysAgo(a.date) > 30) return false;
      if (state.kind !== 'all' && a.author.kind !== state.kind) return false;
      if (state.score !== 'all' && scoreBucket(a) !== state.score) return false;
      if (state.journal === 'only' && !a.journal) return false;
      return true;
    }).slice().sort((a, b) => {
      if (state.sort === 'score') return SN.score(b.up, b.down) - SN.score(a.up, a.down);
      if (state.sort === 'views') return b.views - a.views;
      return b.date.localeCompare(a.date);
    });
  }

  function syncUrl() {
    const q = new URLSearchParams();
    if (state.zone !== 'all') q.set('zone', state.zone);
    if (state.tag !== 'all') q.set('tag', state.tag);
    if (state.time !== 'all') q.set('time', state.time);
    if (state.kind !== 'all') q.set('kind', state.kind);
    if (state.score !== 'all') q.set('score', state.score);
    if (state.journal === 'only') q.set('journal', 'only');
    if (state.kw.trim()) q.set('kw', state.kw.trim());
    if (state.author.trim()) q.set('author', state.author.trim());
    if (state.no.trim()) q.set('no', state.no.trim());
    if (state.sort !== 'latest') q.set('sort', state.sort);
    if (state.page > 1) q.set('page', state.page);
    const s = q.toString();
    history.replaceState(null, '', 'library.html' + (s ? '?' + s : ''));
  }

  function countBy(fn) {
    return base.filter(fn).length;
  }

  function filterOption(group, value, label, active, count) {
    return `<button type="button" class="filter-option${active ? ' is-active' : ''}" data-filter="${group}" data-value="${value}">${label}${count != null ? `<span class="count">${count}</span>` : ''}</button>`;
  }

  function activeChips() {
    const chips = [];
    if (state.zone !== 'all') chips.push(['zone', '分区：' + state.zone + ' 区']);
    if (state.tag !== 'all') chips.push(['tag', '题材：' + state.tag]);
    if (state.time !== 'all') chips.push(['time', state.time === 'week' ? '时间：近一周' : '时间：近一月']);
    if (state.kind !== 'all') chips.push(['kind', '身份：' + (state.kind === 'self' ? '本尊' : '虚拟身份')]);
    if (state.score !== 'all') chips.push(['score', '评分：' + ({ gold: '精品', normal: '正常', warn: '预警' }[state.score] || state.score)]);
    if (state.journal === 'only') chips.push(['journal', '收录：已入季刊']);
    if (state.kw.trim()) chips.push(['kw', '关键词：' + state.kw.trim()]);
    if (state.author.trim()) chips.push(['author', '作者：' + state.author.trim()]);
    if (state.no.trim()) chips.push(['no', '编号：' + state.no.trim()]);
    return chips.length ? `<div class="active-filters">${chips.map((c) => `<span class="active-chip">${c[1]}<button type="button" data-clear-filter="${c[0]}" aria-label="移除">×</button></span>`).join('')}<button type="button" class="filter-reset" data-clear-all>清除全部</button></div>` : '';
  }

  function advSearch() {
    const tagOptions = tagList.map((t) => `<option value="${SN.esc(t.name)}"${state.tag === t.name ? ' selected' : ''}>${SN.esc(t.name)}（${t.count}）</option>`).join('');
    return `<form class="adv-search" id="adv-form">
      <div class="adv-search__head"><div><p class="eyebrow">ADVANCED SEARCH</p><h2>高级检索</h2></div><span class="small muted">多个条件可同时生效，模仿知网的多维检索</span></div>
      <div class="adv-grid">
        <label class="adv-field"><span>标题 / 关键词</span><input name="kw" value="${SN.esc(state.kw)}" placeholder="标题、摘要或 Tag 中的词"></label>
        <label class="adv-field"><span>作者</span><input name="author" value="${SN.esc(state.author)}" placeholder="本尊或虚拟身份名"></label>
        <label class="adv-field"><span>文章编号</span><input name="no" value="${SN.esc(state.no)}" placeholder="如 SN-A-20261212-8F3K"></label>
        <label class="adv-field"><span>分区</span><select name="zone"><option value="all"${state.zone === 'all' ? ' selected' : ''}>全部分区</option>${d.zones.map((z) => `<option value="${z.key}"${state.zone === z.key ? ' selected' : ''}>${z.key} · ${z.name}</option>`).join('')}</select></label>
        <label class="adv-field"><span>题材</span><select name="tag"><option value="all"${state.tag === 'all' ? ' selected' : ''}>全部题材</option>${tagOptions}</select></label>
        <label class="adv-field"><span>时间</span><select name="time"><option value="all"${state.time === 'all' ? ' selected' : ''}>全部时间</option><option value="week"${state.time === 'week' ? ' selected' : ''}>近一周</option><option value="month"${state.time === 'month' ? ' selected' : ''}>近一月</option></select></label>
        <label class="adv-field"><span>身份</span><select name="kind"><option value="all"${state.kind === 'all' ? ' selected' : ''}>全部身份</option><option value="self"${state.kind === 'self' ? ' selected' : ''}>本尊</option><option value="virtual"${state.kind === 'virtual' ? ' selected' : ''}>虚拟身份</option></select></label>
        <label class="adv-field"><span>评分</span><select name="score"><option value="all"${state.score === 'all' ? ' selected' : ''}>全部</option><option value="gold"${state.score === 'gold' ? ' selected' : ''}>精品</option><option value="normal"${state.score === 'normal' ? ' selected' : ''}>正常</option><option value="warn"${state.score === 'warn' ? ' selected' : ''}>预警</option></select></label>
        <label class="adv-field"><span>收录</span><select name="journal"><option value="all"${state.journal === 'all' ? ' selected' : ''}>全部</option><option value="only"${state.journal === 'only' ? ' selected' : ''}>已入季刊</option></select></label>
      </div>
      <div class="adv-actions"><button class="btn btn--sm" type="submit">检索</button><button class="btn btn--ghost btn--sm" type="button" id="adv-reset">重置条件</button><span class="tiny muted">所有条件同时生效 · 侧栏快捷筛选与高级检索同步</span></div>
    </form>`;
  }

  function render() {
    const list = filtered();
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    state.page = Math.min(Math.max(1, Number(state.page) || 1), totalPages);
    const page = state.page;
    const current = state.zone === 'all' ? null : SN.zone(state.zone);
    const anyFilter = state.zone !== 'all' || state.tag !== 'all' || state.time !== 'all' || state.kind !== 'all' || state.score !== 'all' || state.journal === 'only' || state.kw.trim() || state.author.trim() || state.no.trim();
    const title = state.tag !== 'all' ? `题材 · ${state.tag}` : current ? current.key + ' 区 · ' + current.name : anyFilter ? '筛选出的文献' : '全部文献，按你的方式读。';
    const lead = state.tag !== 'all'
      ? `共 ${list.length} 篇文献包含“${SN.esc(state.tag)}”。题材来自作者投稿时填写的关键词（Tag）与编辑推荐；点击任一题材，会自动把标题、摘要或 Tag 中含该词的文章聚合在一起。搜索词不会自动变成题材。`
      : current ? current.desc : '五个分区分别对应不同的写作伦理与审核标准。支持像知网一样同时使用多个平行条件：标题/关键词、作者、文章编号、分区、题材、时间、身份、评分与季刊收录。';

    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head" style="padding-bottom:26px">
        <div class="container">
          <div class="breadcrumb-row" style="margin-bottom:14px"><span class="crumb"><a href="index.html">首页</a><span>/</span><span class="cur">文献库</span></span></div>
          <div class="library-hero" style="padding-top:0;border-bottom:0">
            <div>
              <p class="eyebrow">LIBRARY / 文献库</p>
              <h1>${title}</h1>
              <p class="lead">${lead}</p>
            </div>
            <div class="library-summary"><div><b>${SN.num(base.length)}</b><span>篇公开文献</span></div><div><b>${SN.num(libraryAuthors)}</b><span>位作者</span></div><div><b>${d.journals.length}</b><span>期季刊</span></div></div>
          </div>
          <div class="zone-card-grid">
            ${d.zones.map((z) => {
              const stats = zoneStats[z.key] || { count: 0, week: 0 };
              return `<a class="zone-card" style="--zone-ink:var(--${z.color})" href="library.html?zone=${z.key}"><div><span class="letter">${z.key}</span><h3>${z.name}</h3><p>${z.desc.slice(0, 34)}…</p></div><div class="count">${SN.num(stats.count)} 篇 · 本周 +${stats.week}</div></a>`;
            }).join('')}
          </div>
        </div>
      </section>
      <div class="container library-layout">
        <aside class="filter-side">
          <div class="filter-group">
            <h4>分区</h4>
            ${filterOption('zone', 'all', '全部分区', state.zone === 'all', base.length)}
            ${d.zones.map((z) => filterOption('zone', z.key, z.key + ' · ' + z.name, state.zone === z.key, countBy((a) => a.zone === z.key))).join('')}
          </div>
          <div class="filter-group">
            <h4>题材</h4>
            ${filterOption('tag', 'all', '全部题材', state.tag === 'all', base.length)}
            ${tagList.slice(0, 7).map((t) => filterOption('tag', t.name, t.name, state.tag === t.name, t.count)).join('')}
            <div class="filter-note"><b>题材是什么？</b> 题材来自作者投稿时填写的 Tag 与编辑推荐，不是搜索词的自动沉淀。点击任一题材，会聚合标题、摘要或 Tag 中含该词的文章。</div>
          </div>
          <div class="filter-group"><h4>时间</h4>
            ${filterOption('time', 'week', '近一周', state.time === 'week', countBy((a) => daysAgo(a.date) <= 7))}
            ${filterOption('time', 'month', '近一月', state.time === 'month', countBy((a) => daysAgo(a.date) <= 30))}
            ${filterOption('time', 'all', '全部时间', state.time === 'all', base.length)}
          </div>
          <div class="filter-group"><h4>身份</h4>
            ${filterOption('kind', 'all', '全部身份', state.kind === 'all', base.length)}
            ${filterOption('kind', 'self', '本尊', state.kind === 'self', countBy((a) => a.author.kind === 'self'))}
            ${filterOption('kind', 'virtual', '虚拟身份', state.kind === 'virtual', countBy((a) => a.author.kind === 'virtual'))}
          </div>
          <div class="filter-group"><h4>评分</h4>
            ${filterOption('score', 'gold', '精品', state.score === 'gold', countBy((a) => scoreBucket(a) === 'gold'))}
            ${filterOption('score', 'normal', '正常', state.score === 'normal', countBy((a) => scoreBucket(a) === 'normal'))}
            ${filterOption('score', 'warn', '预警', state.score === 'warn', countBy((a) => scoreBucket(a) === 'warn'))}
            ${filterOption('score', 'all', '全部', state.score === 'all', base.length)}
          </div>
          <div class="filter-group"><h4>收录</h4>
            ${filterOption('journal', 'all', '全部', state.journal === 'all', base.length)}
            ${filterOption('journal', 'only', '已入季刊', state.journal === 'only', countBy((a) => !!a.journal))}
          </div>
          <div class="notice" style="margin-top:18px">共 ${base.length} 篇已发布文献；数据来自后端实时快照。</div>
        </aside>
        <div>
          ${advSearch()}
          <div class="result-head">
            <div class="count">${list.length} <small>篇文献</small></div>
            <div class="result-tools"><span class="tiny muted">排序</span>
              <select class="select" id="sort">
                <option value="latest"${state.sort === 'latest' ? ' selected' : ''}>最新发布</option>
                <option value="score"${state.sort === 'score' ? ' selected' : ''}>评分最高</option>
                <option value="views"${state.sort === 'views' ? ' selected' : ''}>阅读最多</option>
              </select>
            </div>
          </div>
          ${activeChips()}
          <div class="article-list" style="margin-top:14px">${list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((a, i) => SN.articleRow(a, (page - 1) * PAGE_SIZE + i + 1)).join('') || SN.empty('没有符合条件的文献', '清除一两个筛选条件，或换一个题材看看。')}</div>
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
      const g = b.dataset.clearFilter;
      state[g] = ['kw', 'author', 'no'].includes(g) ? '' : 'all';
      state.page = 1;
      syncUrl();
      render();
    }));
    SN.qsa('[data-clear-all]').forEach((b) => b.addEventListener('click', () => {
      state.zone = state.tag = state.time = state.kind = state.score = state.journal = 'all';
      state.kw = state.author = state.no = '';
      state.page = 1;
      syncUrl();
      render();
    }));
    const advForm = document.getElementById('adv-form');
    if (advForm) {
      advForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(advForm);
        ['kw', 'author', 'no', 'zone', 'tag', 'time', 'kind', 'score', 'journal'].forEach((k) => {
          state[k] = String(fd.get(k) || '').trim();
        });
        state.page = 1;
        syncUrl();
        render();
      });
      const reset = document.getElementById('adv-reset');
      if (reset) reset.addEventListener('click', () => {
        state.zone = state.tag = state.time = state.kind = state.score = state.journal = 'all';
        state.kw = state.author = state.no = '';
        state.page = 1;
        syncUrl();
        render();
      });
    }
    const sortEl = document.getElementById('sort');
    if (sortEl) sortEl.addEventListener('change', () => { state.sort = sortEl.value; state.page = 1; syncUrl(); render(); });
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
