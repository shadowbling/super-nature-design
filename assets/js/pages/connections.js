(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  let tab = params.get('tab') === 'following' ? 'following' : 'followers';
  let query = '';
  const followed = new Set(['palala', 'heimao', 'jingling']);
  const mutualBase = new Set(['palala', 'heimao']);
  const me = d.users.u10086;

  window.SN_PAGE = function () {
    if (!SN.auth.isLoggedIn()) { document.getElementById('main').innerHTML = SN.auth.gate('登录后查看关注与观众', '该页面包含账号相关内容，登录后即可查看和操作。'); return; }
    render();
  };

  function allPeople() {
    return SN.allPeople().filter((p) => p.id !== 'u10086');
  }

  function render() {
    const people = allPeople();
    const list = people.filter((p) => {
      if (tab === 'following') return followed.has(p.id) || ['night', 'salt', 'palala', 'heimao', 'jingling', 'airen'].includes(p.id);
      return true;
    }).filter((p) => !query || (p.name + p.handle + (p.bio || '')).toLowerCase().includes(query.toLowerCase()));

    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="connections-head">
        <div class="container">
          <p class="eyebrow">NETWORK / 关注与观众</p>
          <h1>谁在关注你，<br>你又在关注谁。</h1>
          <p class="lead" style="margin-top:12px">这里可以查看你的关注列表与关注者（观众）。点进任意用户可以看主页、关注或私信。列表为设计样例，计数为示例数据。</p>
          <div class="stat-grid" style="margin-top:24px;max-width:720px">
            <div class="stat-cell"><b>${SN.num(me.followers)}</b><span>关注者 / 观众</span></div>
            <div class="stat-cell"><b>${me.following}</b><span>正在关注</span></div>
            <div class="stat-cell"><b>${followersMutual(people)}</b><span>互相关注</span></div>
            <div class="stat-cell"><b>${people.length}</b><span>示例用户</span></div>
          </div>
        </div>
      </section>
      <div class="container connections-grid">
        <aside class="connections-side">
          <button class="${tab === 'followers' ? 'is-active' : ''}" type="button" data-tab="followers"><span>关注者 / 观众</span><span class="n">${SN.num(me.followers)}</span></button>
          <button class="${tab === 'following' ? 'is-active' : ''}" type="button" data-tab="following"><span>我的关注</span><span class="n">${me.following}</span></button>
          <div class="filter-note" style="margin-top:16px"><b>关于观众</b><br>“关注者 / 观众”指关注了你的用户；公开文章与频道内容也计入阅读观众，但只有关注会进入这个列表。</div>
        </aside>
        <section class="connections-panel">
          <div class="connections-toolbar">
            <label class="searchbox">${SN.icon('search')}<input id="people-search" value="${SN.esc(query)}" placeholder="搜索昵称、用户名或简介…" aria-label="搜索用户"></label>
            <span class="small muted">${list.length} 位用户</span>
          </div>
          <div class="connections-list">
            ${list.length ? list.map((p) => {
              const isFollowing = followed.has(p.id);
              const isMutual = isFollowing && mutualBase.has(p.id);
              return `<div class="person-row">
                <a href="profile.html?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">${SN.avatar(p.name, p.color || 'c1')}</a>
                <div><h4><a href="profile.html?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">${SN.esc(p.name)}</a></h4><span class="p-handle">@${SN.esc(p.handle || p.id)} · ${SN.esc(p.role || '读者')} · ${p.works || 0} 篇</span><p class="p-bio">${SN.esc(p.bio || '')}</p></div>
                <div class="p-actions">
                  <button class="btn btn--ghost btn--sm ${isFollowing ? 'is-following' : ''} ${isMutual ? 'is-mutual' : ''}" type="button" data-follow-user="${p.id}">${isMutual ? '已互关' : isFollowing ? '已关注' : '关注'}</button>
                  <a class="btn btn--quiet btn--sm" href="mailbox.html?section=dm&user=${encodeURIComponent(p.id)}">私信</a>
                </div>
              </div>`;
            }).join('') : SN.empty('没有找到用户', '换个关键词搜索。')}
          </div>
        </section>
      </div>`;

    SN.qsa('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      tab = b.dataset.tab;
      history.replaceState(null, '', 'connections.html?tab=' + tab + '&id=u10086');
      render();
    }));
    SN.qsa('[data-follow-user]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.followUser;
      if (followed.has(id)) {
        followed.delete(id);
        b.classList.remove('is-following', 'is-mutual');
        b.textContent = '关注';
      } else {
        followed.add(id);
        b.classList.add('is-following');
        if (mutualBase.has(id)) {
          b.classList.add('is-mutual');
          b.textContent = '已互关';
        } else {
          b.classList.remove('is-mutual');
          b.textContent = '已关注';
        }
      }
      SN.toast(followed.has(id) ? (mutualBase.has(id) ? '已互关' : '已关注') : '已取消关注');
    }));
    const search = document.getElementById('people-search');
    if (search) {
      search.addEventListener('input', () => {
        query = search.value;
        const pos = search.selectionStart;
        render();
        const next = document.getElementById('people-search');
        if (next) { next.focus(); next.setSelectionRange(pos, pos); }
      });
    }
  }

  function followersMutual(people) {
    const mutual = people.filter((p) => followed.has(p.id) && ['palala', 'heimao', 'jingling'].includes(p.id));
    return Math.max(12, mutual.length + 9);
  }
})();
