(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const PAGE_SIZE = 6;
  const tabs = [
    ['all', '全部'],
    ['pending', '待审核'],
    ['rejected', '已退回'],
    ['published', '已发布'],
    ['hidden', '已下架']
  ];
  let status = params.get('status') || 'all';
  if (!tabs.some(([key]) => key === status)) status = 'all';
  let page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);
  const highlightId = params.get('id') || '';
  let highlightPending = !!highlightId;

  function statusKeyOf(article) {
    if (article.statusKey) return article.statusKey;
    if (article.status === '待审核') return 'pending';
    if (article.status === '已退回') return 'rejected';
    if (article.status === '已隐藏') return 'hidden';
    if (article.status === '已撤回') return 'withdrawn';
    if (article.status === '已删除') return 'deleted';
    return 'published';
  }

  function statusTone(article) {
    const key = statusKeyOf(article);
    if (key === 'rejected') return 'status--danger';
    if (key === 'pending') return 'status--warn';
    if (key === 'published') {
      if (article.status === '精品') return 'status--gold';
      if (article.status === '预警' || article.status === '锁定') return 'status--warn';
      return 'status--ok';
    }
    return '';
  }

  function dateOf(article) {
    if (statusKeyOf(article) === 'published') return article.publishedAt || article.date || article.createdAt;
    return article.createdAt || article.date;
  }

  function myArticles() {
    const me = SN.auth.user();
    if (!me) return [];
    return d.articles.filter((article) => article.ownerUserId === me.id
      || (!article.ownerUserId && article.author && article.author.name === me.name))
      .slice()
      .sort((a, b) => new Date(dateOf(b) || 0).getTime() - new Date(dateOf(a) || 0).getTime());
  }

  function syncUrl() {
    const q = new URLSearchParams();
    if (status !== 'all') q.set('status', status);
    if (page > 1) q.set('page', String(page));
    if (highlightId) q.set('id', highlightId);
    const query = q.toString();
    history.replaceState(null, '', 'manuscripts.html' + (query ? '?' + query : ''));
  }

  function render() {
    const me = SN.auth.user();
    const mine = myArticles();
    const counts = { all: mine.length, pending: 0, rejected: 0, published: 0, hidden: 0 };
    for (const article of mine) {
      const key = statusKeyOf(article);
      if (key === 'pending' || key === 'rejected' || key === 'published' || key === 'hidden') counts[key]++;
    }
    const filtered = status === 'all' ? mine : mine.filter((article) => statusKeyOf(article) === status);
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    page = Math.min(Math.max(1, page), pages);
    const list = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const root = document.getElementById('main');
    root.innerHTML = `
      <section class="page-head" style="padding-bottom:22px">
        <div class="container">
          <div class="head-row">
            <div>
              <p class="eyebrow">MANUSCRIPTS / 我的稿件</p>
              <h1 class="page-title">稿件中心：投稿、审核与重投都在这里。</h1>
              <p class="lead" style="margin-top:12px">投稿成功后会收到「已受理」通知；审核意见与修改入口会同步显示在这里。</p>
            </div>
            <div class="head-side"><a class="btn btn--accent" href="publish.html">${SN.icon('upload')}投稿</a></div>
          </div>
        </div>
      </section>
      <div class="container">
        <div class="manuscript-summary">
          <div><b>${counts.all}</b><span>全部稿件</span></div>
          <div><b>${counts.pending}</b><span>待审核</span></div>
          <div><b>${counts.rejected}</b><span>待修改</span></div>
          <div><b>${counts.published}</b><span>已发布</span></div>
        </div>
        <div class="tabs manuscript-tabs" role="tablist" aria-label="稿件状态">
          ${tabs.map(([key, label]) => `<button class="tab ${status === key ? 'is-active' : ''}" type="button" role="tab" aria-selected="${status === key}" data-status="${key}">${label} <span class="tiny dim">${counts[key] || 0}</span></button>`).join('')}
        </div>
        <div class="manuscript-list" id="manuscript-list">
          ${list.length ? list.map((article) => {
            const key = statusKeyOf(article);
            const canEdit = ['pending', 'rejected', 'hidden'].includes(key);
            const reviewed = article.reviewedAt || (key === 'rejected' ? article.updatedAt : '');
            return `<article class="manuscript-card${highlightId === article.id ? ' is-highlight' : ''}" data-manuscript-id="${SN.esc(article.id)}">
              <div class="manuscript-card__main">
                <div class="manuscript-card__meta">
                  <span class="status ${statusTone(article)}">${SN.esc(article.status || '')}</span>
                  ${SN.zoneTag(article.zone)}
                  <span class="mono">${SN.esc(article.no || '')}</span>
                  <span>投稿于 ${SN.esc(SN.date(article.createdAt || article.date))}</span>
                  ${reviewed ? `<span>最近处理 ${SN.esc(SN.date(reviewed))}</span>` : ''}
                </div>
                <h2><a href="article.html?id=${encodeURIComponent(article.id)}">${SN.esc(article.title)}</a></h2>
                <p class="manuscript-card__abstract">${SN.esc(article.abstract || '')}</p>
                ${article.reviewNote ? `<div class="notice" style="margin-top:12px"><b>审核意见：</b>${SN.esc(article.reviewNote)}</div>` : ''}
                ${key === 'published' && article.manualQualityState ? `<p class="tiny muted" style="margin-top:8px">编辑部人工调整了这篇文章的质量状态。</p>` : ''}
              </div>
              <div class="manuscript-card__actions">
                <a class="btn btn--sm" href="article.html?id=${encodeURIComponent(article.id)}">${key === 'published' ? '查看文章' : '查看稿件'}</a>
                ${canEdit ? `<a class="btn btn--sm btn--ghost" href="publish.html?edit=${encodeURIComponent(article.id)}">${key === 'rejected' ? '按意见修改' : '修改稿件'}</a>` : ''}
                ${key === 'rejected' ? `<span class="tiny muted">修改后将重新进入审核队列</span>` : ''}
              </div>
            </article>`;
          }).join('') : SN.empty(
            mine.length ? '这个状态下暂无稿件' : '还没有稿件',
            mine.length ? '切换上方状态查看其他稿件。' : '完成一次投稿后，审核进度与编辑意见会显示在这里。'
          )}
        </div>
        ${filtered.length > PAGE_SIZE ? SN.pagination(filtered.length, page, pages) : ''}
        <div class="row" style="margin:18px 0 54px"><a class="text-link" href="mailbox.html?section=notices&category=审核">查看审核通知 ${SN.icon('arrow')}</a><span class="tiny muted">站内通知与稿件状态保持同步。</span></div>
      </div>`;

    SN.qsa('[data-status]').forEach((button) => button.addEventListener('click', () => {
      status = button.dataset.status;
      page = 1;
      syncUrl();
      render();
    }));
    SN.bindPagination((next) => {
      page = next;
      syncUrl();
      render();
      const listEl = document.getElementById('manuscript-list');
      if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    if (highlightPending) {
      highlightPending = false;
      const target = document.querySelector('.manuscript-card.is-highlight');
      if (target) setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    }
  }

  window.SN_PAGE = function () {
    if (!SN.auth.isLoggedIn()) {
      document.getElementById('main').innerHTML = SN.auth.gate('登录后查看我的稿件', '登录后可以追踪投稿审核进度、查看编辑意见并修改重投。');
      return;
    }
    render();
  };
})();
