(function () {
  const SN = window.SN;
  const d = SN.data;

  window.SN_PAGE = function () {
    const publicArticles = d.articles.filter(SN.isPublicArticle);
    const featured = publicArticles.filter((a) => !SN.articleBlocked(a));
    const recs = featured.slice().sort((a, b) => SN.score(b.up, b.down) - SN.score(a.up, a.down)).slice(0, 6);
    const latest = featured.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    const call = d.currentCall;
    const totalReads = publicArticles.reduce((s, a) => s + (Number(a.views) || 0), 0);
    const authorCount = new Set(publicArticles.map((a) => a.ownerUserId || (a.author && (a.author.id || a.author.name))).filter(Boolean)).size;
    const zoneStats = {};
    for (const article of publicArticles) {
      if (!zoneStats[article.zone]) zoneStats[article.zone] = { count: 0, week: 0 };
      zoneStats[article.zone].count++;
      const time = new Date(article.publishedAt || article.date).getTime();
      if (Number.isFinite(time) && Date.now() - time <= 7 * 86400000) zoneStats[article.zone].week++;
    }

    const html = `
      <section class="hero">
        <div class="container hero-grid">
          <div class="hero-copy">
            <p class="eyebrow">FICTIONAL SETTING ARCHIVE · 虚构设定文献库</p>
            <h1>为虚构世界<br>建立<em>可引用</em>的坐标。</h1>
            <p class="lead">文学作品与影视作品中的虚幻设定，也应当有自己的设计理念、理论依据与文献脉络。在这里，作者上传设定，读者标注引用，编辑把它编成可以继续被写下去的档案。</p>
            <form class="hero-search" action="search.html" role="search">
              <label class="hero-search__type"><select name="type" aria-label="检索类型"><option value="all">全部</option><option value="title">标题</option><option value="author">作者</option><option value="no">文章编号</option><option value="keyword">关键词</option></select></label>
              <input name="q" placeholder="搜一个设定、一个作者，或一段编号…" aria-label="搜索关键词">
              <button type="submit">${SN.icon('search')}检索文献</button>
            </form>
            <nav class="hero-zones" aria-label="按分区浏览">
              <span>分区</span>
              ${d.zones.map((z) => `<a href="library.html?zone=${z.key}">${z.key} · ${SN.esc(z.name)}</a>`).join('')}
            </nav>
            <div class="hot-keywords"><span>热门检索</span><a href="search.html?q=魔法系统">魔法系统</a><a href="search.html?q=叙事学">叙事学</a><a href="search.html?q=地底世界">地底世界</a><a href="search.html?q=魔力回路">魔力回路</a><a href="search.html?q=论战">论战</a></div>
            <div class="hero-stats">
              <div class="hero-stat"><b>${SN.num(publicArticles.length)}</b><span>篇公开文献</span></div>
              <div class="hero-stat"><b>${SN.num(authorCount)}</b><span>位作者</span></div>
              <div class="hero-stat"><b>${d.journals.length}</b><span>期季刊</span></div>
              <div class="hero-stat"><b>${SN.num(totalReads)}</b><span>累计阅读</span></div>
            </div>
          </div>
          <aside class="hero-feature">
            ${call ? `<div class="feature-label"><span>本期季刊 · 征稿中</span><span>${SN.esc(call.issue)}</span></div>
            ${SN.callCover(call)}
            <div class="feature-caption">
              <h3>${SN.esc(call.theme)}</h3>
              <p>${SN.esc(call.intro)}</p>
              <p class="small muted" style="margin-top:8px">已接收 ${call.submitted} 篇稿件审核中 · ${call.deadline ? '截稿 ' + SN.esc(call.deadline.replace(/-/g, '.')) : '截稿日期待定'}</p>
              <div class="feature-meta"><span>${SN.esc(call.season)}</span><a class="text-link" href="journals.html">查看征稿 ${SN.icon('arrow')}</a></div>
            </div>` : `<div class="feature-label"><span>本期季刊</span></div>
            <div class="feature-caption">
              <h3>本期征稿暂未开启</h3>
              <p>编辑部正在准备下一期内容，可以先浏览往期季刊。</p>
              <div class="feature-meta"><a class="text-link" href="journals.html">查看季刊 ${SN.icon('arrow')}</a></div>
            </div>`}
          </aside>
        </div>
      </section>

      <section class="section--tight">
        <div class="container">
          <div class="section-head"><div><p class="eyebrow">FIVE ZONES</p><h2>五个分区，五种写法</h2></div><div class="side"><a class="text-link" href="library.html">进入文献库 ${SN.icon('arrow')}</a></div></div>
          <div class="zone-index">${d.zones.map((z) => {
            const stats = zoneStats[z.key] || { count: 0, week: 0 };
            return `
            <a class="zone-row" href="library.html?zone=${z.key}" style="--zone-ink:var(--${z.color})">
              <div class="zone-letter">${z.key}</div>
              <div><div class="z-title"><h3>${SN.esc(z.name)}</h3><span>${SN.esc(z.en)}</span></div><p>${SN.esc(z.desc)}</p></div>
              <div class="z-count"><b>${SN.num(stats.count)}</b><span>篇文献 · 本周 +${stats.week}</span></div>
              <div class="z-go"><span class="text-link">浏览 ${SN.icon('arrow')}</span></div>
            </a>`;
          }).join('')}</div>
        </div>
      </section>

      <section class="section">
        <div class="container home-split">
          <div>
            <div class="section-head">
              <div><p class="eyebrow">RECOMMENDED</p><h2>近期推荐</h2></div>
              <div class="side"><span class="small muted">按阅读量与评分综合推荐</span><a class="text-link" href="library.html">全部文献 ${SN.icon('arrow')}</a></div>
            </div>
            <div class="article-list">${recs.map((a, i) => SN.articleRow(a, i + 1)).join('')}</div>
          </div>
          <aside class="home-side">
            <div class="panel">
              <div class="side-title"><h3>最近入库</h3><span>LATEST</span></div>
              <div class="latest-list">${latest.map((a, i) => `
                <div class="latest-item"><span class="n">${String(i + 1).padStart(2, '0')}</span><div><h4><a href="${SN.articleHref(a)}" target="_blank" rel="noopener">${SN.esc(a.title)}</a></h4><div class="m">${SN.esc(a.no)} · ${SN.zone(a.zone).name}</div></div></div>`).join('')}</div>
            </div>
            <div class="panel">
              <div class="side-title"><h3>频道速递</h3><a class="text-link" href="channel.html">进入频道 ${SN.icon('arrow')}</a></div>
              <div>${d.posts.slice(0, 3).map((p) => `
                <div class="channel-post-row">${SN.avatar(p.author.name, p.author.color, 'sm')}<div><h4><a href="channel-post.html?id=${p.id}" target="_blank" rel="noopener">${SN.esc(p.title)}</a></h4><div class="m"><span>${SN.esc(p.author.name)}</span><span>${p.comments} 回复</span></div></div></div>`).join('')}</div>
            </div>
            <div class="quote-block"><p>“设定不是名词表，而是让读者相信‘做这件事要付出什么’的装置。”</p><cite>—— SN-A-20261212-8F3K · 用户10086</cite></div>
          </aside>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-head"><div><p class="eyebrow">QUARTERLY</p><h2>季刊</h2></div><div class="side"><span class="small muted">最近三期</span><a class="text-link" href="journals.html">查看往期 ${SN.icon('arrow')}</a></div></div>
          <div class="journal-strip">${d.journals.map((j) => SN.issueCard(j)).join('')}</div>
        </div>
      </section>

      <section class="section--tight">
        <div class="container channel-preview">
          <div>
            <div class="section-head"><div><p class="eyebrow">CHANNEL</p><h2>频道里，先随便聊聊</h2></div><a class="text-link" href="channel.html">全部帖子 ${SN.icon('arrow')}</a></div>
            <p class="lead" style="margin-bottom:20px">篇幅太小、算不上文章的内容，可以发在频道：吐槽、求助、灵感、失败设定，或者一句还没想清楚的暴论。</p>
            ${d.posts.slice(1, 4).map((p) => `
              <div class="channel-post-row">${SN.avatar(p.author.name, p.author.color, 'sm')}<div><h4><a href="channel-post.html?id=${p.id}" target="_blank" rel="noopener">${SN.esc(p.title)}</a></h4><div class="m"><span>${SN.esc(p.author.name)}</span><span>${p.views} 浏览</span><span>${p.comments} 回复</span></div></div></div>`).join('')}
          </div>
          <div>
            <div class="panel" style="padding:26px">
              <p class="eyebrow">OPEN CALL</p>
              ${call ? `<h3 style="font-size:24px;margin-bottom:8px">${SN.esc(call.season)}<br>「${SN.esc(call.theme)}」</h3>
              <p class="small muted" style="line-height:1.85;margin-bottom:18px">${SN.esc(call.intro)}${call.deadline ? ' 截止 ' + SN.esc(call.deadline.replace(/-/g, '.')) + '。' : ''}</p>
              <div class="progress" style="margin-bottom:10px"><span style="width:62%"></span></div>
              <div class="row-between small muted" style="margin-bottom:18px"><span>已收到 ${call.submitted} 篇应征</span><span>${call.daysLeft != null ? '还剩 ' + call.daysLeft + ' 天' : '征稿进行中'}</span></div>
              <button class="btn btn--block" type="button" data-open-call>应征本期季刊</button>
              <div class="divider-text" style="margin:18px 0">或者</div>
              <a class="text-link" href="journals.html">先看看征稿要求 ${SN.icon('arrow')}</a>` : `<h3 style="font-size:22px;margin-bottom:8px">本期征稿暂未开启</h3><p class="small muted" style="line-height:1.85;margin-bottom:18px">可以先去季刊主页看看往期内容，征稿开启后会在那里公布。</p><a class="text-link" href="journals.html">查看季刊主页 ${SN.icon('arrow')}</a>`}
            </div>
          </div>
        </div>
      </section>`;

    document.getElementById('main').innerHTML = html;

  };
})();
