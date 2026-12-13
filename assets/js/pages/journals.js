(function () {
  const SN = window.SN;
  const d = SN.data;

  window.SN_PAGE = function () {
    const j = d.journals[0];
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head" style="padding-bottom:0;border-bottom:0">
        <div class="container">
          <div class="journal-hero">
            <div>${SN.cover(j)}</div>
            <div>
              <p class="eyebrow">QUARTERLY / 季刊</p>
              <h1>${SN.esc(j.theme)}</h1>
              <p class="lead">${SN.esc(j.intro)}</p>
              <div class="jh-meta"><div><b>${SN.esc(j.issue)}</b><span>${SN.esc(j.season)}</span></div><div><b>${j.articles.length}</b><span>篇文章</span></div><div><b>${j.pages}</b><span>页</span></div><div><b>${SN.esc(j.editor)}</b><span>本期编辑</span></div></div>
              <div class="row" style="margin-top:22px"><a class="btn" href="journal.html?id=${j.id}">阅读本期 ${SN.icon('arrow')}</a><a class="btn btn--ghost" href="publish.html">应征下一期</a></div>
            </div>
          </div>
        </div>
      </section>

      <section class="section--tight">
        <div class="container">
          <div class="callout">
            <div><p class="eyebrow" style="color:#c9a15c">CALL FOR PAPERS · 2027 春季刊</p><h3>「传承与误读」正在征稿</h3><p>我们寻找那些被后来者读错、传错、却因此长出新枝的设定。截止 2027.01.20；文章通过常规审核后自动进入季刊评审。</p></div>
            <div><a class="btn" href="publish.html">投稿应征</a></div>
          </div>
        </div>
      </section>

      <section class="section--tight">
        <div class="container">
          <div class="section-head"><div><p class="eyebrow">PAST ISSUES</p><h2>往期季刊</h2></div><span class="small muted">每年四期 · 季末出刊</span></div>
          <div class="issue-grid">${d.journals.map((it) => SN.issueCard(it)).join('')}</div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-head"><div><p class="eyebrow">EDITORIAL</p><h2>季刊是怎么编出来的</h2></div></div>
          <div class="grid-3">
            <div class="panel"><p class="eyebrow">01 / 常规审核</p><h3 style="font-size:18px;margin-bottom:8px">先过文章审核</h3><p class="small muted" style="line-height:1.85">所有投稿先按分区标准审核。通过后才会进入季刊候选；未通过的文章不会因为应征季刊而被特殊对待。</p></div>
            <div class="panel"><p class="eyebrow">02 / 主题匹配</p><h3 style="font-size:18px;margin-bottom:8px">再判断是否切题</h3><p class="small muted" style="line-height:1.85">季刊编辑从候选池中挑选与当期主题相关的文章。收录与否不影响文章在文献库中的正常展示。</p></div>
            <div class="panel"><p class="eyebrow">03 / 编辑手记</p><h3 style="font-size:18px;margin-bottom:8px">最后写一篇手记</h3><p class="small muted" style="line-height:1.85">每期由一位编辑撰写手记，说明为什么选这些文章、它们之间有什么未说出口的争论。</p></div>
          </div>
        </div>
      </section>`;
  };
})();
