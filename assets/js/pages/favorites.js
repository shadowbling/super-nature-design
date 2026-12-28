(function () {
  const SN = window.SN;
  const apiMode = !!SN.apiMode;
  let folders = [];
  let items = [];
  let activeFolder = 'all';

  window.SN_PAGE = async function () {
    if (!SN.auth.isLoggedIn()) { document.getElementById('main').innerHTML = SN.auth.gate('登录后查看收藏夹', '该页面包含账号相关内容，登录后即可查看和操作。'); return; }
    document.getElementById('main').innerHTML = `<section class="page-head"><div class="container"><p class="eyebrow">FAVORITES / 收藏夹</p><h1 class="page-title">正在读取收藏夹…</h1><p class="lead" style="margin-top:10px">正在从服务器加载你的收藏与分组。</p></div></section>`;
    try {
      await loadFavorites();
    } catch (error) {
      renderLoadError(error);
      return;
    }
    render();
  };

  async function loadFavorites() {
    if (!apiMode) {
      folders = [];
      items = (SN.store ? SN.store.getFavorites() : []).map((id) => SN.article(id)).filter(Boolean)
        .map((article) => ({ articleId: article.id, folderId: null, createdAt: null, article }));
      activeFolder = 'all';
      return;
    }
    const res = await SN.api.get('/api/me/favorites');
    folders = res.folders || [];
    items = (res.items || []).filter((it) => it.article);
    if (activeFolder !== 'all' && activeFolder !== 'unfiled' && !folders.some((f) => f.id === activeFolder)) activeFolder = 'all';
  }

  function renderLoadError(error) {
    const message = (error && error.message) || '请稍后重试。';
    document.getElementById('main').innerHTML = `<section class="page-head"><div class="container"><div class="auth-gate"><div class="auth-gate__mark">SN</div><p class="eyebrow">FAVORITES / 收藏夹</p><h1>无法读取收藏夹</h1><p>${SN.esc(message)}</p><div class="row" style="justify-content:center;margin-top:18px"><button class="btn btn--accent" type="button" data-retry-favorites>重新加载</button><a class="btn btn--ghost" href="index.html">返回首页</a></div></div></div></section>`;
    const retry = SN.qs('[data-retry-favorites]');
    if (retry) retry.addEventListener('click', () => SN_PAGE());
  }

  function countInFolder(id) {
    return items.filter((it) => it.folderId === id).length;
  }

  function activeLabel() {
    if (activeFolder === 'all') return '全部收藏';
    if (activeFolder === 'unfiled') return '未分类';
    const folder = folders.find((f) => f.id === activeFolder);
    return folder ? folder.name : '全部收藏';
  }

  function filteredItems() {
    if (activeFolder === 'all') return items;
    if (activeFolder === 'unfiled') return items.filter((it) => !it.folderId);
    return items.filter((it) => it.folderId === activeFolder);
  }

  function render() {
    const unfiledCount = items.filter((it) => !it.folderId).length;
    const visible = filteredItems();
    const label = activeLabel();
    const folderButtons = apiMode
      ? `<button class="filter-option ${activeFolder === 'all' ? 'is-active' : ''}" type="button" data-folder-filter="all">全部收藏 <span class="count">${items.length}</span></button>${folders.map((f) => `<button class="filter-option ${activeFolder === f.id ? 'is-active' : ''}" type="button" data-folder-filter="${SN.esc(f.id)}">${SN.esc(f.name)} <span class="count">${countInFolder(f.id)}</span></button>`).join('')}${unfiledCount || activeFolder === 'unfiled' ? `<button class="filter-option ${activeFolder === 'unfiled' ? 'is-active' : ''}" type="button" data-folder-filter="unfiled">未分类 <span class="count">${unfiledCount}</span></button>` : ''}`
      : `<a class="filter-option is-active" href="#">全部收藏 <span class="count">${items.length}</span></a>`;
    const list = visible.length ? visible.map((it, index) => {
      let extraFoot = '';
      if (apiMode) {
        const options = `<option value=""${!it.folderId ? ' selected' : ''}>未分类</option>${folders.map((f) => `<option value="${SN.esc(f.id)}"${f.id === it.folderId ? ' selected' : ''}>${SN.esc(f.name)}</option>`).join('')}`;
        extraFoot = `<label class="tiny muted" style="display:inline-flex;align-items:center;gap:4px;margin-left:8px;flex:none">收藏夹<select data-favorite-folder="${SN.esc(it.articleId)}" style="height:22px;font-size:9px;padding:0 4px;border:1px solid var(--rule);background:#fff;max-width:116px">${options}</select></label>`;
      }
      return SN.articleRow(it.article, index + 1, { extraFoot });
    }).join('') : SN.empty(activeFolder === 'all' ? '收藏夹还是空的' : '这个收藏夹还是空的', activeFolder === 'all' ? '在文章阅读页点击“收藏”，文章会出现在这里。' : '在文章行下方选择另一个收藏夹，或先收藏新文章。');
    document.getElementById('main').innerHTML = `
      <section class="page-head">
        <div class="container">
          <div class="head-row"><div><p class="eyebrow">FAVORITES / 收藏夹</p><h1 class="page-title">你收起来的那些设定。</h1><p class="lead" style="margin-top:10px">共 ${items.length} 篇文献 · 当前查看：${SN.esc(label)}</p></div><div class="head-side">${apiMode ? `<button class="btn btn--ghost" type="button" data-new-folder>${SN.icon('plus')}新建收藏夹</button>` : ''}</div></div>
        </div>
      </section>
      <div class="container search-layout">
        <aside class="filter-side">
          <div class="filter-group"><h4>收藏夹</h4>${folderButtons}</div>
          <div class="notice" style="margin-top:16px">默认仅自己可见，可在<a class="text-link" href="settings.html#privacy">隐私设置</a>里选择公开收藏夹。作者不会看到谁收藏了文章，但会看到收藏总数。</div>
        </aside>
        <div>
          <div class="simple-toolbar"><div class="left"><span>按收藏时间排序</span><span>·</span><span>${apiMode ? `${folders.length} 个收藏夹` : '本地预览数据'}</span></div><div class="right">${apiMode ? `<button class="btn btn--quiet btn--sm" type="button" data-manage-folders>管理收藏夹</button>` : ''}</div></div>
          <div class="article-list" style="margin-top:0">${list}</div>
        </div>
      </div>`;

    SN.qsa('[data-folder-filter]').forEach((b) => b.addEventListener('click', () => {
      activeFolder = b.dataset.folderFilter;
      render();
    }));
    const newBtn = SN.qs('[data-new-folder]');
    if (newBtn) newBtn.addEventListener('click', openNewFolderModal);
    const manageBtn = SN.qs('[data-manage-folders]');
    if (manageBtn) manageBtn.addEventListener('click', openFolderManager);
    SN.qsa('[data-favorite-folder]').forEach((sel) => sel.addEventListener('change', async () => {
      const articleId = sel.dataset.favoriteFolder;
      const folderId = sel.value || null;
      sel.disabled = true;
      try {
        await SN.api.patch('/api/me/favorites/' + encodeURIComponent(articleId), { folderId });
        await loadFavorites();
        render();
        SN.toast('已更新收藏夹');
      } catch (error) {
        sel.disabled = false;
        SN.toast(error.message || '移动失败');
      }
    }));
  }

  function openNewFolderModal() {
    if (!apiMode) { SN.toast('收藏夹管理需要连接服务器'); return; }
    SN.openModal(`<h2>新建收藏夹</h2><p class="m-sub">给一组文章一个更容易找到的名字。</p><form class="auth-form" data-folder-form><div class="field"><label>收藏夹名称</label><input class="input" name="name" maxlength="30" placeholder="例如：待读的地底世界设定" required></div><p class="tiny" style="color:var(--danger);min-height:16px" data-folder-error></p><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">创建</button></div></form>`);
    const form = SN.qs('[data-folder-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = form.querySelector('[name="name"]');
      const name = (input.value || '').trim();
      const err = form.querySelector('[data-folder-error]');
      if (!name) { err.textContent = '请填写收藏夹名称'; return; }
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        await SN.api.post('/api/me/favorite-folders', { name });
        SN.closeModal();
        await loadFavorites();
        render();
        SN.toast('收藏夹已创建');
      } catch (error) {
        submit.disabled = false;
        err.textContent = error.message || '创建失败';
      }
    });
  }

  function openFolderManager() {
    if (!apiMode) { SN.toast('收藏夹管理需要连接服务器'); return; }
    if (!folders.length) {
      SN.openModal(`<h2>管理收藏夹</h2><p class="m-sub">你还没有收藏夹，可以先新建一个，再把收藏的文章分进去。</p><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>关闭</button></div>`);
      return;
    }
    SN.openModal(`<p class="eyebrow">FOLDERS</p><h2 style="margin-top:8px">管理收藏夹</h2><p class="m-sub">可以重命名或删除收藏夹。删除后，里面的文章会回到“未分类”，书签本身不会取消。</p>
      <div style="max-height:46vh;overflow:auto;margin-top:10px">${folders.map((f) => `<div class="row" style="gap:8px;margin-bottom:8px;align-items:center"><input class="input" data-folder-name-input="${SN.esc(f.id)}" value="${SN.esc(f.name)}" maxlength="30" style="height:34px;min-width:0"><span class="tiny muted" style="flex:none">${countInFolder(f.id)} 篇</span><button class="btn btn--quiet btn--sm" type="button" data-folder-rename="${SN.esc(f.id)}">保存</button><button class="btn btn--quiet btn--sm" type="button" style="color:var(--danger)" data-folder-delete="${SN.esc(f.id)}">删除</button></div>`).join('')}</div>
      <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>关闭</button></div>`);
    SN.qsa('[data-folder-rename]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.folderRename;
      const folder = folders.find((f) => f.id === id);
      const input = SN.qs('[data-folder-name-input="' + id + '"]');
      const name = input ? input.value.trim() : '';
      if (!folder) return;
      if (!name) { SN.toast('收藏夹名称不能为空'); return; }
      if (name === folder.name) { SN.toast('名称没有变化'); return; }
      b.disabled = true;
      try {
        await SN.api.patch('/api/me/favorite-folders/' + encodeURIComponent(id), { name });
        await loadFavorites();
        render();
        SN.toast('收藏夹名称已保存');
        openFolderManager();
      } catch (error) {
        b.disabled = false;
        SN.toast(error.message || '重命名失败');
      }
    }));
    SN.qsa('[data-folder-delete]').forEach((b) => b.addEventListener('click', () => {
      const folder = folders.find((f) => f.id === b.dataset.folderDelete);
      if (folder) openDeleteFolderModal(folder);
    }));
  }

  function openDeleteFolderModal(folder) {
    const count = countInFolder(folder.id);
    SN.openModal(`<h2>删除收藏夹？</h2><p class="m-sub">「${SN.esc(folder.name)}」删除后，其中的 ${count} 篇收藏会回到“未分类”，文章仍会保留在收藏中。</p>
      <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="button" data-confirm-folder-delete>确认删除</button></div>`);
    const btn = SN.qs('[data-confirm-folder-delete]');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await SN.api.del('/api/me/favorite-folders/' + encodeURIComponent(folder.id));
        SN.closeModal();
        await loadFavorites();
        render();
        SN.toast('收藏夹已删除');
      } catch (error) {
        btn.disabled = false;
        SN.toast(error.message || '删除失败');
      }
    });
  }
})();
