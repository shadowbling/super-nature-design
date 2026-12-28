(function () {
  const SN = window.SN;
  const d = SN.data;

  window.SN_PAGE = function () {
    const call = d.currentCall;
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head" style="padding-bottom:0;border-bottom:0">
        <div class="container">
          ${call ? `<div class="journal-hero">
            <div>${SN.callCover(call)}</div>
            <div>
              <p class="eyebrow">QUARTERLY / 季刊 · 本期征稿</p>
              <h1>${SN.esc(call.theme)}</h1>
              <p class="lead">${SN.esc(call.intro)}</p>
              <div class="jh-meta">
                <div><b>${SN.esc(call.issue)}</b><span>${SN.esc(call.season)}</span></div>
                <div><b>${SN.esc(call.editor)}</b><span>本期主编</span></div>
                <div class="jh-deadline"><b>${SN.esc(call.deadline ? call.deadline.replace(/-/g, '.') : '待定')}</b><span>${call.daysLeft != null ? '截稿日期 · 剩余 ' + call.daysLeft + ' 天' : '截稿日期待定'}</span></div>
              </div>
              <div class="jh-call-status"><span class="badge">征稿中</span><span>已接收 <b>${call.submitted}</b> 篇稿件审核中</span><span class="dot">·</span><span>尚未出刊</span></div>
              <div class="row" style="margin-top:22px"><button class="btn" type="button" data-open-call>应征本期季刊 ${SN.icon('arrow')}</button><a class="btn btn--ghost" href="#past">查看往期季刊</a></div>
            </div>
          </div>` : `<div class="panel" style="max-width:860px;margin-top:10px"><p class="eyebrow">QUARTERLY / 季刊</p><h2 style="font-size:26px;margin:10px 0">本期征稿暂未开启</h2><p class="small muted" style="line-height:1.9">编辑部正在准备下一期季刊。可以先浏览往期内容，新的征稿开启后会在这里公布。</p></div>`}
        </div>
      </section>

      <section class="section--tight" id="past">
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
