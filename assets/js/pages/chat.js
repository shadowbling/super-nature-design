(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  let active = params.get('user') || (d.conversations[0] && d.conversations[0].userId) || '';
  let conversation = d.conversations.find((c) => c.userId === active) || d.conversations[0];

  if (conversation) {
    active = conversation.userId;
    conversation.unread = 0;
  }

  window.SN_PAGE = function () {
    render();
  };

  function render() {
    const other = SN.person(active) || { name: '用户', color: 'c1', handle: 'user', role: '作者' };
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head" style="padding-bottom:18px">
        <div class="container">
          <div class="head-row">
            <div><p class="eyebrow">MESSAGES / 私信</p><h1 class="page-title">只和对方说的话。</h1><p class="lead" style="margin-top:12px">私信仅你和对方可见。可以约稿、讨论设定、回应论战，也可以只是打个招呼。</p></div>
            <div class="head-side"><a class="btn btn--ghost" href="mailbox.html">${SN.icon('bell')}系统消息</a></div>
          </div>
        </div>
      </section>
      <div class="container">
        <div class="chat-shell">
          <aside class="chat-side">
            <div class="chat-side__head"><h2>会话</h2><span>${d.conversations.length} 个</span></div>
            <div class="chat-list">
              ${d.conversations.map((c) => {
                const p = SN.person(c.userId);
                if (!p) return '';
                const last = c.messages[c.messages.length - 1];
                return `<button class="chat-item ${c.id === conversation.id ? 'is-active' : ''}" type="button" data-conversation="${c.id}">
                  ${SN.avatar(p.name, p.color || 'c1')}
                  <div><h3>${SN.esc(p.name)}</h3><p>${SN.esc(last ? last.text : '还没有消息')}</p></div>
                  <div class="chat-meta"><time>${SN.esc(c.time)}</time>${c.unread ? `<span class="unread">${c.unread}</span>` : ''}</div>
                </button>`;
              }).join('')}
            </div>
          </aside>
          <section class="chat-pane">
            <div class="chat-pane__head">
              ${SN.avatar(other.name, other.color || 'c1')}
              <div class="who"><strong>${SN.esc(other.name)}</strong><span>@${SN.esc(other.handle || active)} · ${SN.esc(other.role || '作者')}</span></div>
              <a class="btn btn--ghost" href="profile.html?id=${encodeURIComponent(active)}">查看主页</a>
            </div>
            <div class="chat-messages" id="chat-messages">
              <span class="chat-date">${SN.date('2026-12-13')} · 演示会话</span>
              ${(conversation.messages || []).map((m) => `<div class="chat-msg ${m.from === 'me' ? 'me' : 'them'}">${SN.esc(m.text)}<time>${SN.esc(m.time)}</time></div>`).join('')}
            </div>
            <form class="chat-form" id="chat-form">
              <textarea class="textarea" id="chat-input" placeholder="写一条私信…（Enter 发送，Shift+Enter 换行）"></textarea>
              <button class="btn btn--accent" type="submit">发送</button>
            </form>
            <div class="chat-hint">私信仅双方可见 · 系统消息请到「消息中心」查看</div>
          </section>
        </div>
      </div>`;

    const box = document.getElementById('chat-messages');
    if (box) box.scrollTop = box.scrollHeight;

    SN.qsa('[data-conversation]').forEach((b) => b.addEventListener('click', () => {
      const c = d.conversations.find((x) => x.id === b.dataset.conversation);
      if (!c) return;
      conversation = c;
      active = c.userId;
      c.unread = 0;
      history.replaceState(null, '', 'chat.html?user=' + encodeURIComponent(active));
      render();
    }));

    const form = document.getElementById('chat-form');
    const input = document.getElementById('chat-input');
    if (form && input) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        conversation.messages.push({ from: 'me', text, time: '刚刚' });
        conversation.time = '刚刚';
        input.value = '';
        render();
        SN.toast('已发送');
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
      });
    }
  }
})();
