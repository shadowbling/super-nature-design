(function () {
  const SN = window.SN;

  function openAppealModal() {
    if (!SN.apiMode) { SN.toast('提交申诉需要连接后端'); return; }
    const me = SN.auth.user();
    if (!me) { SN.openLogin('login'); return; }
    SN.openModal(`<p class="eyebrow">APPEAL</p><h2 style="margin-top:8px">提交申诉</h2><p class="m-sub">对审核、评分或社区处置有异议时，可以在这里提交材料；复核结果会通过站内信通知。</p>
      <form class="auth-form" data-appeal-form>
        <div class="form-grid">
          <div class="field"><label>申诉对象类型</label><select class="select" id="appeal-target-type"><option value="user">账号 / 处罚</option><option value="article">文章</option><option value="comment">评论</option><option value="post">频道帖子</option></select></div>
          <div class="field"><label>对象 ID</label><input class="input" id="appeal-target-id" value="${SN.esc(me.id)}" placeholder="账号申诉可留空；文章/评论/帖子请填 ID"></div>
        </div>
        <div class="field"><label>处罚编号（可选）</label><input class="input" id="appeal-sanction-id" placeholder="账号申诉会自动关联最近一次生效处罚"></div>
        <div class="field"><label>申诉理由</label><textarea class="textarea" id="appeal-reason" style="min-height:100px" placeholder="请说明你认为哪项处理有误，以及希望复核的内容。" required></textarea></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">提交申诉</button></div>
      </form>`);
    const form = SN.qs('[data-appeal-form]');
    if (!form) return;
    const typeSelect = document.getElementById('appeal-target-type');
    const idInput = document.getElementById('appeal-target-id');
    typeSelect.addEventListener('change', () => { idInput.value = typeSelect.value === 'user' ? me.id : ''; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const targetType = typeSelect.value;
      const targetId = (idInput.value || '').trim() || (targetType === 'user' ? me.id : '');
      const reason = (document.getElementById('appeal-reason').value || '').trim();
      const sanctionId = (document.getElementById('appeal-sanction-id').value || '').trim();
      if (!targetId) { SN.toast('请填写申诉对象 ID'); return; }
      if (reason.length < 8) { SN.toast('申诉理由至少需要 8 个字'); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const res = await SN.api.post('/api/appeals', { targetType, targetId, sanctionId: sanctionId || null, reason });
        SN.closeModal();
        SN.toast('申诉已提交：' + (res.appealId || '已进入复核队列'));
      } catch (error) {
        btn.disabled = false;
        SN.toast(error.message || '申诉提交失败');
      }
    });
  }

  function openExportDataModal() {
    if (!SN.apiMode) { SN.toast('数据导出需要连接后端'); return; }
    SN.openModal(`<p class="eyebrow">DATA EXPORT</p><h2>下载账号数据</h2><p class="m-sub">导出文件包含账号资料、身份、文章、评论、频道帖子、收藏夹、关注、拉黑、浏览历史、通知、点赞 / 点踩、举报与申诉记录。请输入当前密码确认。</p>
      <form class="auth-form" data-export-me-form>
        <div class="field"><label>当前密码</label><input class="input" name="password" type="password" autocomplete="current-password" required></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">下载 JSON</button></div>
      </form>`);
    const form = SN.qs('[data-export-me-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const password = form.querySelector('[name="password"]').value || '';
      if (!password) { SN.toast('请输入当前密码'); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const res = await fetch('/api/me/export', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'SuperNature' }, body: JSON.stringify({ password }) });
        if (!res.ok) {
          let message = '导出失败';
          try { const json = await res.json(); message = (json && json.error && json.error.message) || message; } catch (err) { /* ignore */ }
          throw new Error(message);
        }
        const blob = await res.blob();
        const disposition = res.headers.get('Content-Disposition') || '';
        const match = disposition.match(/filename="?([^";]+)"?/);
        const filename = match ? match[1] : 'super-nature-export.json';
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = filename;
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        SN.closeModal();
        SN.toast('账号数据已下载');
      } catch (error) {
        btn.disabled = false;
        SN.toast(error.message || '导出失败');
      }
    });
  }

  function openDeleteAccountModal() {
    if (!SN.apiMode) { SN.toast('账号注销需要连接后端'); return; }
    SN.openModal(`<p class="eyebrow">DELETE ACCOUNT</p><h2>注销账号</h2><p class="m-sub">此操作不可撤销。注销后账号资料、收藏、关注、拉黑、浏览历史、通知、点赞 / 点踩和私信会话将被删除；你发表的文章与评论会保留，但作者一律显示为“已注销”。</p>
      <form class="auth-form" data-delete-account-form>
        <div class="field"><label>当前密码</label><input class="input" name="password" type="password" autocomplete="current-password" required></div>
        <div class="field"><label>输入“注销账号”确认</label><input class="input" name="confirmation" autocomplete="off" placeholder="注销账号" required></div>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit" style="color:#fff">确认注销账号</button></div>
      </form>`);
    const form = SN.qs('[data-delete-account-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const password = form.querySelector('[name="password"]').value || '';
      const confirmation = (form.querySelector('[name="confirmation"]').value || '').trim();
      if (!password) { SN.toast('请输入当前密码'); return; }
      if (confirmation !== '注销账号') { SN.toast('请输入完整的“注销账号”以确认'); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await SN.api.post('/api/me/delete', { password, confirmation });
        SN.closeModal();
        SN.session = { loggedIn: false, user: null };
        try { localStorage.removeItem('sn_profile_theme'); localStorage.removeItem('sn_profile_pattern'); } catch (err) { /* ignore */ }
        SN.toast('账号已注销');
        setTimeout(() => { location.href = 'index.html'; }, 600);
      } catch (error) {
        btn.disabled = false;
        SN.toast(error.message || '注销失败');
      }
    });
  }

  function openEmailVerifyModal() {
    if (!SN.apiMode) { SN.toast('邮箱验证需要连接后端'); return; }
    const me = SN.auth.user();
    if (!me) { SN.openLogin('login'); return; }
    const hasVerified = !!me.emailVerifiedAt;
    const initialEmail = me.email && !hasVerified ? me.email : '';
    const currentLabel = me.email
      ? `${SN.esc(me.email)} <span class="badge ${hasVerified ? 'badge--pine' : 'badge--gold'}">${hasVerified ? '已验证' : '未验证'}</span>`
      : '未绑定';
    SN.openModal(`<p class="eyebrow">EMAIL VERIFICATION</p><h2>${hasVerified ? '修改安全邮箱' : '验证安全邮箱'}</h2>
      <p class="m-sub">验证码会发送到新的安全邮箱。确认后邮箱会被更新，并用于登录、找回密码与安全通知。</p>
      <p class="small muted">当前邮箱：${currentLabel}</p>
      <form class="auth-form" data-email-verify-form>
        <div class="field"><label>安全邮箱 <span class="tiny muted">（必填）</span></label><input class="input" name="email" type="email" value="${SN.esc(initialEmail)}" placeholder="输入要验证或更换的邮箱地址" autocomplete="email" required></div>
        <div class="field"><label>当前密码</label><input class="input" name="password" type="password" placeholder="用于确认身份" autocomplete="current-password" required></div>
        <div class="field"><label>邮箱验证码</label><div class="row" style="gap:8px;align-items:center"><input class="input" name="code" type="text" inputmode="numeric" maxlength="6" placeholder="6 位数字" autocomplete="one-time-code" style="flex:1"><button class="btn btn--ghost btn--sm" type="button" data-email-send style="white-space:nowrap">发送验证码</button></div><span class="hint" data-email-hint>验证码 10 分钟内有效。</span></div>
        <p class="tiny" data-email-info style="color:var(--ok); margin:0 0 8px; min-height:16px"></p>
        <p class="tiny" data-email-error style="color:var(--accent); margin:0 0 8px; min-height:16px"></p>
        <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">验证并更新邮箱</button></div>
      </form>`);
    const form = SN.qs('[data-email-verify-form]');
    if (!form) return;
    const sendButton = form.querySelector('[data-email-send]');
    const emailInput = form.querySelector('[name="email"]');
    const passwordInput = form.querySelector('[name="password"]');
    const info = form.querySelector('[data-email-info]');
    const err = form.querySelector('[data-email-error]');
    const showInfo = (msg) => { if (info) info.textContent = msg || ''; };
    const showError = (msg) => { if (err) err.textContent = msg || ''; };
    if (sendButton) sendButton.addEventListener('click', async () => {
      showError('');
      const email = String(emailInput.value || '').trim().toLowerCase();
      const password = String(passwordInput.value || '');
      if (!email) { showError('请输入安全邮箱'); return; }
      if (!password) { showError('请输入当前密码'); return; }
      if (hasVerified && email === String(me.email || '').toLowerCase()) { showError('该邮箱已经完成验证，请输入新的邮箱地址'); return; }
      const label = sendButton.textContent;
      sendButton.disabled = true;
      sendButton.textContent = '发送中…';
      try {
        const res = await SN.api.post('/api/auth/email/request-code', { email, password });
        emailInput.disabled = true;
        passwordInput.disabled = true;
        SN.startCooldown(sendButton, res.resendAfterSeconds || 60, '重新发送验证码');
        showInfo('验证码已发送至 ' + email + '，请查收。');
        const codeInput = form.querySelector('[name="code"]');
        if (codeInput) codeInput.focus();
      } catch (error) {
        sendButton.disabled = false;
        sendButton.textContent = label;
        if (error.code === 'code_too_soon' && error.details && error.details.retryAfter) {
          SN.startCooldown(sendButton, error.details.retryAfter, '重新发送验证码');
        }
        showError(error.message || '验证码发送失败，请稍后重试');
      }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('');
      const email = String(emailInput.value || '').trim().toLowerCase();
      const code = String(form.querySelector('[name="code"]').value || '').trim();
      if (!email) { showError('请输入安全邮箱'); return; }
      if (!/^[0-9]{6}$/.test(code)) { showError('请输入 6 位邮箱验证码'); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.dataset.label = btn.textContent;
      btn.textContent = '验证中…';
      try {
        await SN.api.post('/api/auth/email/verify', { email, code });
        SN.closeModal();
        SN.toast('邮箱已验证');
        setTimeout(() => location.reload(), 450);
      } catch (error) {
        btn.disabled = false;
        btn.textContent = btn.dataset.label || '验证并更新邮箱';
        showError(error.message || '验证失败，请稍后重试');
      }
    });
  }

  async function loadBlockedUsers() {
    const mount = document.getElementById('settings-block-list');
    if (!mount) return;
    if (!SN.apiMode) {
      const users = (SN.store ? SN.store.getBlocks() : []).map((id) => SN.person(id) || (SN.data.users && SN.data.users[id])).filter(Boolean);
      renderBlockedUsers(mount, users);
      return;
    }
    try {
      const res = await SN.api.get('/api/me/blocks');
      renderBlockedUsers(mount, res.users || []);
    } catch (error) {
      mount.innerHTML = `<div class="notice">拉黑名单读取失败：${SN.esc(error.message || '请稍后重试。')}</div>`;
    }
  }

  function renderBlockedUsers(mount, users) {
    if (!users.length) {
      mount.innerHTML = '<p class="small muted" style="margin:0">你还没有拉黑任何用户。</p>';
      return;
    }
    mount.innerHTML = users.map((u) => `<div class="row-between" style="gap:12px;padding:10px 0;border-top:1px solid var(--rule)">
      <div class="row" style="gap:9px;min-width:0">${SN.avatar(u.name, u.color || 'c1', 'sm')}<div><strong style="font-size:12px">${SN.esc(u.name)}</strong><div class="tiny muted">@${SN.esc(u.handle || u.id)}${u.blockedAt ? ' · 拉黑于 ' + SN.esc(String(u.blockedAt).slice(0, 10)) : ''}</div></div></div>
      <button class="btn btn--quiet btn--sm" type="button" data-unblock-user="${SN.esc(u.id)}">解除拉黑</button>
    </div>`).join('');
    SN.qsa('[data-unblock-user]', mount).forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        await SN.store.unblock(b.dataset.unblockUser);
        SN.toast('已解除拉黑');
        await loadBlockedUsers();
      } catch (error) {
        b.disabled = false;
      }
    }));
  }

  window.SN_PAGE = function () {
    if (!SN.auth.isLoggedIn()) { document.getElementById('main').innerHTML = SN.auth.gate('登录后修改设置', '该页面包含账号相关内容，登录后即可查看和操作。'); return; }
    const me = SN.auth.user();
    const privacy = (me && me.privacy) || {};
    const preferences = (me && me.preferences) || {};
    const notifications = preferences.notifications || {};
    const readingPrefs = preferences.reading || {};
    const readingSize = readingPrefs.fontSize || 'normal';
    const readingSerif = readingPrefs.serif !== false;
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head">
        <div class="container"><p class="eyebrow">SETTINGS / 设置</p><h1 class="page-title">把这里调成你习惯的样子。</h1><p class="lead" style="margin-top:10px">账号、隐私、阅读与通知。所有改动只影响你自己。</p></div>
      </section>
      <div class="container settings-layout">
        <aside class="settings-nav">
          <a class="is-active" href="#account">账号资料</a><a href="#privacy">隐私</a><a href="#blocks">拉黑名单</a><a href="#reading">阅读偏好</a><a href="#notifications">通知</a><a href="#security">安全</a><a href="#data">数据与账号</a>
        </aside>
        <div>
          <section class="settings-section" id="account">
            <h2>账号资料</h2><p class="sub">这些信息会显示在你的个人主页与文章作者栏。</p>
            <div class="row" style="gap:18px;margin-bottom:22px">${SN.avatar(me.name, me.color || 'c1', 'lg')}<div><p class="tiny muted" style="margin:0">头像使用昵称首字生成；如需更换，请先修改昵称。</p></div></div>
            <div class="form-grid">
              <div class="field"><label>昵称</label><input class="input" id="set-nickname" value="${SN.esc(me.name)}"></div>
              <div class="field"><label>用户名 / Handle</label><input class="input" value="${SN.esc(me.handle || '')}" disabled><span class="hint">用于个人主页地址；当前版本暂不支持修改 Handle。</span></div>
              <div class="field full"><label>个人简介</label><textarea class="textarea" id="set-bio">${SN.esc(me.bio || '')}</textarea></div>
              <div class="field"><label>安全邮箱</label><div class="row-between" style="gap:10px;align-items:center;min-height:38px"><div style="min-width:0"><strong style="overflow-wrap:anywhere">${me.email ? SN.esc(me.email) : '未绑定'}</strong>${me.email ? ` <span class="badge ${me.emailVerifiedAt ? 'badge--pine' : 'badge--gold'}">${me.emailVerifiedAt ? '已验证' : '未验证'}</span>` : ''}</div><button class="btn btn--ghost btn--sm" type="button" data-verify-email>${me.email ? (me.emailVerifiedAt ? '修改邮箱' : '验证邮箱') : '绑定邮箱'}</button></div><span class="hint">仅用于登录、找回密码与安全通知，不公开展示。</span></div>
            </div>
          </section>

          <section class="settings-section" id="privacy">
            <h2>隐私</h2><p class="sub">控制别人能看到什么，以及站点记录什么。</p>
            <div class="stack" style="gap:14px">
              <label class="check"><input type="checkbox" id="set-public-profile" ${privacy.hide_profile ? '' : 'checked'}>公开个人主页（所有人可见你的文章与身份）</label>
              <label class="check"><input type="checkbox" id="set-public-favorites" ${privacy.show_favorites === false ? '' : 'checked'}>公开收藏夹（关闭后仅自己可见）</label>
              <label class="check"><input type="checkbox" id="set-public-following" ${privacy.show_following === false ? '' : 'checked'}>公开订阅 / 关注列表（关闭后他人无法查看你关注的人）</label>
              <label class="check"><input type="checkbox" id="set-record-history" ${privacy.record_history === false ? '' : 'checked'}>记录浏览历史（可随时清空）</label>
              <label class="check"><input type="checkbox" id="set-allow-dm" ${privacy.allow_dm === false ? '' : 'checked'}>允许其他用户给我发私信</label>
            </div>
          </section>

          <section class="settings-section" id="blocks">
            <h2>拉黑名单</h2><p class="sub">拉黑后，对方不能查看你的主页、评论你的文章或向你发起论战；不会出现在你的推荐和检索结果中。季刊中的对应文章默认折叠，管理员也可设为仅提示。解除后这些限制立即消失。</p>
            <div id="settings-block-list" class="small muted">加载中…</div>
          </section>

          <section class="settings-section" id="reading">
            <h2>阅读偏好</h2><p class="sub">只影响你登录后阅读文章时的字号与字体。</p>
            <div class="form-grid">
              <div class="field"><label>正文字号</label><div class="radio-row"><label class="radio-pill"><input type="radio" name="reading-size" value="small" ${readingSize === 'small' ? 'checked' : ''}>小</label><label class="radio-pill"><input type="radio" name="reading-size" value="normal" ${readingSize === 'normal' ? 'checked' : ''}>标准</label><label class="radio-pill"><input type="radio" name="reading-size" value="large" ${readingSize === 'large' ? 'checked' : ''}>大</label></div></div>
              <div class="field"><label>正文衬线</label><div class="radio-row"><label class="radio-pill"><input type="radio" name="reading-serif" value="serif" ${readingSerif ? 'checked' : ''}>宋体</label><label class="radio-pill"><input type="radio" name="reading-serif" value="sans" ${readingSerif ? '' : 'checked'}>黑体</label></div></div>
            </div>
          </section>

          <section class="settings-section" id="notifications">
            <h2>邮件通知</h2><p class="sub">站内通知始终保留；以下邮件类别可单独关闭。账号安全与邮箱验证邮件始终发送。</p>
            <div class="stack" style="gap:14px">
              <label class="check"><input type="checkbox" id="set-notify-review" ${notifications.review === false ? '' : 'checked'}>文章审核结果</label>
              <label class="check"><input type="checkbox" id="set-notify-journal" ${notifications.journal === false ? '' : 'checked'}>季刊评审结果</label>
              <label class="check"><input type="checkbox" id="set-notify-community" ${notifications.community === false ? '' : 'checked'}>举报、申诉与社区处置结果</label>
            </div>
          </section>

          <section class="settings-section" id="security">
            <h2>安全</h2><p class="sub">账号安全与登录设备。</p>
            <div class="form-grid">
              <div class="field"><label>当前密码</label><input class="input" id="set-current-password" type="password" autocomplete="current-password" placeholder="••••••••"></div>
              <div class="field"><label>新密码</label><input class="input" id="set-new-password" type="password" autocomplete="new-password" placeholder="至少 8 位"></div>
            </div>
            <div class="row" style="margin-top:12px"><button class="btn btn--ghost btn--sm" type="button" data-change-password>更新密码并退出其他设备</button></div>
            <div class="data-list" style="margin-top:14px"><div class="data-row"><dt>当前设备</dt><dd>执行修改后，本设备保持登录，其他设备会话失效。</dd></div></div>
          </section>

          <section class="settings-section" id="data">
            <h2>数据与账号</h2><p class="sub">导出、申诉或注销。</p>
            <div class="data-list"><div class="data-row"><dt>导出数据</dt><dd>导出你的账号资料、身份、文章、评论、收藏与关注等数据（JSON）。<button class="text-link" type="button" data-export-me style="border:0;background:none;padding:0;cursor:pointer">下载数据</button></dd></div><div class="data-row"><dt>申诉</dt><dd>对审核、评分或社区处置有异议。<button class="text-link" type="button" data-open-appeal style="border:0;background:none;padding:0;cursor:pointer">提交申诉</button></dd></div><div class="data-row"><dt>注销账号</dt><dd>注销后账号资料会被清除，文章与评论保留但作者显示为“已注销”；收藏、关注、拉黑、浏览历史、通知、点赞 / 点踩和私信会被删除，此操作不可撤销。<button class="text-link" type="button" data-delete-me style="border:0;background:none;padding:0;cursor:pointer;color:var(--accent)">注销账号</button></dd></div></div>
          </section>

          <div class="row" style="justify-content:flex-end;gap:8px;padding-top:6px"><button class="btn btn--ghost" data-reset>取消</button><button class="btn btn--accent" data-save>保存设置</button></div>
        </div>
      </div>`;

    SN.qsa('.settings-nav a').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const target = document.querySelector(a.getAttribute('href'));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      SN.qsa('.settings-nav a').forEach((x) => x.classList.remove('is-active'));
      a.classList.add('is-active');
    }));
    SN.qsa('[data-change-password]').forEach((b) => b.addEventListener('click', async () => {
      if (!SN.apiMode) { SN.toast('密码修改需要连接后端'); return; }
      const currentPassword = document.getElementById('set-current-password')?.value || '';
      const newPassword = document.getElementById('set-new-password')?.value || '';
      if (!currentPassword || !newPassword) { SN.toast('请填写当前密码和新密码'); return; }
      if (newPassword.length < 8) { SN.toast('新密码至少需要 8 位'); return; }
      b.disabled = true;
      try {
        await SN.api.post('/api/auth/password', { currentPassword, newPassword });
        const current = document.getElementById('set-current-password');
        const next = document.getElementById('set-new-password');
        if (current) current.value = '';
        if (next) next.value = '';
        SN.toast('密码已更新，其他设备已退出登录');
      } catch (error) { SN.toast(error.message || '密码修改失败'); }
      finally { b.disabled = false; }
    }));
    SN.qsa('[data-open-appeal]').forEach((b) => b.addEventListener('click', openAppealModal));
    SN.qsa('[data-verify-email]').forEach((b) => b.addEventListener('click', openEmailVerifyModal));
    SN.qsa('[data-export-me]').forEach((b) => b.addEventListener('click', openExportDataModal));
    SN.qsa('[data-delete-me]').forEach((b) => b.addEventListener('click', openDeleteAccountModal));
    SN.qsa('[data-save]').forEach((b) => b.addEventListener('click', async () => {
      if (!SN.apiMode) { SN.toast('设置已保存（演示）'); return; }
      const nickname = (document.getElementById('set-nickname')?.value || '').trim();
      const bio = document.getElementById('set-bio')?.value || '';
      if (nickname.length < 2) { SN.toast('昵称至少需要 2 个字符'); return; }
      const payload = {
        nickname, bio,
        privacy: {
          hide_profile: !(document.getElementById('set-public-profile')?.checked),
          show_favorites: !!document.getElementById('set-public-favorites')?.checked,
          show_following: !!document.getElementById('set-public-following')?.checked,
          record_history: !!document.getElementById('set-record-history')?.checked,
          allow_dm: !!document.getElementById('set-allow-dm')?.checked
        },
        preferences: {
          notifications: {
            review: !!document.getElementById('set-notify-review')?.checked,
            journal: !!document.getElementById('set-notify-journal')?.checked,
            community: !!document.getElementById('set-notify-community')?.checked
          },
          reading: {
            fontSize: (document.querySelector('input[name="reading-size"]:checked') || {}).value || 'normal',
            serif: ((document.querySelector('input[name="reading-serif"]:checked') || {}).value || 'serif') === 'serif'
          }
        }
      };
      try {
        const res = await SN.api.patch('/api/me', payload);
        SN.session = { loggedIn: true, user: res.user };
        SN.toast('设置已保存');
        setTimeout(() => location.reload(), 400);
      } catch (error) { SN.toast(error.message || '保存失败'); }
    }));
    SN.qsa('[data-reset]').forEach((b) => b.addEventListener('click', () => {
      if (SN.apiMode) { location.reload(); return; }
      SN.toast('已恢复上次保存的设置');
    }));
    loadBlockedUsers();
  };
})();

