(function () {
  const SN = window.SN;
  const d = SN.data;

  window.SN_PAGE = function () {
    const threads = [
      { a: SN.article('a13'), target: SN.article('a12'), replies: 11, heat: 86 },
      { a: SN.article('a12'), target: SN.article('a9'), replies: 16, heat: 74 },
      { a: SN.article('a11'), target: SN.article('a4'), replies: 21, heat: 91 }
    ];
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="container debate-hero">
        <div>
          <p class="eyebrow">DEBATE HALL / 论战大厅</p>
          <h1>为一条设定，<br>认真吵一架。</h1>
          <p>对站内任何一篇文章，都可以写一篇 @ 作者的论战。反驳时所用身份类别必须与目标文章作者一致：只有本尊能反驳本尊，只有虚拟身份能反驳虚拟身份。</p>
          <div class="row" style="margin-top:22px"><a class="btn btn--accent" href="publish.html?mode=debate">${SN.icon('flag')}发起论战</a><a class="btn btn--ghost" href="about.html#debate">论战规则</a></div>
        </div>
        <div class="debate-stats"><div><b>1,523</b><span>场论战</span></div><div><b>86</b><span>本周新增</span></div><div><b>62%</b><span>收到回应</span></div></div>
      </section>
      <div class="container channel-layout" style="padding-top:26px">
        <div>
          <div class="row-between" style="padding:14px 0;border-bottom:1px solid var(--rule)">
            <div class="tabs" style="border-bottom:0"><button class="tab is-active">全部论战</button><button class="tab">最新回应</button><button class="tab">最热</button><button class="tab">我参与的</button></div>
            <span class="small muted">按热度排序</span>
          </div>
          ${threads.map((t, idx) => `
            <div class="debate-thread">
              <div class="debate-thread__rail"><span></span></div>
              <div>
                <div class="debate-card">
                  <div class="debate-card__head">${SN.zoneTag('D')}<span>${SN.date(t.a.date)}</span><span>·</span><span>${t.replies} 条回应</span><span>·</span><span>热度 ${t.heat}</span></div>
                  <h3><a href="${SN.articleHref(t.a)}" target="_blank" rel="noopener">${SN.esc(t.a.title)}</a></h3>
                  <p>${SN.esc(t.a.abstract)}</p>
                  <div class="debate-card__foot"><span>${SN.avatar(t.a.author.name, t.a.author.color, 'sm')} ${SN.esc(t.a.author.name)} · ${t.a.author.kind === 'virtual' ? '虚拟身份' : '本尊'}</span><span>${SN.icon('heart')} ${t.a.up}</span><span>${SN.icon('comment')} ${t.a.comments}</span></div>
                </div>
                <div class="debate-card debate-reply" style="background:var(--surface-2)">
                  <div class="debate-card__head"><span class="tiny mono dim">回应</span><a href="${SN.articleHref(t.target)}" target="_blank" rel="noopener" style="color:var(--ink-3)">${SN.esc(t.target.no)} · ${SN.esc(t.target.title)}</a></div>
                  <p style="font-size:11.5px">目标作者：${SN.esc(t.target.author.name)}（${t.target.author.kind === 'virtual' ? '虚拟身份' : '本尊'}）· 身份类别一致，论战关系已建立。</p>
                </div>
              </div>
            </div>`).join('')}
          ${SN.pagination(1523, 1, 8)}
        </div>
        <aside class="home-side">
          <div class="panel">
            <div class="side-title"><h3>论战规则</h3><span>RULES</span></div>
            <div class="data-list"><div class="data-row"><dt>发起方式</dt><dd>只输入目标文章编号</dd></div><div class="data-row"><dt>身份匹配</dt><dd>本尊对本尊，虚拟对虚拟</dd></div><div class="data-row"><dt>目标消失</dt><dd>编号变灰，标注“目标已消失”</dd></div><div class="data-row"><dt>回应</dt><dd>可继续 @ 回应对手</dd></div></div>
            <a class="text-link" style="margin-top:12px" href="about.html#debate">完整规则 ${SN.icon('arrow')}</a>
          </div>
          <div class="panel">
            <div class="side-title"><h3>本周最热</h3><span>HOT</span></div>
            ${threads.slice().sort((a, b) => b.heat - a.heat).map((t, i) => `<a style="display:flex;gap:9px;padding:10px 0;border-bottom:1px solid var(--rule)" href="${SN.articleHref(t.a)}" target="_blank" rel="noopener"><span class="mono tiny dim">${String(i + 1).padStart(2, '0')}</span><span style="font-size:11px;line-height:1.6">${SN.esc(t.a.title)}</span></a>`).join('')}
          </div>
          <div class="quote-block"><p>“驳斥一个观点，不等于驳斥一个人。请把火力对准论证。”</p><cite>—— 论战大厅守则 · 第一条</cite></div>
        </aside>
      </div>`;

    SN.qsa('.tab').forEach((tab) => tab.addEventListener('click', () => {
      SN.qsa('.tab').forEach((t) => t.classList.remove('is-active'));
      tab.classList.add('is-active');
      SN.toast('已切换到「' + tab.textContent + '」（演示）');
    }));
  };
})();
