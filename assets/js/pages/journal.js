(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const j = d.journals.find((x) => x.id === params.get('id')) || d.journals[0];

  window.SN_PAGE = function () {
    const arts = j.articles.map((id) => SN.article(id)).filter(Boolean);
    const effect = d.config && d.config.blockJournalEffect === 'notice' ? 'notice' : 'fold';
    const blockedCount = arts.filter((a) => SN.articleBlocked(a)).length;
    const main = document.getElementById('main');
    main.innerHTML = `
      <div class="article-top"><div class="container"><span class="crumb"><a href="index.html">首页</a><span>/</span><a href="journals.html">季刊</a><span>/</span><span class="cur">${SN.esc(j.season)}</span></span></div></div>
      <div class="container">
        <div class="journal-detail-head">
          <div>${SN.cover(j)}</div>
          <div>
            <p class="eyebrow">${SN.esc(j.season)} · ${SN.esc(j.issue)}</p>
            <h1>${SN.esc(j.theme)}</h1>
            <p class="lead" style="margin-top:10px">${SN.esc(j.intro)}</p>
            <div class="jd-meta"><span>出刊 ${SN.date(j.date)}</span><span>${j.pages} 页</span><span>${arts.length} 篇文章${blockedCount ? (effect === 'fold' ? `（${blockedCount} 篇已折叠）` : `（${blockedCount} 篇来自拉黑作者）`) : ''}</span><span>编辑 ${SN.esc(j.editor)}</span><span>${SN.esc(j.en)}</span></div>
          </div>
        </div>

        <div class="journal-detail-layout">
          <div class="panel panel--flush">
            <div class="panel-head" style="padding:18px 22px;margin:0"><h3>本期目录</h3><span class="small muted">CONTENTS</span></div>
            ${blockedCount ? `<div class="notice" style="margin:14px 22px 0">${effect === 'fold' ? `有 ${blockedCount} 篇文章因你的拉黑设置被折叠。` : `有 ${blockedCount} 篇文章来自你拉黑的作者，当前设置为仅提示、不折叠。`}<a class="text-link" href="settings.html#blocks">前往设置解除拉黑 ${SN.icon('arrow')}</a></div>` : ''}
            ${arts.map((a, i) => {
              const blocked = SN.articleBlocked(a);
              const body = `<span class="page-no">${String((i + 1) * 18).padStart(3, '0')}</span>
                <div class="toc-main"><div class="toc-kicker">${blocked && effect === 'notice' ? '<span class="badge badge--ink">已拉黑作者</span>' : ''}${SN.zoneTag(a.zone)}<span>${SN.esc(a.author.name)}</span><span>·</span><span>${a.author.kind === 'virtual' ? '虚拟身份' : '本尊'}</span></div><h3>${SN.esc(a.title)}</h3><p>${SN.esc(a.abstract)}</p></div>
                <span class="toc-score">${SN.score(a.up, a.down).toFixed(1)}</span>`;
              if (blocked && effect === 'fold') {
                return `<details class="toc-folded" style="border-top:1px solid var(--rule)"><summary style="padding:14px 22px;cursor:pointer;color:var(--ink-3);font-size:11px">第 ${i + 1} 篇 · 因拉黑设置已折叠，点击展开</summary><a class="issue-toc-item" href="${SN.articleHref(a)}" target="_blank" rel="noopener" style="border-top:1px solid var(--rule)">${body}</a></details>`;
              }
              return `<a class="issue-toc-item" href="${SN.articleHref(a)}" target="_blank" rel="noopener">${body}</a>`;
            }).join('')}
          </div>
          <aside class="journal-detail-side">
            <div class="panel">
              <p class="eyebrow">EDITOR'S NOTE</p>
              <h3 style="font-size:18px;margin-bottom:8px">关于“边界与代价”</h3>
              <p class="small muted" style="line-height:1.9">本期我们想讨论的不是“设定有多大”，而是“设定有多重”。一个世界愿意为什么付出代价，决定了它能不能被后来者继续写下去。</p>
              <p class="small muted" style="line-height:1.9;margin-top:8px">感谢六位作者把未完成的想法交给我们。也感谢每一位在评论区认真反驳的读者——你们让这些设定没有停在原地。</p>
              <p class="small" style="margin-top:12px;color:var(--ink-3)">—— ${SN.esc(j.editor)}，2026 年冬</p>
            </div>
            <div class="panel">
              <h3 style="font-size:14px;margin-bottom:8px">本期信息</h3>
              <dl class="data-list"><div class="data-row"><dt>期号</dt><dd>${SN.esc(j.issue)}</dd></div><div class="data-row"><dt>出刊</dt><dd>${SN.date(j.date)}</dd></div><div class="data-row"><dt>页数</dt><dd>${j.pages}</dd></div><div class="data-row"><dt>编辑</dt><dd>${SN.esc(j.editor)}</dd></div><div class="data-row"><dt>下一期</dt><dd>2027 春季刊 · 传承与误读</dd></div></dl>
            </div>
            <div class="notice">季刊收录与文章审核相互独立。文章通过常规审核后，才会进入季刊评审。</div>
          </aside>
        </div>
      </div>`;
  };
})();
