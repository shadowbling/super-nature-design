(function () {
  const SN = window.SN;
  const d = SN.data;

  window.SN_PAGE = function () {
    const mine = d.identities.filter((i) => i.owner === 'u10086');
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
            <div class="simple-toolbar"><div class="left"><span>共 ${mine.length} 个身份</span><span>·</span><span>当前使用：用户10086（本尊）</span></div><div class="right"><span class="status status--ok">身份状态正常</span></div></div>
            <div class="identity-list" style="margin-top:14px">
              ${mine.map((i) => `<div class="identity-row">
                ${SN.avatar(i.name, i.color)}
                <div><h3><a href="identity.html?id=${i.id}">${SN.esc(i.name)}</a> ${i.kind === 'self' ? '<span class="badge badge--pine">本尊</span>' : '<span class="badge badge--ink">虚拟身份</span>'}</h3><p>${SN.esc(i.desc)}</p><div class="meta" style="margin-top:5px"><span>${i.works} 篇作品</span><span>创建于 ${i.since}</span><span>${i.kind === 'virtual' ? '可用于 B / C / E 区' : '可用于全部分区'}</span></div></div>
                <div class="meta" style="justify-content:flex-end">${i.kind === 'self' ? '<span class="status status--ok">默认身份</span>' : '<span class="status">可切换</span>'}</div>
                <div class="act"><a class="text-link" href="identity.html?id=${i.id}">作品</a><button class="btn btn--ghost btn--sm" data-edit>编辑</button><button class="btn btn--quiet btn--sm" data-use>使用</button></div>
              </div>`).join('')}
            </div>
            <div class="notice" style="margin-top:16px">虚拟身份不能用于 A 区投稿，也不能用来反驳本尊身份的文章。系统会在提交时校验身份类别，不通过则直接拦截。</div>
          </div>
          <aside class="profile-side">
            <div class="panel"><div class="side-title"><h3>身份规则</h3><span>RULES</span></div><dl class="data-list"><div class="data-row"><dt>A 区</dt><dd>仅本尊</dd></div><div class="data-row"><dt>B / C / E 区</dt><dd>本尊或虚拟</dd></div><div class="data-row"><dt>D 区</dt><dd>与目标文章一致</dd></div><div class="data-row"><dt>联合投稿</dt><dd>需对方接受邀请</dd></div></dl><a class="text-link" style="margin-top:12px" href="about.html#identities">身份说明 ${SN.icon('arrow')}</a></div>
            <div class="panel"><div class="side-title"><h3>待处理的邀请</h3><span>INVITES</span></div><p class="small muted" style="line-height:1.75">帕拉拉邀请你以“用户10086”身份联合投稿《潮汐图书馆》。</p><div class="row" style="margin-top:10px"><button class="btn btn--sm" data-accept>接受</button><button class="btn btn--ghost btn--sm">拒绝</button></div></div>
            <div class="quote-block"><p>“换一个身份说话，不是为了逃避责任，而是为了让另一种立场有机会被听见。”</p><cite>—— 身份管理说明</cite></div>
          </aside>
        </div>
      </div>`;

    SN.qsa('[data-new-identity]').forEach((b) => b.addEventListener('click', newIdentity));
    SN.qsa('[data-edit]').forEach((b) => b.addEventListener('click', newIdentity));
    SN.qsa('[data-use]').forEach((b) => b.addEventListener('click', () => SN.toast('已切换身份（演示）')));
    SN.qsa('[data-accept]').forEach((b) => b.addEventListener('click', () => { b.textContent = '已接受'; b.disabled = true; SN.toast('已接受联合投稿邀请'); }));
  };

  function newIdentity() {
    SN.openModal(`<h2>新建虚拟身份</h2><p class="m-sub">虚拟身份用于 B、C、E 区投稿，以及 D 区中反驳虚拟身份的文章。创建后不能直接改成另一种身份类型。</p>
      <form class="auth-form" data-identity-form>
        <div class="field"><label>身份名称</label><input class="input" placeholder="例如：边境测绘员" required></div>
        <div class="field"><label>身份类型</label><select class="select"><option>虚拟身份</option><option>本尊身份</option></select><span class="hint">每个账号只能有一个本尊身份。</span></div>
        <div class="field"><label>一句话介绍</label><textarea class="textarea" style="min-height:80px" placeholder="这个身份从什么视角说话？"></textarea></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">创建身份</button></div>
      </form>`);
    const form = SN.qs('[data-identity-form]');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); SN.closeModal(); SN.toast('身份已创建，等待审核（演示）'); });
  }
})();
