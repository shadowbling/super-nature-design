(function () {
  const SN = window.SN;

  window.SN_PAGE = function () {
    const main = document.getElementById('main');
    const scoring = (() => {
      const def = { k: 12.5, c: 15, gold: 8, warn: -5, lock: -8, min: 5 };
      try { const saved = JSON.parse(localStorage.getItem('sn_scoring_cfg') || 'null'); return saved ? Object.assign(def, saved) : def; } catch (e) { return def; }
    })();
    const num = (n) => n < 0 ? '−' + Math.abs(n) : String(n);
    main.innerHTML = `
      <section class="container about-hero">
          <div><p class="eyebrow">ABOUT / 关于</p><h1>虚构世界，<br>也值得有文献。</h1><p class="lead">Super Nature 是一个虚构设定文献库。我们相信，文学作品与影视作品中的虚幻设定，同样有自己的设计理念、理论依据与引用脉络。这里不是一个“设定百科”，而是一套让设定可以被标注、被反驳、被继续写下去的基础设施。</p></div>
          <div class="about-stamp">虚构设定<br>文献库<br>EST. 2024</div>
      </section>
      <div class="container about-layout" style="padding-top:34px">
        <aside class="about-nav"><a href="#about">关于本站</a><a href="#scoring">评分细则</a><a href="#identities">分区与身份</a><a href="#debate">论战规则</a><a href="#privacy">隐私</a><a href="#faq">常见问题</a><a href="#contact">联系编辑部</a></aside>
        <div class="about-content">
          <section class="about-block" id="about">
            <h2>为什么要有这个站</h2>
            <p>现实世界的设定有理论依据，也有文献可查。虚构世界的设定同样需要被认真对待：它决定了人物为什么做出选择，冲突为什么成立，读者为什么愿意相信。我们想把这种“可信”积累下来，而不是让每一代作者从零开始。</p>
            <p>因此，本站借用学术文献库的形式：文章有编号、有摘要、有关键词、有引用关系；但它不假装自己是学术期刊。它更像一个认真归档的编辑部，允许暴论、允许虚构身份、允许在评论区吵起来。</p>
          </section>

          <section class="about-block" id="scoring">
            <h2>评分细则 <span class="small muted" style="font-family:var(--sans);font-weight:400">试行版 · 2026.12</span></h2>
            <p>所有文章使用同一套评分公式。前台显示一位小数；判定精品、预警或锁定时，使用未四舍五入的原始数值。系统每 24 小时自动判定一次。</p>
            <div class="formula">
              <div class="big">Score = K × (U − D) / (U + D + C)</div>
              <div class="defs">U：有效赞数　　D：有效踩数<br>K = ${scoring.k}（刻度系数）　　C = ${scoring.c}（平滑常数）</div>
            </div>
            <div class="thresholds">
              <div class="threshold"><b>S &gt; ${scoring.gold} 且有效票数 ≥ ${scoring.min}</b><span>精品 · 显示“精品”标识，进入设定池候选</span></div>
              <div class="threshold"><b>${num(scoring.warn)} &lt; S &lt; ${scoring.gold}</b><span>正常稿件 · 正常展示</span></div>
              <div class="threshold"><b>S &lt; ${num(scoring.warn)} 且有效票数 ≥ ${scoring.min}</b><span>预警 · 通知作者，稿件保持可见，允许修改</span></div>
              <div class="threshold"><b>S &lt; ${num(scoring.lock)} 且有效票数 ≥ ${scoring.min}</b><span>锁定 · 对普通用户不可见，72 小时修改窗口</span></div>
            </div>
            <p style="margin-top:14px">有效总票数少于 ${scoring.min} 时，分数照常计算并显示，但不触发精品、预警、锁定中的任何一项，避免新稿被一两个早期票误伤。</p>
            <p class="small muted" style="margin-top:10px">评分参数与阈值由管理员在后台维护；每次修改都会记录版本与操作人。</p>
          </section>

          <section class="about-block" id="identities">
            <h2>分区与身份</h2>
            <div class="data-list">
              <div class="data-row"><dt>A 区 · 严肃文献</dt><dd>仅本尊身份；审核要求较高，双审；A 区未通过可降区至 B。</dd></div>
              <div class="data-row"><dt>B 区 · 指点江山</dt><dd>本尊或虚拟身份；观点、暴论、分析；允许降区投稿。</dd></div>
              <div class="data-row"><dt>C 区 · 设定分享</dt><dd>本尊或虚拟身份；wiki / 假文献格式；支持联合投稿。</dd></div>
              <div class="data-row"><dt>D 区 · 论战约稿</dt><dd>身份类别须与目标文章作者一致：本尊对本尊，虚拟对虚拟。</dd></div>
              <div class="data-row"><dt>E 区 · 轻松创作</dt><dd>本尊或虚拟身份；引用站内设定必须标注，不得干涉他人主时间线。</dd></div>
            </div>
          </section>

          <section class="about-block" id="debate">
            <h2>论战规则</h2>
            <p>对站内任何一篇文章，都可以写一篇 @ 作者的论战。论战不是举报，也不是人身攻击；它要求你针对论证本身，给出可被回应的反驳。</p>
            <p>发起论战时只允许输入目标文章编号；系统会校验目标是否存在、作者身份类别是否一致。目标已删除或隐藏时，编号变灰并标注“目标已消失”，发布页会弹窗提醒。</p>
          </section>

          <section class="about-block" id="privacy">
            <h2>隐私</h2>
            <p>浏览历史默认保留 90 天，仅自己可见，可随时关闭或清空。收藏夹默认私密；作者只能看到收藏总数，不会看到具体是谁收藏。邮箱仅用于登录与安全通知，不公开展示。</p>
            <p>本站为设计原型，当前页面中的账号、文章、评论与通知均为虚构示例，不会真实上传或持久化。</p>
          </section>

          <section class="about-block" id="faq">
            <h2>常见问题</h2>
            <div class="qa-item"><h3>访客能看全文吗？</h3><p>不能。访客可以阅读摘要与开头，点击“展开查看全文”后登录；登录用户直接查看全文，没有缩略。</p></div>
            <div class="qa-item"><h3>为什么我的文章在 A 区被拒，却建议投 B 区？</h3><p>A 区要求本尊身份与较高的论证密度。若文章更接近观点、分析或暴论，编辑会建议降区至 B；你也可以修改后重新投 A。</p></div>
            <div class="qa-item"><h3>修改文章后，阅读量会清零吗？</h3><p>不会。修改并重新发布后，文章会先隐藏并重新审稿；审核通过后恢复展示，原有阅读量与评论保留。</p></div>
            <div class="qa-item"><h3>季刊收录和文章审核是什么关系？</h3><p>两者独立。文章先通过常规审核，才会进入季刊候选；季刊不收录不影响文章在文献库的展示。</p></div>
            <div class="qa-item"><h3>可以删除自己的文章吗？</h3><p>可以。作者在阅读页使用“撤回”，确认后文章删除；引用它的文章会显示“目标已消失”。</p></div>
          </section>

          <section class="about-block" id="contact">
            <h2>联系编辑部</h2>
            <p>一般咨询：hello@supernature.example<br>审核与申诉：editor@supernature.example<br>季刊投稿：quarterly@supernature.example</p>
            <p class="small muted">我们通常会在 2 个工作日内回复。涉及具体文章的申诉，请在站内“设置 → 申诉”提交工单，以便附上文章编号。</p>
          </section>

          <div class="notice" style="margin-top:22px">本站为《Super Nature》设计原型 v3。所有名称、文章、身份与事件均为虚构示例，仅用于界面与交互评审。</div>
        </div>
      </div>`;

    SN.qsa('.about-nav a').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const target = document.querySelector(a.getAttribute('href'));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  };
})();
