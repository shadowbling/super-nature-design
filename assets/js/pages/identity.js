(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const identity = d.identities.find((i) => i.id === params.get('id')) || d.identities.find((i) => i.id === 'i6') || d.identities[0];
  const owner = SN.person(identity.owner);
  const themeMap = { c1: 'indigo', c2: 'vermilion', c3: 'forest', c4: 'violet', c5: 'gold', c6: 'gold', c7: 'indigo', c8: 'gold', c9: 'forest' };
  const theme = themeMap[identity.color] || 'forest';

  window.SN_PAGE = function () {
    const works = d.articles
      .filter((a) => ((a.author.identityId === identity.id || a.author.id === identity.id || (a.author.name === identity.name && a.author.kind === (identity.kind === 'virtual' ? 'virtual' : 'self')) || (a.coauthors || []).some((c) => c.identityId === identity.id || c.id === identity.id))) && a.status !== '待审核' && a.status !== '锁定')
      .sort((a, b) => b.date.localeCompare(a.date));
    const ownerIdentities = owner ? d.identities.filter((i) => i.owner === owner.id && i.id !== identity.id) : [];

    const main = document.getElementById('main');
    main.innerHTML = `
      <div class="container">
        <div class="identity-cover identity-theme-${theme}">
          <span class="id-mark">${identity.kind === 'virtual' ? 'V' : 'S'}</span>
          <div class="id-avatar">${SN.esc(String(identity.name).slice(0, 1))}</div>
          <div class="id-copy">
            <p class="eyebrow">${identity.kind === 'virtual' ? 'VIRTUAL IDENTITY / 虚拟身份' : 'SELF IDENTITY / 本尊身份'}</p>
            <h1>${SN.esc(identity.name)}</h1>
            <p class="id-bio">${SN.esc(identity.desc)}</p>
            <div class="identity-meta-row">
              <span>${identity.kind === 'virtual' ? '虚拟身份' : '本尊身份'}</span>
              <span>·</span>
              <span>${works.length} 篇作品</span>
              <span>·</span>
              <span>创建于 ${identity.since}</span>
              <span>·</span>
              <span>${identity.kind === 'virtual' ? '可用于 B / C / E 区' : '可用于全部分区'}</span>
            </div>
          </div>
          <div class="id-actions">
            ${owner ? `<a class="btn btn--ghost" href="profile.html?id=${encodeURIComponent(owner.id)}" target="_blank" rel="noopener">${SN.icon('user')}所属用户</a>` : ''}
            <button class="btn" type="button" data-use-identity>使用此身份</button>
          </div>
        </div>

        <div class="identity-layout">
          <div>
            <div class="section-head" style="margin-bottom:18px">
              <div><p class="eyebrow">WORKS / 作品</p><h2>${SN.esc(identity.name)} 的全部文章 <span class="small muted" style="font-family:var(--sans);font-weight:400">${works.length} 篇</span></h2></div>
              <span class="small muted">按发布时间倒序</span>
            </div>
            ${works.length
              ? `<div class="article-list">${works.map((a, i) => SN.articleRow(a, i + 1)).join('')}</div>`
              : SN.empty('这个身份还没有公开作品', '通过审核的文章会出现在这里；也可以去频道看看它的动态。')}
            <p class="identity-results-note">作品按作者身份归属展示：使用该身份投稿并通过审核的文章会出现在这里。点击任意文章可进入阅读页。</p>
          </div>
          <aside class="identity-side">
            <div class="panel">
              <h3 style="font-size:15px;margin-bottom:8px">身份说明</h3>
              <div class="identity-fact"><span>身份类型</span><strong>${identity.kind === 'virtual' ? '虚拟身份' : '本尊身份'}</strong></div>
              <div class="identity-fact"><span>投稿分区</span><strong>${identity.kind === 'virtual' ? 'B / C / E 区' : 'A–E 全部'}</strong></div>
              <div class="identity-fact"><span>D 区论战</span><strong>${identity.kind === 'virtual' ? '可反驳虚拟身份' : '可反驳本尊身份'}</strong></div>
              <div class="identity-fact"><span>联合投稿</span><strong>需对方接受邀请</strong></div>
              <p class="tiny muted" style="line-height:1.75;margin-top:10px">身份类型创建后不可更改；A 区不接受虚拟身份投稿。</p>
            </div>
            ${owner ? `<div class="panel">
              <h3 style="font-size:15px;margin-bottom:8px">所属用户</h3>
              <a class="row" href="profile.html?id=${encodeURIComponent(owner.id)}" target="_blank" rel="noopener" style="gap:10px">${SN.avatar(owner.name, owner.color, 'sm')}<div><strong style="font-size:12px">${SN.esc(owner.name)}</strong><div class="tiny muted">@${SN.esc(owner.handle || owner.id)} · ${SN.esc(owner.role || '作者')}</div></div></a>
              <p class="small muted" style="line-height:1.75;margin-top:10px">${SN.esc(owner.bio || '')}</p>
              ${!isOwner(owner) ? `<a class="text-link" style="margin-top:10px" href="mailbox.html?section=dm&user=${encodeURIComponent(owner.id)}">私信该用户 ${SN.icon('arrow')}</a>` : `<a class="text-link" style="margin-top:10px" href="identities.html">管理我的身份 ${SN.icon('arrow')}</a>`}
            </div>` : ''}
            ${ownerIdentities.length ? `<div class="panel">
              <h3 style="font-size:15px;margin-bottom:8px">TA 的其他身份</h3>
              ${ownerIdentities.slice(0, 4).map((i) => `<a class="row" href="identity.html?id=${i.id}" target="_blank" rel="noopener" style="padding:7px 0;border-bottom:1px solid var(--rule);gap:8px">${SN.avatar(i.name, i.color, 'sm')}<span style="flex:1;font-size:11px">${SN.esc(i.name)}</span><span class="tiny dim">${i.kind === 'virtual' ? '虚拟' : '本尊'}</span></a>`).join('')}
            </div>` : ''}
            <div class="quote-block"><p>“换一个身份说话，不是逃避责任，而是让另一种立场有机会被听见。”</p><cite>—— 身份管理说明</cite></div>
          </aside>
        </div>
      </div>`;

    SN.qsa('[data-use-identity]').forEach((b) => b.addEventListener('click', () => {
      b.textContent = '已切换';
      b.classList.add('is-on');
      SN.toast('已切换到身份「' + identity.name + '」（演示）');
    }));
  };

  function isOwner(person) {
    return !!person && person.id === SN.auth.currentUserId();
  }
})();
