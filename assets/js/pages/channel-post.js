(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const post = d.posts.find((p) => p.id === params.get('id')) || d.posts[0];
  const fallbackComments = [
    { name: '用户10086', color: 'c1', time: '1 小时前', text: '蒙太奇的关键不是碎，而是碎片之间必须有可以被读者自行缝合的缝。否则就只是作者在故弄玄虚。', likes: 9, replies: [] },
    { name: '帕拉拉', color: 'c2', time: '2 小时前', text: 'SN-A-20261212-8F3K 的注释部分确实很像档案。不过那篇的正文还是太“论文”了，蒙太奇感主要来自引文。', likes: 5, replies: [
      { name: '黑猫不睡', color: 'c3', time: '1 小时前', text: '同意，正文和注释是两种声音。下次想试试让注释反过来推翻正文。', likes: 2 }
    ] },
    { name: '绿叶教授', color: 'c3', time: '3 小时前', text: '补充一篇：SN-C-20261205-6M4P。失败批次记录写得像实验日志，但读到最后会发现顺序被作者动过。', likes: 4, replies: [] }
  ];
  if (SN.apiMode) fallbackComments.length = 0;
  const scope = 'channel:' + post.id;
  let comments = SN.store ? SN.store.getComments(scope, fallbackComments) : fallbackComments;

  function saveComments() {
    if (SN.store) SN.store.setComments(scope, comments);
  }

  function commentsChanged() {
    saveComments();
    const count = document.getElementById('channel-comment-count');
    if (count) count.textContent = commentCount();
  }

  function commentCount() {
    return comments.reduce((n, c) => n + 1 + (c.replies || []).length, 0);
  }

  window.SN_PAGE = function () {
    const main = document.getElementById('main');
    main.innerHTML = `
      <div class="article-top"><div class="container"><span class="crumb"><a href="index.html">首页</a><span>/</span><a href="channel.html">频道</a><span>/</span><span class="cur">${SN.esc(post.title)}</span></span></div></div>
      <div class="container channel-layout" style="padding-top:30px">
        <div>
          <article class="post-detail">
            <div class="row" style="gap:9px"><span class="badge badge--gold">讨论热帖</span><span class="small muted">${post.date}</span></div>
            <h1>${SN.esc(post.title)}</h1>
            <div class="article-byline" style="border-bottom:0;padding-bottom:16px">${SN.avatar(post.author.name, post.author.color)}<div class="who"><strong>${SN.esc(post.author.name)}</strong><span>频道 · 第 #${post.id.replace('p', '')} 号帖子</span></div><div class="meta"><span>${post.views} 浏览</span><span>${post.likes} 赞</span></div></div>
            <div class="post-body">${post.content.map((p) => `<p>${SN.esc(p)}</p>`).join('')}</div>
            ${post.linked ? (() => { const a = SN.article(post.linked); return a ? `<a class="post-link-card" href="${SN.articleHref(a)}" target="_blank" rel="noopener"><span class="no">${SN.esc(a.no)}</span><div><h4>${SN.esc(a.title)}</h4><div class="tiny muted">关联文章 · ${SN.zone(a.zone).name}</div></div><span style="margin-left:auto">${SN.icon('arrow')}</span></a>` : ''; })() : ''}
            <div class="article-actions" style="border-top:1px solid var(--rule);margin-top:22px">
              <button class="btn btn--ghost" data-like>${SN.icon('heart')} 赞 <span>${post.likes}</span></button>
              <button class="btn btn--ghost" data-save>${SN.icon('bookmark')}收藏</button>
              <button class="btn btn--quiet" data-report>${SN.icon('flag')}举报</button>
              <span class="grow"></span><span class="small muted">最后回复 ${post.date}</span>
            </div>
          </article>

          <section class="comment-section">
            <div class="section-head"><div><p class="eyebrow">REPLIES</p><h2>回复 <span class="small muted" id="channel-comment-count" style="font-family:var(--sans);font-weight:400">${commentCount()}</span></h2></div><span class="small muted">按时间排序</span></div>
            <div class="comment-form">${SN.avatar(SN.auth.user() ? SN.auth.user().name : '访客', SN.auth.user() ? SN.auth.user().color : 'c1')}<div style="flex:1"><textarea class="textarea" id="channel-reply-input" placeholder="回复这个帖子…"></textarea><div class="cf-foot"><span class="tiny muted">请针对内容，不要针对人。发布前会做 AI 敏感词检测。</span><button class="btn btn--sm" data-reply>发表回复</button></div></div></div>
            <div id="channel-comments" style="margin-top:6px"></div>
          </section>
        </div>
        <aside class="home-side">
          <div class="panel"><div class="side-title"><h3>频道规则</h3><span>RULES</span></div><p class="small muted" style="line-height:1.85">可以短，可以不严谨，但要具体。求助请说明你已经试过什么；吐槽请对准问题，不要对准人。</p></div>
          <div class="panel"><div class="side-title"><h3>同话题帖子</h3><span>RELATED</span></div>${d.posts.filter((p) => p.id !== post.id).slice(0, 4).map((p) => `<a href="channel-post.html?id=${p.id}" target="_blank" rel="noopener" style="display:block;padding:9px 0;border-bottom:1px solid var(--rule);font-size:11.5px;line-height:1.55">${SN.esc(p.title)}</a>`).join('')}</div>
          <div class="panel"><div class="side-title"><h3>发一个帖子</h3><span>POST</span></div><p class="small muted" style="margin-bottom:12px">短内容不必写成文章，但最好说清楚你遇到了什么问题。</p><a class="btn btn--block" href="channel.html">${SN.icon('plus')}去频道发帖</a></div>
        </aside>
      </div>`;

    document.title = post.title + ' · 频道 · Super Nature';

    if (SN.mountComments) SN.mountComments('channel-comments', comments, commentsChanged, { type: 'post', id: post.id });
    else {
      const box = document.getElementById('channel-comments');
      if (box) box.innerHTML = SN.commentListHtml(comments);
    }

    SN.qsa('[data-like]').forEach((b) => b.addEventListener('click', async () => {
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      const n = b.querySelector('span');
      if (SN.apiMode) {
        try {
          const res = await SN.api.post('/api/posts/' + encodeURIComponent(post.id) + '/like', { type: 'like' });
          if (n) n.textContent = res.likes;
          b.classList.toggle('is-on', !!res.liked);
          SN.toast(res.liked ? '已点赞' : '已取消点赞');
        } catch (error) { SN.toast(error.message || '操作失败'); }
        return;
      }
      const next = Number(n.textContent) + (b.classList.contains('is-on') ? -1 : 1);
      n.textContent = next;
      b.classList.toggle('is-on');
      SN.toast(b.classList.contains('is-on') ? '已点赞' : '已取消点赞');
    }));
    SN.qsa('[data-save]').forEach((b) => b.addEventListener('click', () => {
      b.classList.toggle('is-on');
      SN.toast(b.classList.contains('is-on') ? '已收藏' : '已取消收藏');
    }));
    SN.qsa('[data-report]').forEach((b) => b.addEventListener('click', () => SN.openReportModal({ targetType: 'post', targetId: post.id, label: post.title })));

    const replyBtn = SN.qs('[data-reply]');
    const replyInput = document.getElementById('channel-reply-input');
    if (replyBtn && replyInput) replyBtn.addEventListener('click', async () => {
      if (!SN.auth.isLoggedIn()) { SN.openLogin('login'); return; }
      const text = replyInput.value.trim();
      if (!text) { SN.toast('请先写下回复'); replyInput.focus(); return; }
      if (SN.apiMode) {
        try {
          const res = await SN.api.post('/api/posts/' + encodeURIComponent(post.id) + '/comments', { content: text });
          comments.splice(0, comments.length, ...(res.comments || []));
          replyInput.value = '';
          commentsChanged();
          if (SN.mountComments) SN.mountComments('channel-comments', comments, commentsChanged, { type: 'post', id: post.id });
          SN.toast('回复已发布 · AI 敏感词检测通过');
        } catch (error) { SN.toast(error.message || '回复失败'); }
        return;
      }
      const me = SN.auth.user();
      comments.push({ name: me ? me.name : '用户', color: me ? me.color : 'c1', time: '刚刚', text, likes: 0, replies: [] });
      replyInput.value = '';
      commentsChanged();
      if (SN.mountComments) SN.mountComments('channel-comments', comments, commentsChanged, { type: 'post', id: post.id });
      SN.toast('回复已发布 · AI 敏感词检测通过');
    });
  };
})();
