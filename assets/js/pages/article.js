(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const id = params.get('id') || 'a1';
  const article = SN.article(id);
  if (!article) {
    window.SN_PAGE = function () {
      const main = document.getElementById('main');
      main.innerHTML = `<div class="container" style="padding:80px 0">${SN.empty('文章不存在或暂不可见', '它可能已被删除，或因评分锁定只对作者可见。')}<div class="row" style="justify-content:center;margin-top:12px"><a class="btn" href="library.html">返回文献库</a></div></div>`;
    };
    return;
  }
  let guest = params.get('guest') === '1' || !SN.auth.isLoggedIn();
  const owner = SN.auth.isLoggedIn() && (params.get('owner') === '1' || article.isOwner);
  const fallbackComments = [
    { name: '帕拉拉', color: 'c2', time: '2 小时前', text: '“可引用性不是学术化的装饰，而是让后来者能够安全误读的基础设施”——这句我想抄进下一期编辑手记。', likes: 12, replies: [
      { name: '用户10086', color: 'c1', time: '1 小时前', text: '抄，记得标注来源。', likes: 2 }
    ] },
    { name: '黑猫不睡', color: 'c3', time: '3 小时前', text: '有一个小问题：如果作者本人后来修改了设定，旧文章的引用关系要不要保留？现在的编号体系好像没有版本号。', likes: 8, replies: [] },
    { name: '绿叶教授', color: 'c3', time: '5 小时前', text: '同意代价那一段，但“灵力像体力、魔力像信用”这个二分有点太干净了。西幻里也有把魔力写成天赋血脉的。', likes: 5, replies: [
      { name: '用户10086', color: 'c1', time: '4 小时前', text: '是的，文中是理想型，不是历史分期。后面会补一段边界说明。', likes: 3 }
    ] },
    { name: '某位炼金学者', color: 'c4', time: '昨天 22:14', text: '从实验记录的角度看，“代价”最好能被计量，否则读者无法判断一次选择到底有多重。', likes: 3, replies: [] }
  ];
  if (SN.apiMode) fallbackComments.length = 0;
  const commentScope = 'article:' + article.id;
  let comments = SN.store ? SN.store.getComments(commentScope, fallbackComments) : fallbackComments;
  const initialStats = SN.store ? SN.store.stats(article) : { me: null, up: article.up, down: article.down };
  let liked = initialStats.me === 'up';
  let disliked = initialStats.me === 'down';
  let revisions = [];
  let revisionsLoaded = false;
  let saved = SN.store ? SN.store.isFavorite(article.id) : false;
  const followTarget = SN.store ? SN.store.followTargetOfAuthor(article.author) : null;
  const canSubscribe = !!followTarget && followTarget !== SN.auth.currentUserId();
  let subscribed = canSubscribe && SN.store ? SN.store.isFollowing(followTarget) : false;

  function saveComments() {
    if (SN.store) SN.store.setComments(commentScope, comments);
  }

  function commentCount() {
    return comments.reduce((n, c) => n + 1 + (c.replies || []).length, 0);
  }

  function commentsChanged() {
    saveComments();
    const el = document.getElementById('comment-count');
    if (el) el.textContent = commentCount();
  }

  function relationHtml(entries, label) {
    if (!entries || !entries.length) return '';
    return `<div class="article-rel"><h4>${label}</h4>${entries.map((entry) => {
      const ref = typeof entry === 'string' ? { id: entry } : (entry || {});
      const rid = ref.id || ref.no || '';
      const r = SN.article(rid);
      const version = ref.version ? `<span class="badge badge--ink" title="引用时锁定的目标版本">v${SN.esc(ref.version)}</span>` : '';
      if (!r) {
        const missingTitle = ref.title ? `${ref.title}${ref.version ? ' · 引用版本 v' + ref.version : ''}` : '目标已消失';
        return `<span class="relation-dead"><span class="mini-no">${SN.esc(ref.no || rid)}</span><span>${SN.esc(missingTitle)}</span></span>`;
      }
      return `<a href="${SN.articleHref(r)}" target="_blank" rel="noopener"><span class="mini-no">${SN.esc(r.no)}</span><span>${SN.esc(ref.title || r.title)} ${version}</span></a>`;
    }).join('')}</div>`;
  }

  function bodyHeadings() {
    if (article.body) return article.body.filter((b) => b.t === 'h2').map((b) => b.x);
    return [];
  }

  function revisionListHtml() {
    if (!revisions.length) return '<p class="small muted">暂无修订记录。</p>';
    return `<div style="display:flex;flex-direction:column;gap:9px">${revisions.slice(0, 8).map((revision) => `<div style="display:flex;gap:8px;align-items:flex-start"><span class="badge badge--ink" style="flex:none">v${revision.version}</span><div><div style="font-size:11px;line-height:1.6;color:var(--ink-2)">${SN.esc(revision.changeNote || '内容修订')}</div><div class="tiny muted" style="margin-top:2px">${SN.date(revision.createdAt)}${revision.editor ? ' · ' + SN.esc(revision.editor) : ''}${revision.status === 'pending' ? ' · 待审核' : ''}</div></div></div>`).join('')}</div>`;
  }

  async function loadRevisions() {
    if (revisionsLoaded || !SN.apiMode || !article.revision || article.revision.revisionCount < 2) return;
    revisionsLoaded = true;
    try {
      const res = await fetch(SN.apiRoot + '/articles/' + encodeURIComponent(article.id) + '/revisions', {
        headers: { 'X-Requested-With': 'SuperNature', 'Accept': 'application/json' }, credentials: 'same-origin'
      });
      if (!res.ok) return;
      const payload = await res.json();
      revisions = payload.revisions || [];
      const list = document.getElementById('revision-list');
      if (list) list.innerHTML = revisionListHtml();
    } catch (error) { /* 保留当前文章视图 */ }
  }

  function render() {
    const stats = SN.store ? SN.store.stats(article) : { me: null, up: article.up, down: article.down };
    liked = stats.me === 'up';
    disliked = stats.me === 'down';
    saved = SN.store ? SN.store.isFavorite(article.id) : false;
    subscribed = canSubscribe && SN.store ? SN.store.isFollowing(followTarget) : false;
    const status = SN.statusOf(stats.up, stats.down, article.manualQualityState);
    const score = status.score;
    const scoringRule = (SN.data && SN.data.scoring) || {};
    const scoreK = Number.isFinite(Number(scoringRule.k)) ? Number(scoringRule.k) : 12.5;
    const scoreC = Number.isFinite(Number(scoringRule.c)) ? Number(scoringRule.c) : 15;
    const minVotes = Number.isFinite(Number(scoringRule.min)) ? Number(scoringRule.min) : 5;
    const isNewArticle = (stats.up + stats.down) < minVotes;
    const headings = bodyHeadings();
    const z = SN.zone(article.zone);
    const hasBody = !!(article.body && article.body.length);
    const fullBody = hasBody ? SN.articleBody(article) : '<div class="notice">该文章尚未提供正文内容，目前仅显示摘要。</div>';
    const me = SN.auth.user();
    const reading = (me && me.preferences && me.preferences.reading) || {};
    const bodyClass = [
      reading.fontSize === 'small' ? 'article-body--small' : reading.fontSize === 'large' ? 'article-body--large' : '',
      reading.serif === false ? 'article-body--sans' : ''
    ].filter(Boolean).join(' ');
    const downloadHref = article.sourceFileId ? '/api/files/' + encodeURIComponent(article.sourceFileId) + '/raw?download=1' : '';
    const canDownload = !!downloadHref && (article.download || owner);
    document.title = article.title + ' · Super Nature';
    const guestTeaser = hasBody
      ? article.body.filter((b) => b.t === 'p').slice(0, 2).map((b) => `<p>${SN.esc(b.x)}</p>`).join('')
      : '';
    const main = document.getElementById('main');
    main.innerHTML = `
      <div class="article-top"><div class="container"><span class="crumb"><a href="index.html">首页</a><span>/</span><a href="library.html">文献库</a><span>/</span><a href="library.html?zone=${article.zone}">${z.key} 区 · ${z.name}</a><span>/</span><span class="cur">${SN.esc(article.no)}</span></span></div></div>
      <div class="container article-layout${guest ? ' article-layout--guest' : ''}">
        ${guest ? '' : `<aside class="article-toc">
          <h4>目录 / CONTENTS</h4>
          <div id="toc">${headings.length ? headings.map((h, i) => `<a href="#sec-${i + 1}">${SN.esc(h)}</a>`).join('') : '<span class="tiny muted">暂无正文目录</span>'}</div>
          <div class="toc-progress" id="toc-progress">阅读进度 00%</div>
        </aside>`}

        <div class="article-center">
          <article class="article-paper">
            <div class="article-paper__kicker">${SN.zoneTag(article.zone)}${article.journal ? `<a class="badge badge--gold" href="journals.html">${SN.esc(article.journal)}</a>` : ''}<span class="status ${status.label === '精品' ? 'status--gold' : status.label === '预警' ? 'status--warn' : ''}">${status.label}</span>${article.revision ? `<span class="tiny muted">v${article.revision.versionNo}</span>` : ''}</div>
            <h1>${SN.esc(article.title)}</h1>
            ${article.subtitle ? `<p class="article-subtitle">${SN.esc(article.subtitle)}</p>` : ''}
            <div class="article-byline">
              ${SN.avatar(article.author.name, article.author.color, 'lg')}
              <div class="who"><strong><a href="${SN.authorHref(article.author)}" target="_blank" rel="noopener">${SN.esc(article.author.name)}</a></strong><span>${article.author.kind === 'virtual' ? '虚拟身份' : '本尊身份'} · ${SN.date(article.date)} 投稿</span></div>
              <div class="meta"><span>${SN.num(article.views)} 阅读</span><span>${article.comments} 评论</span><span>${stats.up} 赞 · ${stats.down} 踩</span></div>
            </div>
            ${(article.coauthors || []).length ? `<div class="article-coauthors" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px"><span class="tiny muted">联合投稿</span>${article.coauthors.map((c) => `<a class="text-link" href="${SN.authorHref(c)}" target="_blank" rel="noopener">${SN.esc(c.name)}</a>`).join('<span class="tiny dim">·</span>')}</div>` : ''}

            <div class="article-abstract"><h4>摘要 / ABSTRACT</h4><p>${SN.esc(article.abstract)}</p></div>
            <div class="article-keywords"><span>关键词 / KEYWORDS</span><div>${article.tags.map((t) => `<a class="tag" href="library.html?tag=${encodeURIComponent(t)}">${SN.esc(t)}</a>`).join('')}</div></div>

            <div class="article-body${bodyClass ? ' ' + bodyClass : ''}">${guest ? (hasBody ? guestTeaser : '<div class="notice">该文章尚未提供正文内容，目前仅显示摘要。</div>') : fullBody}</div>

            ${guest && hasBody ? `<div class="article-gate"><h3>登录后展开全文</h3><p>访客可以阅读摘要与开头。登录后可查看全文、参与评论与论战，并收藏这篇文章。</p><button class="btn btn--accent" data-gate-login>登录 / 注册</button></div>` : ''}

            ${owner ? `<div class="notice" style="margin-top:24px">你正在以作者视图阅读自己的文章。作者视图不显示点赞、点踩，改为撤回与修改。</div>` : ''}

            <div class="article-actions">
              ${owner ? `<a class="btn btn--ghost" href="publish.html?edit=${article.id}">${SN.icon('edit')}修改并重新送审</a><button class="btn btn--ghost" data-withdraw>${SN.icon('trash')}撤回文章</button>${canDownload ? `<a class="btn btn--ghost" href="${downloadHref}">${SN.icon('download')}下载源文件</a>` : ''}<span class="grow"></span><button class="btn" type="button" data-open-call="${article.id}">${SN.icon('layers')}应征本期季刊</button>` : `
                <button class="btn btn--ghost ${liked ? 'is-on' : ''}" data-vote="up" title="点赞计为一张有效票，参与评分与质量状态判定">${SN.icon('heart')} 赞（投票） <span data-up>${stats.up}</span></button>
                <button class="btn btn--ghost ${disliked ? 'is-on' : ''}" data-vote="down" title="点踩计为一张有效票，参与评分与质量状态判定">${SN.icon('arrowDown')} 踩（投票） <span data-down>${stats.down}</span></button>
                <button class="btn btn--ghost ${saved ? 'is-on' : ''}" data-save>${SN.icon('bookmark')}${saved ? '已收藏' : '收藏'}</button>
                <button class="btn btn--ghost ${subscribed ? 'is-on' : ''}" data-subscribe${canSubscribe ? '' : ' disabled'}>${SN.icon('bell')}${!canSubscribe ? '作者是你' : subscribed ? '已订阅' : '订阅'}</button>
                ${canDownload ? `<a class="btn btn--ghost" href="${downloadHref}">${SN.icon('download')}下载源文件</a>` : ''}
                <a class="btn btn--ghost" href="publish.html?target=${encodeURIComponent(article.no)}&mode=debate">${SN.icon('flag')}发起论战</a>
                <button class="btn btn--quiet" data-report>${SN.icon('flag')}举报</button>
                <div class="tiny muted" style="flex-basis:100%;margin-top:4px;line-height:1.8">赞与踩都计为有效票，参与评分与质量状态判定。有效票数未满 ${minVotes} 票时仅显示“新稿”，分数仍按当前规则计算。 <a class="text-link" href="about.html#scoring">查看评分规则 ${SN.icon('arrow')}</a></div>
              `}
            </div>

            <div class="article-foot">
              <div class="license">本文为原创设定文献，首发于 Super Nature，采用“署名—非商业性使用—相同方式共享”协议。${article.download && downloadHref ? '作者已允许下载源文件。' : '作者未开放源文件下载。'} 转载须标注文章编号与原文链接。</div>
              <div class="cite-row"><span class="small muted">引用格式已按 GB/T 7714 风格生成</span><button class="btn btn--ghost btn--sm" data-copy-cite>复制引用格式</button></div>
            </div>
          </article>

          <section class="comment-section">
            <div class="section-head"><div><p class="eyebrow">DISCUSSION</p><h2>评论 <span class="small muted" style="font-family:var(--sans);font-weight:400"><span id="comment-count">${commentCount()}</span> 条</span></h2></div><span class="small muted">按热度排序</span></div>
            <div class="comment-form">${SN.avatar(SN.auth.user() ? SN.auth.user().name : '访客', SN.auth.user() ? SN.auth.user().color : 'c1')}<div style="flex:1"><textarea class="textarea" id="comment-input" placeholder="写下你的看法。引用他人观点时，请标注文章编号。"></textarea><div class="cf-foot"><span class="tiny muted">请友善讨论。引用他人观点时，请标注文章编号。</span><button class="btn btn--sm" data-comment>发表评论</button></div></div></div>
            <div id="comment-list" style="margin-top:6px"></div>
          </section>
        </div>

        <aside class="article-side">
          <div class="panel">
            <h4>评分 / SCORE</h4>
            <div class="score-box" style="padding:14px;gap:14px"><div class="score-box__num" style="font-size:38px">${score.toFixed(1)}</div><div class="score-box__meta"><div>${status.label} · 有效票 ${stats.up + stats.down}</div><div class="score-box__bar"><span style="width:${Math.max(4, Math.min(100, (score + scoreK) / (2 * scoreK) * 100))}%"></span></div><div>K=${scoreK} · C=${scoreC}</div></div></div>
            <dl class="data-list" style="margin-top:12px"><div class="data-row"><dt>有效赞</dt><dd>${stats.up}</dd></div><div class="data-row"><dt>有效踩</dt><dd>${stats.down}</dd></div><div class="data-row"><dt>总票数</dt><dd>${stats.up + stats.down}</dd></div><div class="data-row"><dt>状态</dt><dd>${status.label}</dd></div></dl>
            ${isNewArticle ? `<p class="tiny muted" style="line-height:1.7;margin:8px 0 0">票数未满 ${minVotes}，当前分数仅作预览，不触发精品、预警或锁定。</p>` : ''}
            <a class="text-link" style="margin-top:10px" href="about.html#scoring">评分细则 ${SN.icon('arrow')}</a>
          </div>
          ${article.journal ? `<div class="panel"><h4>收录于</h4><p class="serif" style="font-size:16px;line-height:1.5;margin-bottom:8px">${SN.esc(article.journal)}</p><p class="small muted" style="line-height:1.7;margin-bottom:10px">本期主题：边界与代价</p><a class="text-link" href="journals.html">查看目录 ${SN.icon('arrow')}</a></div>` : ''}
          <div class="panel">
            <h4>关系 / RELATIONS</h4>
            ${relationHtml(article.citedRefs && article.citedRefs.length ? article.citedRefs : article.cited, '引用') || '<p class="small muted">本文暂未引用站内文章。</p>'}
            ${relationHtml(article.citedBy, '被引用') || '<p class="small muted" style="margin-top:8px">暂无文章引用本文。</p>'}
          </div>
          ${article.revision && article.revision.revisionCount > 1 ? `<div class="panel" id="revision-panel"><h4>修订记录 / VERSIONS</h4><div id="revision-list">${revisions.length ? revisionListHtml() : '<p class="small muted">正在读取修订记录…</p>'}</div></div>` : ''}
          <div class="panel">
            <h4>作者</h4>
            <div class="row" style="gap:10px">${SN.avatar(article.author.name, article.author.color)}<div><strong style="font-size:11px">${SN.esc(article.author.name)}</strong><div class="tiny muted">${article.author.kind === 'virtual' ? '虚拟身份' : '本尊身份'}</div></div></div>
            <a class="text-link" style="margin-top:10px" href="${SN.authorHref(article.author)}" target="_blank" rel="noopener">${article.author.kind === 'virtual' ? '查看身份主页' : '查看作者主页'} ${SN.icon('arrow')}</a>
          </div>
          ${owner ? '' : `<div class="notice">本文属于 ${z.key} 区。${z.key === 'A' ? 'A 区只接受本尊身份投稿，审核标准较严。' : z.key === 'D' ? '论战文章须与目标文章的作者身份类别一致。' : '如发现分区不符，可通过举报告知编辑。'}</div>`}
        </aside>
      </div>`;

    /* heading ids + toc */
    const h2s = SN.qsa('.article-body h2');
    h2s.forEach((h, i) => { h.id = 'sec-' + (i + 1); });
    const toc = document.getElementById('toc');
    if (toc) {
      toc.innerHTML = h2s.map((h, i) => `<a href="#${h.id}">${SN.esc(h.textContent)}</a>`).join('');
    }

    /* interactions */
    const gate = SN.qs('[data-gate-login]');
    if (gate) gate.addEventListener('click', () => SN.openLogin('login', () => {
      location.href = 'article.html?id=' + encodeURIComponent(article.id);
    }));
    SN.qsa('[data-vote]').forEach((btn) => btn.addEventListener('click', () => {
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      const next = SN.store ? SN.store.toggleReaction(article.id, btn.dataset.vote, article.up, article.down) : null;
      render();
      if (next) SN.toast(next.me === 'up' ? '已点赞' : next.me === 'down' ? '已点踩' : btn.dataset.vote === 'up' ? '已取消点赞' : '已取消点踩');
    }));
    const save = SN.qs('[data-save]');
    if (save) save.addEventListener('click', () => {
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      const next = SN.store ? SN.store.toggleFavorite(article.id) : !saved;
      render();
      SN.toast(next ? '已加入收藏夹' : '已取消收藏');
    });
    const sub = SN.qs('[data-subscribe]');
    if (sub) sub.addEventListener('click', () => {
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      if (!canSubscribe) { SN.toast('这是你自己的文章，无需订阅'); return; }
      const next = SN.store ? SN.store.toggleFollow(followTarget) : !subscribed;
      render();
      SN.toast(next ? '已订阅作者，已加入关注列表' : '已取消订阅');
    });
    const report = SN.qs('[data-report]');
    if (report) report.addEventListener('click', () => SN.openReportModal({ targetType: 'article', targetId: article.id, label: article.title }));
    const withdraw = SN.qs('[data-withdraw]');
    if (withdraw) withdraw.addEventListener('click', () => {
      SN.openModal(`<h2>撤回这篇文章？</h2><p class="m-sub">撤回后文章将被删除，阅读页与引用关系会显示“目标已消失”。此操作不可撤销。</p><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" data-close>取消</button><button class="btn btn--accent" data-confirm-withdraw>确认撤回</button></div>`);
      const confirm = SN.qs('[data-confirm-withdraw]');
      if (confirm) confirm.addEventListener('click', async () => {
        if (SN.apiMode) {
          try {
            await SN.api.del('/api/articles/' + encodeURIComponent(article.id));
            SN.closeModal();
            SN.toast('文章已撤回');
            setTimeout(() => { location.href = 'profile.html'; }, 600);
          } catch (error) { SN.toast(error.message || '撤回失败'); }
          return;
        }
        SN.closeModal(); SN.toast('文章已撤回（演示）');
      });
    });
    const copyCite = SN.qs('[data-copy-cite]');
    if (copyCite) copyCite.addEventListener('click', () => {
      const cite = article.author.name + '．' + article.title + '［J/OL］．Super Nature，' + article.no + '．';
      try { navigator.clipboard.writeText(cite); } catch (e) { /* ignore */ }
      SN.toast('引用格式已复制');
    });
    if (SN.mountComments) SN.mountComments('comment-list', comments, commentsChanged, { type: 'article', id: article.id });
    const commentBtn = SN.qs('[data-comment]');
    const commentInput = document.getElementById('comment-input');
    if (commentBtn && commentInput) commentBtn.addEventListener('click', async () => {
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      const text = commentInput.value.trim();
      if (!text) { SN.toast('请先写下评论'); commentInput.focus(); return; }
      if (SN.apiMode) {
        try {
          const res = await SN.api.post('/api/articles/' + encodeURIComponent(article.id) + '/comments', { content: text });
          comments.splice(0, comments.length, ...(res.comments || []));
          commentInput.value = '';
          commentsChanged();
          if (SN.mountComments) SN.mountComments('comment-list', comments, commentsChanged, { type: 'article', id: article.id });
          SN.toast('评论已发布');
        } catch (error) { SN.toast(error.message || '评论失败'); }
        return;
      }
      const me = SN.auth.user();
      comments.push({ name: me ? me.name : '用户', color: me ? me.color : 'c1', time: '刚刚', text, likes: 0, replies: [] });
      commentInput.value = '';
      commentsChanged();
      if (SN.mountComments) SN.mountComments('comment-list', comments, commentsChanged, { type: 'article', id: article.id });
      SN.toast('评论已发布');
    });

    /* reading progress */
    const progress = document.getElementById('toc-progress');
    const onScroll = () => {
      if (!progress) return;
      const paper = SN.qs('.article-paper');
      if (!paper) return;
      const rect = paper.getBoundingClientRect();
      const total = paper.offsetHeight - window.innerHeight * 0.4;
      const read = Math.min(1, Math.max(0, (-rect.top + window.innerHeight * 0.25) / total));
      progress.textContent = '阅读进度 ' + String(Math.round(read * 100)).padStart(2, '0') + '%';
    };
    window.removeEventListener('scroll', window._snArticleScroll || (() => {}));
    window._snArticleScroll = onScroll;
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  function reportModal() {
    SN.openModal(`<h2>举报这篇文章</h2><p class="m-sub">请选择举报类型。编辑会在 24 小时内处理，处理结果会通过站内信通知你。</p>
      <form class="auth-form" data-report-form><div class="field"><label>举报类型</label><select class="select"><option>违规内容</option><option>分区不符</option><option>转载未声明</option><option>评分异常</option><option>其他</option></select></div>
      <div class="field"><label>补充说明</label><textarea class="textarea" placeholder="请具体说明问题所在，便于编辑核查。" style="min-height:96px"></textarea></div>
      <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">提交举报</button></div></form>`);
    const form = SN.qs('[data-report-form]');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); SN.closeModal(); SN.toast('举报已提交，工单号 R-20261213-08'); });
  }

  let historyRecorded = false;
  function recordHistory() {
    if (historyRecorded || !SN.apiMode || guest || !SN.auth.isLoggedIn()) return;
    historyRecorded = true;
    SN.api.get('/api/articles/' + encodeURIComponent(article.id)).catch(() => { historyRecorded = false; });
  }

  window.SN_PAGE = function () {
    render();
    recordHistory();
    loadRevisions();
  };
})();
