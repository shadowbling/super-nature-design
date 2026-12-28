(function () {
  const SN = window.SN;
  const d = SN.data;

  window.SN_PAGE = function () {
    if (!SN.auth.isLoggedIn()) {
      document.getElementById('main').innerHTML = SN.auth.gate('登录后管理身份', '该页面包含账号相关内容，登录后即可查看和操作。');
      return;
    }
    render();
  };

  function currentUser() { return SN.auth.user(); }

  function render() {
    const me = currentUser();
    const mine = d.identities.filter((i) => i.owner === (me ? me.id : ''));
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head">
        <div class="container">
          <div class="head-row">
            <div><p class="eyebrow">IDENTITIES / 身份管理</p><h1 class="page-title">身份不是头像，是你说话的立场。</h1><p class="lead" style="margin-top:12px">一个账号可以拥有一个本尊身份和多个虚拟身份。A 区只接受本尊；B、C、E 区允许虚拟身份；D 区论战必须与目标文章的作者身份类别一致。</p></div>
            <div class="head-side"><button class="btn btn--accent" data-new-identity>${SN.icon('plus')}新建身份</button></div>
          </div>
        </div>
      </section>
      <div class="container" style="padding-top:30px">
        <div class="profile-grid" style="padding-top:0">
          <div>
            <div class="simple-toolbar"><div class="left"><span>共 ${mine.length} 个身份</span><span>·</span><span>当前账号：${SN.esc(me ? me.name : '')}（本尊）</span></div><div class="right"><span class="status status--ok">身份状态正常</span></div></div>
            <div class="identity-list" style="margin-top:14px">
              ${mine.map((i) => `<div class="identity-row">
                ${SN.avatar(i.name, i.color)}
                <div><h3><a href="identity.html?id=${i.id}">${SN.esc(i.name)}</a> ${i.kind === 'self' ? '<span class="badge badge--pine">本尊</span>' : '<span class="badge badge--ink">虚拟身份</span>'}</h3><p>${SN.esc(i.desc)}</p><div class="meta" style="margin-top:5px"><span>${i.works} 篇作品</span><span>创建于 ${i.since}</span><span>${i.kind === 'virtual' ? '可用于 B / C / E 区' : '可用于全部分区'}</span></div></div>
                <div class="meta" style="justify-content:flex-end">${i.kind === 'self' ? '<span class="status status--ok">默认身份</span>' : '<span class="status">可切换</span>'}</div>
                <div class="act"><a class="text-link" href="identity.html?id=${i.id}">作品</a><button class="btn btn--ghost btn--sm" type="button" data-edit="${i.id}">编辑</button><button class="btn btn--quiet btn--sm" type="button" data-use>使用</button>${i.kind === 'self' ? '<span class="tiny dim">本尊不可删除</span>' : `<button class="btn btn--quiet btn--sm" type="button" data-delete="${i.id}" style="color:var(--danger)">删除</button>`}</div>
              </div>`).join('')}
            </div>
            <div class="panel" id="coauthor-accepted" style="margin-top:16px"><div class="side-title"><h3>已接受的联合投稿</h3><span>CO-AUTHOR</span></div><div class="small muted" id="coauthor-accepted-body">加载中…</div></div>
            <div class="notice" style="margin-top:16px">虚拟身份不能用于 A 区投稿，也不能用来反驳本尊身份的文章。系统会在提交时校验身份类别，不通过则直接拦截。编辑可修改名称与简介；删除仅对虚拟身份开放。</div>
          </div>
          <aside class="profile-side">
            <div class="panel"><div class="side-title"><h3>身份规则</h3><span>RULES</span></div><dl class="data-list"><div class="data-row"><dt>A 区</dt><dd>仅本尊</dd></div><div class="data-row"><dt>B / C / E 区</dt><dd>本尊或虚拟</dd></div><div class="data-row"><dt>D 区</dt><dd>与目标文章一致</dd></div><div class="data-row"><dt>联合投稿</dt><dd>需对方接受邀请</dd></div></dl><a class="text-link" style="margin-top:12px" href="about.html#identities">身份说明 ${SN.icon('arrow')}</a></div>
            <div class="panel" id="coauthor-invites"><div class="side-title"><h3>待处理的邀请</h3><span>INVITES</span></div><div class="small muted" id="coauthor-invites-body">加载中…</div></div>
            <div class="quote-block"><p>“换一个身份说话，不是为了逃避责任，而是为了让另一种立场有机会被听见。”</p><cite>—— 身份管理说明</cite></div>
          </aside>
        </div>
      </div>`;

    SN.qsa('[data-new-identity]').forEach((b) => b.addEventListener('click', () => openIdentity(null)));
    SN.qsa('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const i = d.identities.find((x) => x.id === b.dataset.edit);
      if (i) openIdentity(i);
    }));
    SN.qsa('[data-use]').forEach((b) => b.addEventListener('click', () => SN.toast('已切换身份（演示）')));
    SN.qsa('[data-delete]').forEach((b) => b.addEventListener('click', () => {
      const i = d.identities.find((x) => x.id === b.dataset.delete);
      if (i) deleteIdentity(i);
    }));
    loadCoauthorPanels();
  }

  async function loadCoauthorPanels() {
    const pendingBox = document.getElementById('coauthor-invites-body');
    const acceptedBox = document.getElementById('coauthor-accepted-body');
    if (!SN.apiMode) {
      if (pendingBox) pendingBox.innerHTML = '<p class="small muted" style="margin:0">连接后端后可使用联合投稿邀请。</p>';
      if (acceptedBox) acceptedBox.innerHTML = '<p class="small muted" style="margin:0">连接后端后显示联合投稿记录。</p>';
      return;
    }
    try {
      const res = await SN.api.get('/api/me/coauthor-invitations');
      renderCoauthorPanels(res.pending || [], res.accepted || []);
    } catch (error) {
      const message = `<p class="small muted" style="margin:0">联合投稿信息读取失败：${SN.esc(error.message || '请稍后重试')}</p>`;
      if (pendingBox) pendingBox.innerHTML = message;
      if (acceptedBox) acceptedBox.innerHTML = message;
    }
  }

  function renderCoauthorPanels(pending, accepted) {
    const pendingBox = document.getElementById('coauthor-invites-body');
    const acceptedBox = document.getElementById('coauthor-accepted-body');
    if (pendingBox) {
      pendingBox.innerHTML = pending.length ? pending.map((inv) => `<div style="padding:10px 0;border-top:1px solid var(--rule)">
        <strong style="font-size:11.5px;line-height:1.6">${SN.esc(inv.title)}</strong>
        <p class="tiny muted" style="line-height:1.7;margin:4px 0 0">${SN.esc(inv.inviterName)} 邀请你的身份「${SN.esc(inv.identityName)}」联合投稿。${inv.contribution ? '贡献：' + SN.esc(inv.contribution) : ''}</p>
        <p class="tiny muted" style="margin:4px 0 8px">有效期至 ${SN.esc(String(inv.expiresAt || '').slice(0, 10))}</p>
        <div class="row" style="gap:6px"><button class="btn btn--sm" type="button" data-coauthor-action="accept" data-article-id="${SN.esc(inv.articleId)}" data-identity-id="${SN.esc(inv.identityId)}">接受</button><button class="btn btn--ghost btn--sm" type="button" data-coauthor-action="decline" data-article-id="${SN.esc(inv.articleId)}" data-identity-id="${SN.esc(inv.identityId)}">拒绝</button></div>
      </div>`).join('') : '<p class="small muted" style="margin:0">暂无待处理的邀请。</p>';
    }
    if (acceptedBox) {
      acceptedBox.innerHTML = accepted.length ? accepted.map((item) => {
        const parts = (item.participants || []).map((p) => `${p.name}${p.role === 'primary' ? '（主投稿）' : ''}${p.contribution ? '：' + p.contribution : ''}`).join('；');
        return `<div style="padding:10px 0;border-top:1px solid var(--rule)">
          <div class="row-between"><a class="text-link" href="article.html?id=${encodeURIComponent(item.articleId)}" target="_blank" rel="noopener">${SN.esc(item.title)} ${SN.icon('arrow')}</a><span class="tiny muted">${SN.esc(item.articleStatus || '')}</span></div>
          <p class="tiny muted" style="line-height:1.7;margin:5px 0 0">你的身份「${SN.esc(item.identityName)}」· 贡献：${SN.esc(item.contribution || '未填写')}</p>
          <p class="tiny muted" style="line-height:1.7;margin:3px 0 0">参与者：${SN.esc(parts || '—')}</p>
        </div>`;
      }).join('') : '<p class="small muted" style="margin:0">还没有已接受的联合投稿。</p>';
    }
    SN.qsa('[data-coauthor-action]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!SN.apiMode) return;
      const action = btn.dataset.coauthorAction;
      btn.disabled = true;
      try {
        await SN.api.post('/api/me/coauthor-invitations/' + encodeURIComponent(btn.dataset.articleId) + '/' + encodeURIComponent(btn.dataset.identityId) + '/' + action, {});
        SN.toast(action === 'accept' ? '已接受联合投稿邀请' : '已拒绝联合投稿邀请');
        await loadCoauthorPanels();
      } catch (error) {
        btn.disabled = false;
        SN.toast(error.message || '邀请操作失败');
      }
    }));
  }

  function openIdentity(identity) {
    const me = currentUser();
    const mine = d.identities.filter((i) => i.owner === (me ? me.id : ''));
    const hasSelf = mine.some((i) => i.kind === 'self');
    const editing = !!identity;
    SN.openModal(`<p class="eyebrow">${editing ? 'EDIT IDENTITY' : 'NEW IDENTITY'}</p><h2 style="margin-top:8px">${editing ? '编辑身份' : '新建身份'}</h2>
      <p class="m-sub">${editing ? '修改名称与简介。身份类型创建后不可更改；本尊身份也不可删除。' : '虚拟身份用于 B、C、E 区投稿，以及 D 区中反驳虚拟身份的文章。'}</p>
      <form class="auth-form" data-identity-form>
        <div class="field"><label>身份名称</label><input class="input" name="name" value="${editing ? SN.esc(identity.name) : ''}" placeholder="例如：边境测绘员" required></div>
        <div class="field"><label>身份类型</label><select class="select" name="kind" ${editing || SN.apiMode ? 'disabled' : ''}>
          <option value="virtual"${!editing || identity.kind === 'virtual' ? ' selected' : ''}>虚拟身份</option>
          <option value="self"${editing && identity.kind === 'self' ? ' selected' : ''} ${hasSelf && (!editing || identity.kind !== 'self') ? 'disabled' : ''}>本尊身份</option>
        </select><span class="hint">${editing ? '身份类型不可修改。' : hasSelf ? '每个账号只能有一个本尊身份，已存在时不可再建。' : '每个账号只能有一个本尊身份。'}</span></div>
        <div class="field"><label>一句话介绍</label><textarea class="textarea" name="desc" style="min-height:80px" placeholder="这个身份从什么视角说话？">${editing ? SN.esc(identity.desc) : ''}</textarea></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">${editing ? '保存修改' : '创建身份'}</button></div>
      </form>`);
    const form = SN.qs('[data-identity-form]');
    if (form) form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = (form.querySelector('[name="name"]').value || '').trim();
      const desc = (form.querySelector('[name="desc"]').value || '').trim();
      if (!name) { SN.toast('请填写身份名称'); return; }
      if (SN.apiMode) {
        try {
          if (editing) {
            if (identity.kind === 'virtual' && desc.length < 8) { SN.toast('虚拟身份简介至少需要 8 个字'); return; }
            await SN.api.patch('/api/identities/' + encodeURIComponent(identity.id), { name, bio: desc });
          } else {
            if (desc.length < 8) { SN.toast('虚拟身份简介至少需要 8 个字'); return; }
            await SN.api.post('/api/me/identities', { name, bio: desc });
          }
          SN.closeModal();
          SN.toast(editing ? '身份信息已更新' : '身份已创建');
          setTimeout(() => location.reload(), 300);
        } catch (error) { SN.toast(error.message || '保存失败'); }
        return;
      }
      if (editing) {
        const oldName = identity.name;
        identity.name = name;
        identity.desc = desc;
        const changedArticles = [];
        if (oldName !== name) {
          d.articles.forEach((a) => {
            if (a.author.id === identity.id || (identity.kind === 'self' && a.author.name === oldName && a.author.id === identity.owner)) {
              a.author.name = name;
              changedArticles.push(a);
            }
          });
        }
        if (SN.store) {
          SN.store.saveIdentities(d.identities);
          if (changedArticles.length) SN.store.saveArticleAuthors(changedArticles);
        }
        SN.toast('身份信息已更新');
      } else {
        const kind = hasSelf ? 'virtual' : (form.querySelector('[name="kind"]').value || 'virtual');
        const colors = ['c1', 'c2', 'c3', 'c4', 'c5'];
        d.identities.push({
          id: 'i' + Date.now(), name, kind, owner: me ? me.id : 'u10086',
          role: kind === 'virtual' ? '虚拟身份' : '本尊', desc, works: 0,
          since: '2026-12-20', color: colors[d.identities.length % colors.length]
        });
        if (SN.store) SN.store.saveIdentities(d.identities);
        SN.toast('身份已创建');
      }
      SN.closeModal();
      render();
    });
  }

  function deleteIdentity(identity) {
    SN.openModal(`<h2>删除身份「${SN.esc(identity.name)}」？</h2><p class="m-sub">删除后该身份不再是“可切换”，已发表文章仍保留在站内，作者署名会依次变为“佚名 + 六位随机编号”。${identity.works ? `该身份下有 ${identity.works} 篇作品。` : ''}此操作不可撤销。</p>
      <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="button" data-confirm-delete>确认删除</button></div>`);
    const confirm = SN.qs('[data-confirm-delete]');
    if (confirm) confirm.addEventListener('click', async () => {
      if (SN.apiMode) {
        try {
          await SN.api.del('/api/identities/' + encodeURIComponent(identity.id));
          SN.closeModal();
          SN.toast('身份已删除');
          setTimeout(() => location.reload(), 300);
        } catch (error) { SN.toast(error.message || '删除失败'); }
        return;
      }
      d.identities = d.identities.filter((i) => i.id !== identity.id);
      if (SN.store) SN.store.saveIdentities(d.identities);
      SN.closeModal();
      render();
      SN.toast('身份已删除');
    });
  }
})();
