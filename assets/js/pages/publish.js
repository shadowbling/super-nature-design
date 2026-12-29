(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const target = params.get('target') || '';
  const editing = params.get('edit') || '';
  const isDebate = params.get('mode') === 'debate' || !!target;
  const editArticle = editing ? SN.article(editing) : null;

  window.SN_PAGE = function () {
    if (!SN.auth.isLoggedIn()) { document.getElementById('main').innerHTML = SN.auth.gate('登录后投稿', '该页面包含账号相关内容，登录后即可查看和操作。'); return; }
    const me = SN.auth.user();
    const call = d.currentCall;
    const identities = d.identities.filter((i) => i.owner === (me ? me.id : ''));
    const main = document.getElementById('main');
    main.innerHTML = `
      <section class="page-head" style="padding-bottom:24px">
        <div class="container">
          <span class="crumb"><a href="index.html">首页</a><span>/</span><span class="cur">${editing ? '修改文章' : isDebate ? '发起论战' : '投稿'}</span></span>
          <div class="head-row" style="margin-top:14px">
            <div><p class="eyebrow">SUBMISSION / ${isDebate ? 'DEBATE' : 'ARTICLE'}</p><h1 class="page-title">${editing ? '修改文章，重新送审。' : isDebate ? '写一篇 @ 某篇文章的论战。' : '把你的设定，写成一份可被引用的文献。'}</h1><p class="lead" style="margin-top:12px">${isDebate ? '论战只允许输入目标文章编号；所用身份类别必须与目标文章作者一致。' : '投稿会先经过编辑审核；通过后才会显示在文献库，并自动进入本期季刊的候选池。'}</p></div>
            <div class="head-side"><span class="status">提交后进入审核</span></div>
          </div>
        </div>
      </section>

      <div class="container publish-layout">
        <form id="publish-form" novalidate>
          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">01</span><div><h2>标题与摘要</h2><p>标题会显示在检索结果与季刊目录中；摘要至少 8 个字。</p></div></div>
            <div class="field" style="margin-bottom:18px"><label>文章标题 <span class="req">*</span></label><input class="input" name="title" placeholder="例如：玄幻灵力与西幻魔力概念的起源发展以及在叙事学上的应用异同" value="${editArticle ? SN.esc(editArticle.title) : ''}"><span class="hint">建议 10–40 字，避免使用“浅谈”“略论”等空泛前缀。</span></div>
            <div class="field" style="margin-bottom:18px"><label>副标题（可选）</label><input class="input" name="subtitle" placeholder="一句话补充文章的问题意识" value="${editArticle ? SN.esc(editArticle.subtitle || '') : ''}"></div>
            <div class="field"><label>摘要 / 简介 <span class="req">*</span></label><textarea class="textarea" name="abstract" maxlength="300" placeholder="用 2–3 句话说明：你讨论什么、用什么材料、得出什么判断。">${editArticle ? SN.esc(editArticle.abstract) : ''}</textarea><div class="row-between"><span class="hint">至少 8 个字，最多 300 字。</span><span class="hint"><span id="abs-count">0</span> / 300</span></div></div>
          </div>

          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">02</span><div><h2>关键词与正文</h2><p>关键词用于检索；正文请上传你自行排版的 PDF / Word / JPG。</p></div></div>
            <div class="field" style="margin-bottom:18px"><label>关键词 / Tag <span class="req">*</span></label><div class="row" id="tag-row" style="gap:6px;margin-bottom:6px">${(editArticle ? editArticle.tags : []).map((t) => `<span class="chip is-active" data-tag>${SN.esc(t)} <button type="button" style="border:0;background:none;color:inherit;padding:0;font-size:12px">×</button></span>`).join('')}</div><input class="input" id="tag-input" placeholder="输入后按回车添加，例如：叙事学"><span class="hint">最多 6 个；建议 2–4 个。</span></div>
            <div class="field"><label>正文文件 <span class="req">*</span></label><label class="upload-box" for="file-input"><span class="ico">↥</span><strong>点击上传，或把文件拖到这里</strong><span>支持 PDF、DOCX、JPG；单文件不超过 25MB。<br>网站会扫描并直接输出内容，尽量保留你的版式与图像。</span><input id="file-input" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg" hidden></label><div class="row small muted" id="file-note" style="margin-top:8px"><span>${editArticle ? '当前文件：已上传（修改后可替换）' : '尚未选择文件'}</span><span>·</span><span>默认不允许下载源文件，可在发布设置中开启</span></div></div>
          </div>

          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">03</span><div><h2>原创与引用</h2><p>转载必须填写原文链接；引用站内文章必须填写准确编号。</p></div></div>
            <div class="field" style="margin-bottom:18px"><label>原创声明 <span class="req">*</span></label><div class="radio-row"><label class="radio-pill"><input type="radio" name="original" value="1" checked>原创</label><label class="radio-pill"><input type="radio" name="original" value="0">转载 / 翻译</label></div><div class="field" id="source-field" hidden style="margin-top:12px"><label>原文链接 <span class="req">*</span></label><input class="input" id="source-url" placeholder="https://…"></div></div>
            <div class="field"><label class="check"><input type="checkbox" id="cite-check">本文引用了站内文章</label><div id="cite-fields" hidden style="margin-top:10px"><div class="row" style="gap:8px"><input class="input" style="max-width:280px" placeholder="输入文章编号，如 SN-A-20261212-8F3K"><button class="btn btn--ghost btn--sm" type="button" data-add-cite>添加引用</button></div><div class="row" id="cite-list" style="margin-top:8px"></div><span class="hint">可添加多篇；编号必须完整，否则阅读页的 @ 关系会断开。</span></div></div>
          </div>

          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">04</span><div><h2>身份与分区</h2><p>不同分区对身份类型有不同限制；支持多个身份联合投稿。</p></div></div>
            <div class="form-grid">
              <div class="field"><label>投稿身份 <span class="req">*</span></label><select class="select" id="identity-select">${identities.map((i) => `<option value="${i.id}" data-kind="${i.kind}">${SN.esc(i.name)} · ${i.kind === 'self' ? '本尊' : '虚拟身份'}</option>`).join('')}</select><span class="hint" id="identity-hint">A 区仅允许本尊身份；D 区须与目标文章作者身份类别一致。</span></div>
              <div class="field"><label>联合投稿（可选）</label><button class="btn btn--ghost" type="button" data-joint>${SN.icon('users')}添加联合投稿身份</button><div id="joint-list" class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"></div>${editArticle && (editArticle.coauthors || []).length ? `<div class="tiny muted" style="margin-top:6px">当前联合作者：${editArticle.coauthors.map((c) => SN.esc(c.name)).join('、')}</div>` : ''}<span class="hint">对方接受邀请后才会出现在作者栏；自己的其他身份会自动接受；每篇文章最多 8 位联合作者。</span></div>
              <div class="field full"><label>投稿分区 <span class="req">*</span></label><div class="radio-row" id="zone-options">${d.zones.map((z) => `<label class="radio-pill"><input type="radio" name="zone" value="${z.key}"${z.key === 'C' ? ' checked' : ''}>${z.key} · ${z.name}</label>`).join('')}</div><span class="hint" id="zone-hint">C 区允许本尊或虚拟身份，支持设定集与假文献格式。</span></div>
            </div>
          </div>

          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">05</span><div><h2>论战与季刊</h2><p>论战与季刊应征都是可选项，不影响文章本身发布。</p></div></div>
            <div class="field" style="margin-bottom:18px"><label class="check"><input type="checkbox" id="debate-check"${isDebate ? ' checked' : ''}>本文是 @ 某篇文章的论战</label><div id="debate-field" ${isDebate ? '' : 'hidden'} style="margin-top:10px"><input class="input" id="debate-target" placeholder="输入目标文章编号，如 SN-B-20261210-4T8R" value="${SN.esc(target)}"><span class="hint">只允许输入文章编号；被 @ 的文章已删除或隐藏时，发布页会提醒你。</span></div></div>
            <div class="field"><label class="check"><input type="checkbox" id="journal-check"${call ? '' : ' disabled'}>${call ? `应征本期季刊「${SN.esc(call.theme)}」` : '当前没有征稿中的季刊'}</label><span class="hint">季刊收录与常规审核相互独立；文章通过常规审核后，才会进入季刊评审。</span></div>
          </div>

          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">06</span><div><h2>发布设置</h2><p>默认不允许下载源文件；作者可自行调整。</p></div></div>
            <div class="form-grid">
              <div class="field"><label class="check"><input type="checkbox" id="download-check">允许下载源文件</label><span class="hint">开启后，读者可在阅读页下载你上传的原稿。</span></div>
            </div>
          </div>

          <div class="row-between" style="padding-top:22px;border-top:1px solid var(--rule)">
            <span class="small muted">提交即表示你确认拥有该内容的发布权，并同意编辑按分区规则审核。</span>
            <div class="row"><button class="btn btn--accent" type="submit">${editing ? '重新发布并送审' : isDebate ? '发布论战' : '发布文章'}</button></div>
          </div>
        </form>

        <aside class="publish-side">
          <div class="panel">
            <div class="side-title"><h3>投稿检查清单</h3><span>CHECKLIST</span></div>
            ${[
              ['标题与摘要', '摘要至少 8 个字'],
              ['关键词', '2–4 个，便于检索'],
              ['正文文件', 'PDF / DOCX / JPG'],
              ['原创与引用', '转载须附原文链接'],
              ['身份与分区', 'A 区仅限本尊'],
              ['论战 / 季刊', '可选，独立审核']
            ].map((it, i) => `<div class="pub-check"><span class="n">${String(i + 1).padStart(2, '0')}</span><div class="t"><b>${it[0]}</b>${it[1]}</div></div>`).join('')}
          </div>
          <div class="panel" style="margin-top:14px">
            <p class="eyebrow">CURRENT CALL</p>
            ${call ? `<h3 style="font-size:20px;margin-bottom:6px">${SN.esc(call.season)}<br>「${SN.esc(call.theme)}」</h3><p class="small muted" style="line-height:1.75;margin-bottom:12px">${call.deadline ? '截止 ' + SN.esc(call.deadline.replace(/-/g, '.')) : '截止日期待定'} · 已收到 ${call.submitted} 篇应征</p><a class="text-link" href="journals.html">查看征稿要求 ${SN.icon('arrow')}</a>` : `<h3 style="font-size:20px;margin-bottom:6px">本期征稿暂未开启</h3><p class="small muted" style="line-height:1.75;margin-bottom:12px">编辑部正在准备下一期内容。</p><a class="text-link" href="journals.html">查看往期季刊 ${SN.icon('arrow')}</a>`}
          </div>
          <div class="notice" style="margin-top:14px">投稿会进入编辑审核队列；处理结果会通过站内通知与已验证邮箱发送。被拒后可以选择降区至 B 区。</div>
        </aside>
      </div>`;

    setup();
  };

  function setup() {
    const abs = document.querySelector('[name="abstract"]');
    const count = document.getElementById('abs-count');
    const syncAbs = () => { if (count && abs) count.textContent = abs.value.length; };
    if (abs) { abs.addEventListener('input', syncAbs); syncAbs(); }

    const tagInput = document.getElementById('tag-input');
    const tagRow = document.getElementById('tag-row');
    if (tagInput) {
      tagInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const v = tagInput.value.trim();
          if (!v) return;
          if (tagRow.querySelectorAll('[data-tag]').length >= 6) { SN.toast('最多 6 个关键词'); return; }
          tagRow.insertAdjacentHTML('beforeend', `<span class="chip is-active" data-tag>${SN.esc(v)} <button type="button" style="border:0;background:none;color:inherit;padding:0;font-size:12px">×</button></span>`);
          tagInput.value = '';
        }
      });
    }
    document.addEventListener('click', (e) => {
      const x = e.target.closest('[data-tag] button');
      if (x) x.closest('[data-tag]').remove();
    });

    const file = document.getElementById('file-input');
    const fileNote = document.getElementById('file-note');
    if (file) file.addEventListener('change', () => {
      if (file.files && file.files[0]) {
        fileNote.innerHTML = `<span>已选择：${SN.esc(file.files[0].name)} · ${(file.files[0].size / 1024 / 1024).toFixed(1)} MB</span><span>·</span><span>上传后会自动扫描正文</span>`;
      }
    });

    document.querySelectorAll('[name="original"]').forEach((r) => r.addEventListener('change', () => {
      const src = document.getElementById('source-field');
      if (src) src.hidden = document.querySelector('[name="original"]:checked').value !== '0';
    }));

    const citeCheck = document.getElementById('cite-check');
    const citeFields = document.getElementById('cite-fields');
    if (citeCheck) citeCheck.addEventListener('change', () => { citeFields.hidden = !citeCheck.checked; });
    const citeList = document.getElementById('cite-list');
    document.querySelectorAll('[data-add-cite]').forEach((btn) => btn.addEventListener('click', () => {
      const input = btn.parentElement.querySelector('input');
      const v = input.value.trim().toUpperCase();
      if (!/^SN-[A-E]-\d{8}-[A-Z0-9]{4}$/.test(v)) { SN.toast('编号格式不正确'); return; }
      if (!SN.article(v)) { SN.toast('没有找到这篇文章'); return; }
      citeList.insertAdjacentHTML('beforeend', `<span class="chip is-active" data-cite>${v} <button type="button" style="border:0;background:none;color:inherit;padding:0">×</button></span>`);
      input.value = '';
    }));

    const identity = document.getElementById('identity-select');
    const zoneOpts = document.querySelectorAll('[name="zone"]');
    const zoneHint = document.getElementById('zone-hint');
    const identityHint = document.getElementById('identity-hint');
    function syncZone() {
      const z = document.querySelector('[name="zone"]:checked').value;
      const opt = identity.options[identity.selectedIndex];
      const kind = opt.getAttribute('data-kind');
      if (z === 'A' && kind === 'virtual') {
        const self = Array.from(identity.options).find((o) => o.getAttribute('data-kind') === 'self');
        if (self) identity.value = self.value;
        SN.toast('A 区仅允许本尊身份，已切换到本尊');
      }
      if (z === 'A') identityHint.textContent = 'A 区仅允许本尊身份；审核要求更严格。';
      else if (z === 'B') identityHint.textContent = 'B 区允许本尊或虚拟身份；A 区未通过的文章可降区至此。';
      else if (z === 'C') identityHint.textContent = 'C 区允许本尊或虚拟身份，支持设定集与假文献格式。';
      else if (z === 'D') identityHint.textContent = 'D 区为论战：所用身份类别必须与目标文章作者一致。';
      else identityHint.textContent = 'E 区允许本尊或虚拟身份；引用站内设定须标注。';
      zoneHint.textContent = z === 'A' ? '审核要求较高，需本尊身份。' : z === 'D' ? '必须填写目标文章编号。' : '请确认内容与分区标准相符。';
    }
    zoneOpts.forEach((r) => r.addEventListener('change', syncZone));
    if (identity) identity.addEventListener('change', syncZone);
    syncZone();

    const debateCheck = document.getElementById('debate-check');
    const debateField = document.getElementById('debate-field');
    if (debateCheck) debateCheck.addEventListener('change', () => { debateField.hidden = !debateCheck.checked; });
    const debateTarget = document.getElementById('debate-target');
    if (debateTarget) debateTarget.addEventListener('blur', () => {
      const v = debateTarget.value.trim().toUpperCase();
      if (v && !SN.article(v)) SN.toast('目标文章已删除或隐藏，请确认编号');
    });

    const form = document.getElementById('publish-form');
    function readFileBase64(fileObj) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',').pop());
        reader.onerror = () => reject(new Error('读取文件失败'));
        reader.readAsDataURL(fileObj);
      });
    }
    function collectTags() {
      return Array.from(document.querySelectorAll('#tag-row [data-tag]')).map((el) => el.textContent.replace(/×\s*$/, '').trim()).filter(Boolean);
    }
    function collectCitations() {
      return Array.from(document.querySelectorAll('#cite-list [data-cite]')).map((el) => el.textContent.replace(/×\s*$/, '').trim()).filter(Boolean);
    }

    const currentUser = SN.auth.user();
    const jointSelections = [];
    const jointList = document.getElementById('joint-list');
    function renderJointSelections() {
      if (!jointList) return;
      jointList.innerHTML = jointSelections.map((sel) => `<span class="chip is-active" title="${SN.esc(sel.contribution || '未填写贡献说明')}">${SN.esc(sel.name)}${sel.owner === (currentUser && currentUser.id) ? ' · 自动接受' : ''}${sel.contribution ? ` · ${SN.esc(sel.contribution)}` : ''} <button type="button" data-joint-remove="${SN.esc(sel.identityId)}" style="border:0;background:none;color:inherit;padding:0;font-size:12px">×</button></span>`).join('');
    }
    renderJointSelections();
    if (jointList) jointList.addEventListener('click', (e) => {
      const remove = e.target.closest('[data-joint-remove]');
      if (!remove) return;
      const index = jointSelections.findIndex((x) => x.identityId === remove.dataset.jointRemove);
      if (index >= 0) jointSelections.splice(index, 1);
      renderJointSelections();
    });
    function openJointModal() {
      if (!SN.apiMode) { SN.toast('联合投稿邀请需要连接后端'); return; }
      const primaryId = identity ? identity.value : '';
      const busy = new Set([primaryId, ...((editArticle && editArticle.coauthors) || []).map((c) => c.identityId || c.id), ...jointSelections.map((s) => s.identityId)]);
      const blockedOwners = new Set(SN.store && SN.store.getBlocks ? SN.store.getBlocks() : []);
      const candidates = d.identities.filter((i) => !busy.has(i.id) && !blockedOwners.has(i.owner));
      const existingCount = ((editArticle && editArticle.coauthors) || []).length;
      if (existingCount + jointSelections.length >= 8) { SN.toast('每篇文章最多可以有 8 位联合作者'); return; }
      if (!candidates.length) {
        SN.openModal(`<p class="eyebrow">JOINT SUBMISSION</p><h2>没有可以邀请的身份</h2><p class="m-sub">你已添加当前可邀请的身份，或剩余用户都在拉黑关系中。</p><div class="row" style="justify-content:flex-end"><button class="btn btn--accent" type="button" data-close>知道了</button></div>`);
        return;
      }
      SN.openModal(`<p class="eyebrow">JOINT SUBMISSION</p><h2>添加联合投稿身份</h2><p class="m-sub">自己的其他身份会自动接受；其他用户的身份会收到站内邀请，接受后才会出现在作者栏。</p>
        <form class="auth-form" data-joint-form>
          <div class="field"><label>身份</label><select class="select" name="identityId" required>${candidates.map((i) => {
            const ownerName = (d.users && d.users[i.owner] && d.users[i.owner].name) || i.owner;
            return `<option value="${SN.esc(i.id)}">${SN.esc(i.name)}（${i.kind === 'self' ? '本尊' : '虚拟'} · ${SN.esc(ownerName)}${i.owner === (currentUser && currentUser.id) ? ' · 你的身份' : ''}）</option>`;
          }).join('')}</select></div>
          <div class="field"><label>贡献说明（可选）</label><input class="input" name="contribution" maxlength="200" placeholder="例如：共同撰写第三章 / 提供地图设定"></div>
          <div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">添加</button></div>
        </form>`);
      const jointForm = SN.qs('[data-joint-form]');
      if (!jointForm) return;
      jointForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const selectedId = jointForm.querySelector('[name="identityId"]').value;
        const found = d.identities.find((i) => i.id === selectedId);
        if (!found) return;
        jointSelections.push({ identityId: found.id, name: found.name, kind: found.kind, owner: found.owner, contribution: (jointForm.querySelector('[name="contribution"]').value || '').trim() });
        renderJointSelections();
        SN.closeModal();
      });
    }
    document.querySelectorAll('[data-joint]').forEach((b) => b.addEventListener('click', openJointModal));
    if (identity) identity.addEventListener('change', () => {
      const before = jointSelections.length;
      for (let i = jointSelections.length - 1; i >= 0; i--) if (jointSelections[i].identityId === identity.value) jointSelections.splice(i, 1);
      if (jointSelections.length !== before) renderJointSelections();
    });
    if (form) form.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = form.querySelector('[name="title"]').value.trim();
      const abstract = form.querySelector('[name="abstract"]').value.trim();
      if (title.length < 4) { SN.toast('请先填写文章标题'); return; }
      if (abstract.length < 8) { SN.toast('摘要至少需要 8 个字'); return; }
      const zone = document.querySelector('[name="zone"]:checked').value;
      const identityName = identity.options[identity.selectedIndex].text;
      const isDebateNow = document.getElementById('debate-check').checked;
      if (isDebateNow && zone !== 'D') { SN.toast('论战文章请选择 D 区'); return; }
      if (zone === 'D' && !isDebateNow) { SN.toast('D 区需要勾选“本文是论战文章”并填写目标文章编号'); return; }
      if (!collectTags().length) { SN.toast('请至少添加一个关键词'); return; }
      const original = (document.querySelector('[name="original"]:checked') || {}).value !== '0';
      const sourceUrl = (document.getElementById('source-url')?.value || '').trim();
      if (!original && !sourceUrl) { SN.toast('转载 / 翻译文章必须填写原文链接'); return; }
      const fileInput = document.getElementById('file-input');
      const selectedFile = fileInput && fileInput.files[0];
      if (!editing && !selectedFile) { SN.toast('请先上传正文文件（PDF / DOCX / JPG）'); return; }
      if (selectedFile && selectedFile.size > 25 * 1024 * 1024) { SN.toast('正文文件不能超过 25MB'); return; }
      SN.openModal(`<h2>确认发布？</h2><p class="m-sub">发布后文章会进入 ${zone} 区审核队列。${editing ? '修改后的文章会先隐藏，审核通过后重新显示。' : ''}</p>
        <dl class="data-list"><div class="data-row"><dt>标题</dt><dd>${SN.esc(title)}</dd></div><div class="data-row"><dt>分区</dt><dd>${SN.zone(zone).key} · ${SN.zone(zone).name}</dd></div><div class="data-row"><dt>身份</dt><dd>${SN.esc(identityName)}</dd></div>${jointSelections.length ? `<div class="data-row"><dt>联合投稿</dt><dd>${jointSelections.map((s) => `${SN.esc(s.name)}（${s.owner === (currentUser && currentUser.id) ? '自动接受' : '待邀请'}）`).join('、')}</dd></div>` : ''}<div class="data-row"><dt>类型</dt><dd>${isDebateNow ? '论战文章' : '普通文章'}</dd></div><div class="data-row"><dt>季刊</dt><dd>${document.getElementById('journal-check').checked && call ? '应征 ' + SN.esc(call.season) : '不应征'}</dd></div></dl>
        <div class="row" style="justify-content:flex-end;margin-top:20px"><button class="btn btn--ghost" data-close>再检查一下</button><button class="btn btn--accent" data-confirm-publish>确认发布</button></div>`);
      const confirm = SN.qs('[data-confirm-publish]');
      if (confirm) confirm.addEventListener('click', async () => {
        if (!SN.apiMode) {
          SN.closeModal();
          SN.toast(editing ? '修改稿已提交审核' : '已提交审核');
          return;
        }
        confirm.disabled = true;
        confirm.textContent = '正在提交…';
        try {
          const payload = {
            title,
            subtitle: form.querySelector('[name="subtitle"]')?.value.trim() || '',
            abstract,
            tags: collectTags(),
            identityId: identity.value,
            zone,
            original,
            sourceUrl: original ? null : sourceUrl,
            citations: collectCitations(),
            debateTarget: isDebateNow ? (document.getElementById('debate-target')?.value.trim() || '') : '',
            submitJournal: document.getElementById('journal-check')?.checked || false,
            downloadAllowed: document.getElementById('download-check')?.checked || false
          };
          if (selectedFile) {
            const dataBase64 = await readFileBase64(selectedFile);
            const uploaded = await SN.api.post('/api/files', { name: selectedFile.name, mime: selectedFile.type || 'application/octet-stream', dataBase64 });
            payload.fileId = uploaded.file.id;
          }
          const res = editing
            ? await SN.api.patch('/api/articles/' + encodeURIComponent(editing), payload)
            : await SN.api.post('/api/articles', payload);
          const targetId = (res.article && res.article.id) || editing;
          const jointFailures = [];
          for (const selection of jointSelections) {
            try {
              await SN.api.post('/api/articles/' + encodeURIComponent(targetId) + '/coauthors', {
                identityId: selection.identityId, contribution: selection.contribution || ''
              });
            } catch (error) {
              jointFailures.push(`${selection.name}：${error.message || '邀请发送失败'}`);
            }
          }
          SN.closeModal();
          if (jointFailures.length) {
            SN.openModal(`<p class="eyebrow">JOINT SUBMISSION</p><h2>文章已提交，部分邀请未发送</h2><p class="m-sub">你可以在稍后的修改页面重新添加这些身份。</p><div class="notice" style="line-height:1.8">${jointFailures.map((x) => SN.esc(x)).join('<br>')}</div><div class="row" style="justify-content:flex-end;margin-top:18px"><a class="btn btn--accent" href="article.html?id=${encodeURIComponent(targetId)}">查看文章</a></div>`);
            return;
          }
          SN.toast(jointSelections.length ? '文章已提交，联合投稿身份已处理' : (editing ? '修改稿已重新提交审核' : '已提交审核'));
          setTimeout(() => { location.href = 'article.html?id=' + encodeURIComponent(targetId); }, 500);
        } catch (error) {
          confirm.disabled = false;
          confirm.textContent = '确认发布';
          SN.toast(error.message || '发布失败，请稍后重试');
        }
      });
    });
    document.addEventListener('click', (e) => {
      const citeBtn = e.target.closest('[data-cite] button');
      if (citeBtn) citeBtn.closest('[data-cite]').remove();
    });
  }
})();
