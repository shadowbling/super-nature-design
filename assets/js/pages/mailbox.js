(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  let root = params.get('section') || 'dm';
  if (!['dm', 'notices', 'channel'].includes(root)) root = 'dm';
  let activeUser = params.get('user') || (d.conversations[0] && d.conversations[0].userId) || '';
  let category = params.get('category') || '全部';
  let postId = params.get('post') || (d.channelReplies[0] && d.channelReplies[0].postId) || '';
  const expanded = { dm: root === 'dm', notices: root === 'notices', channel: root === 'channel' };
  const blocked = new Set(SN.store ? SN.store.getBlocks() : []);
  const categories = ['全部', '审核', '评论', '论战', '季刊', '联合', '社区', '系统'];
  if (!categories.includes(category)) category = '全部';
  function noticeCategory(notice) {
    const kind = String((notice && notice.kind) || '系统');
    if (['举报', '申诉', '社区'].includes(kind)) return '社区';
    if (['评分', '高分祝贺', '预警', '锁定'].includes(kind)) return '系统';
    return categories.includes(kind) ? kind : '系统';
  }

  window.SN_PAGE = function () {
    if (!SN.auth.isLoggedIn()) {
      document.getElementById('main').innerHTML = SN.auth.gate('登录后查看消息中心', '私信、系统通知与频道回复都集中在这里，登录后即可查看。');
      return;
    }
    render();
  };

  function syncUrl() {
    const q = new URLSearchParams();
    if (root === 'dm') { q.set('section', 'dm'); q.set('user', activeUser); }
    else if (root === 'notices') { q.set('section', 'notices'); q.set('category', category); }
    else { q.set('section', 'channel'); q.set('post', postId); }
    history.replaceState(null, '', 'mailbox.html?' + q.toString());
  }

  function render() {
    const conv = d.conversations.find((c) => c.userId === activeUser) || d.conversations[0];
    if (conv) { activeUser = conv.userId; if (root === 'dm') conv.unread = 0; }
    const cr = d.channelReplies.find((x) => x.postId === postId) || d.channelReplies[0];
    if (cr) { postId = cr.postId; if (root === 'channel') cr.unread = 0; }
    const dmUnread = d.conversations.reduce((s, c) => s + (c.unread || 0), 0);
    const noticeUnread = d.notifications.filter((n) => n.unread).length;
    const channelUnread = d.channelReplies.reduce((s, c) => s + (c.unread || 0), 0);
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head" style="padding-bottom:22px">
        <div class="container">
          <div class="head-row">
            <div><p class="eyebrow">MESSAGES / 消息中心</p><h1 class="page-title">私信、系统通知与频道回复。</h1><p class="lead" style="margin-top:12px">左侧一级菜单可展开二级菜单：私信按用户选择，系统消息按类别查看，频道回复按帖子查看。</p></div>
            <div class="head-side"><span class="small muted">未读 ${dmUnread + noticeUnread + channelUnread} 条</span></div>
          </div>
        </div>
      </section>
      <div class="container">
        <div class="msg-center">
          <aside class="msg-side">
            <button class="msg-root ${root === 'dm' ? 'is-active' : ''} ${expanded.dm ? 'is-open' : ''}" type="button" data-root="dm">${SN.icon('message')}<span>私信</span><span class="msg-count">${dmUnread || ''}</span><span class="msg-arrow">${SN.icon('chevron')}</span></button>
            <div class="msg-sub" ${expanded.dm ? '' : 'hidden'}>
              ${d.conversations.map((c) => {
                const p = SN.person(c.userId);
                if (!p) return '';
                const last = c.messages[c.messages.length - 1];
                return `<button class="msg-conv ${c.userId === activeUser && root === 'dm' ? 'is-active' : ''}" type="button" data-conv="${c.userId}">
                  ${SN.avatar(p.name, p.color || 'c1', 'sm')}
                  <span class="msg-conv__body"><strong>${SN.esc(p.name)}</strong><em>${SN.esc(last ? last.text : '还没有消息')}</em></span>
                  <span class="msg-conv__meta"><time>${SN.esc(c.time)}</time>${c.unread ? `<span class="unread">${c.unread}</span>` : ''}</span>
                </button>`;
              }).join('')}
            </div>

            <button class="msg-root ${root === 'notices' ? 'is-active' : ''} ${expanded.notices ? 'is-open' : ''}" type="button" data-root="notices">${SN.icon('bell')}<span>系统消息</span><span class="msg-count">${noticeUnread || ''}</span><span class="msg-arrow">${SN.icon('chevron')}</span></button>
            <div class="msg-sub" ${expanded.notices ? '' : 'hidden'}>
              ${categories.map((cat) => {
                const count = cat === '全部' ? d.notifications.length : d.notifications.filter((n) => noticeCategory(n) === cat).length;
                const unread = cat === '全部' ? noticeUnread : d.notifications.filter((n) => noticeCategory(n) === cat && n.unread).length;
                return `<button class="msg-subitem ${root === 'notices' && category === cat ? 'is-active' : ''}" type="button" data-category="${cat}"><span>${cat}</span><span class="msg-count">${unread || count}</span></button>`;
              }).join('')}
            </div>

            <button class="msg-root ${root === 'channel' ? 'is-active' : ''} ${expanded.channel ? 'is-open' : ''}" type="button" data-root="channel">${SN.icon('comment')}<span>频道回复</span><span class="msg-count">${channelUnread || ''}</span><span class="msg-arrow">${SN.icon('chevron')}</span></button>
            <div class="msg-sub" ${expanded.channel ? '' : 'hidden'}>
              ${d.channelReplies.map((x) => {
                const p = d.posts.find((post) => post.id === x.postId);
                return `<button class="msg-subitem ${root === 'channel' && x.postId === postId ? 'is-active' : ''}" type="button" data-post="${x.postId}"><span>${SN.esc(p ? p.title : x.postId)}</span><span class="msg-count">${x.unread || x.replies.length}</span></button>`;
              }).join('')}
            </div>
            <div class="msg-side__foot"><span class="status status--ok">站内通知由后端实时提供</span></div>
          </aside>

          <section class="msg-main">
            ${root === 'dm' ? renderDM(conv) : root === 'notices' ? renderNotices() : renderChannel(cr)}
          </section>
        </div>
      </div>`;

    SN.qsa('[data-root]').forEach((b) => b.addEventListener('click', () => {
      const r = b.dataset.root;
      if (root === r) expanded[r] = !expanded[r];
      else { root = r; expanded[r] = true; }
      syncUrl();
      render();
    }));
    SN.qsa('[data-conv]').forEach((b) => b.addEventListener('click', () => {
      activeUser = b.dataset.conv;
      root = 'dm'; expanded.dm = true;
      syncUrl(); render();
    }));
    SN.qsa('[data-category]').forEach((b) => b.addEventListener('click', () => {
      category = b.dataset.category;
      root = 'notices'; expanded.notices = true;
      syncUrl(); render();
    }));
    SN.qsa('[data-post]').forEach((b) => b.addEventListener('click', () => {
      postId = b.dataset.post;
      root = 'channel'; expanded.channel = true;
      syncUrl(); render();
    }));
    SN.qsa('[data-open-notice]').forEach((b) => b.addEventListener('click', () => {
      const n = d.notifications.find((x) => x.id === b.dataset.openNotice);
      if (!n) return;
      if (SN.apiMode) SN.api.post('/api/notifications/' + encodeURIComponent(n.id) + '/read', {}).catch(() => {});
      n.unread = false;
      render();
      const cat = noticeCategory(n);
      const fallback = cat === '季刊' ? 'journals.html' : cat === '论战' ? 'debate.html'
        : cat === '审核' || cat === '联合' ? 'manuscripts.html' : cat === '社区' ? 'settings.html' : 'profile.html';
      SN.openModal(`<p class="eyebrow">${SN.esc(cat)} · ${n.date}</p><h2 style="margin-top:8px">${SN.esc(n.title)}</h2><p class="m-sub">来自 ${SN.esc(n.from)}</p><div style="font-size:13px;line-height:1.9;color:var(--ink-2)"><p>${SN.esc(n.body)}</p></div><div class="row" style="justify-content:flex-end;margin-top:22px"><button class="btn btn--ghost" type="button" data-close>关闭</button><a class="btn" href="${SN.esc(n.link || fallback)}">前往查看</a></div>`);
    }));
    bindDM(conv);
    bindChannel(cr);
  }

  function renderDM(conv) {
    if (!conv) {
      return `<div class="chat-pane">
        <div class="chat-pane__head"><div class="who"><strong>还没有私信</strong><span>私信仅双方可见</span></div><a class="btn btn--ghost btn--sm" href="search.html">发现作者</a></div>
        <div class="notice" style="margin:18px">在作者主页点击“私信”，即可开始一段对话。系统通知请切换到左侧“系统消息”。</div>
      </div>`;
    }
    const other = SN.person(conv.userId) || { name: '用户', color: 'c1', handle: 'user', role: '作者' };
    const isBlocked = blocked.has(conv.userId);
    return `<div class="chat-pane">
      <div class="chat-pane__head">
        ${SN.avatar(other.name, other.color || 'c1')}
        <div class="who"><strong>${SN.esc(other.name)}</strong><span>@${SN.esc(other.handle || conv.userId)} · ${SN.esc(other.role || '作者')}</span></div>
        <a class="btn btn--ghost btn--sm" href="profile.html?id=${encodeURIComponent(conv.userId)}" target="_blank" rel="noopener">查看主页</a>
        <button class="btn btn--quiet btn--sm" type="button" data-chat-report style="color:var(--danger)">举报骚扰</button>
        <button class="btn btn--quiet btn--sm" type="button" data-chat-block ${isBlocked ? 'disabled' : ''} style="color:var(--danger)">${isBlocked ? '已拉黑' : '拉黑'}</button>
      </div>
      <div class="chat-messages" id="chat-messages">
        <span class="chat-date">最近消息${conv.time ? ' · ' + SN.esc(String(conv.time)) : ''}</span>
        ${(conv.messages || []).map((m) => `<div class="chat-msg ${m.from === 'me' ? 'me' : 'them'}">${SN.esc(m.text)}<time>${SN.esc(m.time)}</time></div>`).join('')}
      </div>
      ${isBlocked ? '<div class="notice" style="margin:14px 18px 0">你已拉黑该用户，无法继续发送私信。可在设置中解除拉黑。</div>' : `<form class="chat-form" id="dm-form"><textarea class="textarea" id="dm-input" placeholder="写一条私信…（Enter 发送，Shift+Enter 换行）"></textarea><button class="btn btn--accent" type="submit">发送</button></form>`}
      <div class="chat-hint">私信仅双方可见 · 系统消息请切到左侧「系统消息」</div>
    </div>`;
  }

  function renderNotices() {
    const items = d.notifications.filter((n) => category === '全部' || noticeCategory(n) === category);
    return `<div class="mc-notices">
      <div class="mc-head"><div><p class="eyebrow">系统消息 · ${SN.esc(category)}</p><h2>${category === '全部' ? '全部通知' : SN.esc(category)}</h2></div><span class="small muted">${items.length} 条</span></div>
      <div class="mc-notice-list">
        ${items.length ? items.map((n) => `<button class="mc-notice ${n.unread ? 'unread' : ''}" type="button" data-open-notice="${n.id}"><span class="mc-notice__dot"></span><span class="mc-notice__tag">${SN.esc(noticeCategory(n))}</span><span class="mc-notice__body"><strong>${SN.esc(n.title)}</strong><em>${SN.esc(n.body)}</em></span><time>${n.date.slice(5)}</time></button>`).join('') : SN.empty('这个分类还没有消息', '换一个分类看看。')}
      </div>
    </div>`;
  }

  function renderChannel(cr) {
    if (!cr) {
      return `<div class="mc-channel">
        <div class="mc-head"><div><p class="eyebrow">频道回复</p><h2>还没有频道回复</h2></div><a class="btn btn--ghost btn--sm" href="channel.html">前往频道</a></div>
        <div class="notice">当有人回复你的频道帖子时，会话会出现在这里。</div>
      </div>`;
    }
    const post = d.posts.find((p) => p.id === cr.postId);
    return `<div class="mc-channel">
      <div class="mc-head"><div><p class="eyebrow">频道回复 · ${SN.esc(cr.postId)}</p><h2>${SN.esc(post ? post.title : '帖子')}</h2></div><a class="btn btn--ghost btn--sm" href="channel-post.html?id=${cr.postId}" target="_blank" rel="noopener">打开帖子</a></div>
      <div class="mc-replies">
        ${cr.replies.map((r) => `<div class="mc-reply">${SN.avatar(r.name, r.color || 'c1', 'sm')}<div><div class="mc-reply__head"><strong>${SN.esc(r.name)}</strong><time>${SN.esc(r.time)}</time></div><p>${SN.esc(r.text)}</p><div class="comment__acts"><button>${SN.icon('heart')} ${r.likes || 0}</button><button>回复</button><button>举报</button></div></div></div>`).join('')}
      </div>
      <form class="chat-form" id="channel-reply-form"><textarea class="textarea" id="channel-reply-input" placeholder="回复这个频道帖子…" style="min-height:48px"></textarea><button class="btn btn--accent" type="submit">回复</button></form>
    </div>`;
  }

  function bindDM(conv) {
    if (!conv) return;
    const box = document.getElementById('chat-messages');
    if (box) box.scrollTop = box.scrollHeight;
    const form = document.getElementById('dm-form');
    const input = document.getElementById('dm-input');
    if (form && input) form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      if (SN.apiMode) {
        try {
          await SN.api.post('/api/conversations/' + encodeURIComponent(conv.userId) + '/messages', { body: text });
          conv.messages.push({ from: 'me', text, time: '刚刚' });
          conv.time = '刚刚';
          input.value = '';
          render();
          SN.toast('已发送');
        } catch (error) { SN.toast(error.message || '发送失败'); }
        return;
      }
      conv.messages.push({ from: 'me', text, time: '刚刚' });
      conv.time = '刚刚';
      input.value = '';
      render();
      SN.toast('已发送');
    });
    if (input) input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); }
    });
    const report = SN.qs('[data-chat-report]');
    if (report) report.addEventListener('click', () => {
      const other = SN.person(conv.userId);
      SN.openReportModal({ targetType: 'user', targetId: conv.userId, label: other ? other.name : '该用户' });
    });
    const block = SN.qs('[data-chat-block]');
    if (block) block.addEventListener('click', () => {
      const other = SN.person(conv.userId);
      SN.openBlockModal(other ? other.name : '该用户', () => {
        if (SN.store) SN.store.toggleBlock(conv.userId);
        blocked.add(conv.userId);
        render();
        SN.toast('已拉黑');
      });
    });
  }

  function bindChannel(cr) {
    if (!cr) return;
    const form = document.getElementById('channel-reply-form');
    const input = document.getElementById('channel-reply-input');
    if (form && input) form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      if (SN.apiMode) {
        try {
          await SN.api.post('/api/posts/' + encodeURIComponent(cr.postId) + '/comments', { content: text });
          const me = SN.auth.user();
          cr.replies.push({ name: me ? me.name : '用户', color: me ? me.color : 'c1', time: '刚刚', text, likes: 0 });
          input.value = '';
          render();
          SN.toast('回复已发送');
        } catch (error) { SN.toast(error.message || '回复失败'); }
        return;
      }
      const me = SN.auth.user();
      cr.replies.push({ name: me ? me.name : '用户', color: me ? me.color : 'c1', time: '刚刚', text, likes: 0 });
      input.value = '';
      render();
      SN.toast('回复已发送');
    });
  }
})();
