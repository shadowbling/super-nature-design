(function () {
  const SN = window.SN;
  const d = SN.data;
  const params = new URLSearchParams(location.search);
  const target = params.get('target') || '';
  const editing = params.get('edit') || '';
  const isDebate = params.get('mode') === 'debate' || !!target;
  const editArticle = editing ? SN.article(editing) : null;
  const editZone = editArticle ? editArticle.zone : 'C';
  const editAuthorIdentityId = editArticle ? (editArticle.authorIdentityId || (editArticle.author && editArticle.author.identityId) || '') : '';
  const editOriginal = editArticle ? editArticle.original !== false : true;
  const editSourceUrl = editArticle ? (editArticle.sourceUrl || '') : '';
  const editDownload = !!(editArticle && editArticle.download);
  const editDebate = !!(editArticle && (editArticle.debateTarget || editArticle.zone === 'D'));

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
            <div><p class="eyebrow">SUBMISSION / ${isDebate ? 'DEBATE' : 'ARTICLE'}</p><h1 class="page-title">${editing ? '修改文章，重新送审。' : isDebate ? '写一篇 @ 某篇文章的论战。' : '把你的设定，写成一份可被引用的文献。'}</h1><p class="lead" style="margin-top:12px">${isDebate ? '论战只允许输入目标文章编号；所用身份类别必须与目标文章作者一致。' : '投稿会先经过编辑审核；通过后才会显示在文献库。'}</p></div>
            <div class="head-side"><span class="status">提交后进入审核</span></div>
          </div>
        </div>
      </section>

      <div class="container publish-layout">
        <form id="publish-form" novalidate>
          <div class="notice" id="draft-restore-notice" hidden style="margin-bottom:14px;line-height:1.7"></div>
          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">01</span><div><h2>标题与摘要</h2><p>标题会显示在检索结果与季刊目录中；摘要至少 8 个字。</p></div></div>
            <div class="field" style="margin-bottom:18px"><label>文章标题 <span class="req">*</span></label><input class="input" name="title" placeholder="例如：玄幻灵力与西幻魔力概念的起源发展以及在叙事学上的应用异同" value="${editArticle ? SN.esc(editArticle.title) : ''}"><span class="hint">建议 10–40 字，避免使用“浅谈”“略论”等空泛前缀。</span></div>
            <div class="field" style="margin-bottom:18px"><label>副标题（可选）</label><input class="input" name="subtitle" placeholder="一句话补充文章的问题意识" value="${editArticle ? SN.esc(editArticle.subtitle || '') : ''}"></div>
            <div class="field"><label>摘要 / 简介 <span class="req">*</span></label><textarea class="textarea" name="abstract" maxlength="300" placeholder="用 2–3 句话说明：你讨论什么、用什么材料、得出什么判断。">${editArticle ? SN.esc(editArticle.abstract) : ''}</textarea><div class="row-between"><span class="hint">至少 8 个字，最多 300 字。</span><span class="hint"><span id="abs-count">0</span> / 300</span></div></div>
          </div>

          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">02</span><div><h2>关键词与正文</h2><p>关键词用于检索；正文请上传你自行排版的 PDF / Word / JPG / PNG / TXT / MD。</p></div></div>
            <div class="field" style="margin-bottom:18px"><label>关键词 / Tag <span class="req">*</span></label><div class="row" id="tag-row" style="gap:6px;margin-bottom:6px">${(editArticle ? editArticle.tags : []).map((t) => `<span class="chip is-active" data-tag>${SN.esc(t)} <button type="button" style="border:0;background:none;color:inherit;padding:0;font-size:12px">×</button></span>`).join('')}</div><input class="input" id="tag-input" placeholder="输入后按回车添加，例如：叙事学"><span class="hint">最多 6 个；建议 2–4 个。</span></div>
            <div class="field"><label>正文文件 <span class="req">*</span></label><label class="upload-box" id="upload-box" for="file-input"><span class="ico">↥</span><strong>点击上传，或把文件拖到这里</strong><span>支持 PDF、DOCX、JPG、PNG、TXT、MD；单文件不超过 25MB。<br>上传后会先解析并显示正文预览，确认后再提交审核。</span><input id="file-input" type="file" accept=".pdf,.docx,.jpg,.jpeg,.png,.txt,.md" hidden></label><div class="row small muted" id="file-note" style="margin-top:8px"><span>${editArticle ? (editArticle.sourceFileId ? '当前已有正文文件；重新选择可替换' : (editArticle.body && editArticle.body.length ? '当前已有正文内容；如需替换可重新上传' : '当前稿件既没有正文文件也没有正文内容，请上传文件后重新送审')) : '尚未选择文件'}</span><span>·</span><span>默认不允许下载源文件，可在发布设置中开启</span></div><div class="upload-progress" id="upload-progress" hidden><div class="progress"><span id="upload-bar" style="width:0%"></span></div><div class="row-between" style="margin-top:6px"><span class="hint" id="upload-status">准备上传…</span><button class="text-link" type="button" id="upload-retry" hidden>重新上传</button></div></div><div class="upload-preview" id="upload-preview" hidden></div></div>
          </div>

          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">03</span><div><h2>原创与引用</h2><p>转载必须填写原文链接；引用站内文章必须填写准确编号。</p></div></div>
            <div class="field" style="margin-bottom:18px"><label>原创声明 <span class="req">*</span></label><div class="radio-row"><label class="radio-pill"><input type="radio" name="original" value="1"${editOriginal ? ' checked' : ''}>原创</label><label class="radio-pill"><input type="radio" name="original" value="0"${editOriginal ? '' : ' checked'}>转载 / 翻译</label></div><div class="field" id="source-field"${editOriginal ? ' hidden' : ''} style="margin-top:12px"><label>原文链接 <span class="req">*</span></label><input class="input" id="source-url" placeholder="https://…" value="${SN.esc(editSourceUrl)}"></div></div>
            <div class="field"><label class="check"><input type="checkbox" id="cite-check">本文引用了站内文章</label><div id="cite-fields" hidden style="margin-top:10px"><div class="row" style="gap:8px"><input class="input" style="max-width:280px" placeholder="输入文章编号，如 SN-A-20261212-8F3K"><button class="btn btn--ghost btn--sm" type="button" data-add-cite>添加引用</button></div><div class="row" id="cite-list" style="margin-top:8px"></div><span class="hint">可添加多篇；编号必须完整，否则阅读页的 @ 关系会断开。</span></div></div>
          </div>

          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">04</span><div><h2>身份与分区</h2><p>不同分区对身份类型有不同限制；支持多个身份联合投稿。</p></div></div>
            <div class="form-grid">
              <div class="field"><label>投稿身份 <span class="req">*</span></label><select class="select" id="identity-select">${identities.map((i) => `<option value="${i.id}" data-kind="${i.kind}"${editAuthorIdentityId === i.id ? ' selected' : ''}>${SN.esc(i.name)} · ${i.kind === 'self' ? '本尊' : '虚拟身份'}</option>`).join('')}</select><span class="hint" id="identity-hint">A 区仅允许本尊身份；D 区须与目标文章作者身份类别一致。</span></div>
              <div class="field"><label>联合投稿（可选）</label><button class="btn btn--ghost" type="button" data-joint>${SN.icon('users')}添加联合投稿身份</button><div id="joint-list" class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"></div>${editArticle && (editArticle.coauthors || []).length ? `<div class="tiny muted" style="margin-top:6px">当前联合作者：${editArticle.coauthors.map((c) => SN.esc(c.name)).join('、')}</div>` : ''}<span class="hint">对方接受邀请后才会出现在作者栏；自己的其他身份会自动接受；每篇文章最多 8 位联合作者。</span></div>
              <div class="field full"><label>投稿分区 <span class="req">*</span></label><div class="radio-row" id="zone-options">${d.zones.map((z) => `<label class="radio-pill"><input type="radio" name="zone" value="${z.key}"${z.key === editZone ? ' checked' : ''}>${z.key} · ${z.name}</label>`).join('')}</div><span class="hint" id="zone-hint">C 区允许本尊或虚拟身份，支持设定集与假文献格式。</span></div>
            </div>
          </div>

          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">05</span><div><h2>论战与季刊</h2><p>论战与季刊应征都是可选项，不影响文章本身发布。</p></div></div>
            <div class="field" style="margin-bottom:18px"><label class="check"><input type="checkbox" id="debate-check"${isDebate || editDebate ? ' checked' : ''}>本文是 @ 某篇文章的论战</label><div id="debate-field" ${isDebate || editDebate ? '' : 'hidden'} style="margin-top:10px"><input class="input" id="debate-target" placeholder="输入目标文章编号，如 SN-B-20261210-4T8R" value="${SN.esc(editArticle ? (editArticle.debateTarget || '') : target)}"><span class="hint">只允许输入文章编号；被 @ 的文章已删除或隐藏时，发布页会提醒你。</span></div></div>
            <div class="field"><label class="check"><input type="checkbox" id="journal-check"${call ? '' : ' disabled'}>${call ? `应征本期季刊「${SN.esc(call.theme)}」` : '当前没有征稿中的季刊'}</label><span class="hint">季刊收录与常规审核相互独立；文章通过常规审核后，才会进入季刊评审。</span></div>
          </div>

          <div class="form-section">
            <div class="form-section__head"><span class="form-section__no">06</span><div><h2>发布设置</h2><p>默认不允许下载源文件；作者可自行调整。</p></div></div>
            <div class="form-grid">
              <div class="field"><label class="check"><input type="checkbox" id="download-check"${editDownload ? ' checked' : ''}>允许下载源文件</label><span class="hint">开启后，读者可在阅读页下载你上传的原稿。</span></div>
            </div>
          </div>

          <div class="row-between" style="padding-top:22px;border-top:1px solid var(--rule);gap:18px;align-items:flex-start;flex-wrap:wrap">
            <div><span class="small muted">提交即表示你确认拥有该内容的发布权，并同意编辑按分区规则审核。</span><div class="row" style="gap:10px;margin-top:8px;flex-wrap:wrap"><span class="tiny muted" id="draft-status">${editing ? '修改稿草稿会自动保存在当前浏览器' : '未提交内容会自动保存在当前浏览器'}</span><button class="text-link" type="button" data-clear-draft style="font-size:11px">清除草稿</button></div></div>
            <div class="row"><button class="btn btn--accent" type="submit">${editing ? '重新发布并送审' : isDebate ? '发布论战' : '发布文章'}</button></div>
          </div>
        </form>

        <aside class="publish-side">
          <div class="panel">
            <div class="side-title"><h3>投稿检查清单</h3><span>CHECKLIST</span></div>
            ${[
              ['标题与摘要', '摘要至少 8 个字'],
              ['关键词', '2–4 个，便于检索'],
              ['正文文件', 'PDF / DOCX / JPG / PNG / TXT / MD'],
              ['原创与引用', '转载须附原文链接'],
              ['身份与分区', 'A 区仅限本尊'],
              ['论战 / 季刊', '可选，独立审核']
            ].map((it, i) => `<div class="pub-check"><span class="n">${String(i + 1).padStart(2, '0')}</span><div class="t"><b>${it[0]}</b>${it[1]}</div></div>`).join('')}
          </div>
          <div class="panel" style="margin-top:14px">
            <p class="eyebrow">CURRENT CALL</p>
            ${call ? `<h3 style="font-size:20px;margin-bottom:6px">${SN.esc(call.season)}<br>「${SN.esc(call.theme)}」</h3><p class="small muted" style="line-height:1.75;margin-bottom:12px">${call.deadline ? '截止 ' + SN.esc(call.deadline.replace(/-/g, '.')) : '截止日期待定'} · 已收到 ${call.submitted} 篇应征</p><a class="text-link" href="journals.html">查看征稿要求 ${SN.icon('arrow')}</a>` : `<h3 style="font-size:20px;margin-bottom:6px">本期征稿暂未开启</h3><p class="small muted" style="line-height:1.75;margin-bottom:12px">编辑部正在准备下一期内容。</p><a class="text-link" href="journals.html">查看往期季刊 ${SN.icon('arrow')}</a>`}
          </div>
          <div class="notice" style="margin-top:14px">投稿会进入编辑审核队列；处理结果会通过站内通知与已验证邮箱发送。未通过时可按审核意见修改后重新投稿，分区调整以编辑说明为准。</div>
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
          if (tagRow.querySelectorAll('[data-tag]').length >= 6) { fieldError(tagInput, '最多填写 6 个关键词'); return; }
          tagRow.insertAdjacentHTML('beforeend', `<span class="chip is-active" data-tag>${SN.esc(v)} <button type="button" style="border:0;background:none;color:inherit;padding:0;font-size:12px">×</button></span>`);
          tagInput.value = '';
          clearFieldFor(tagInput);
          scheduleSave();
        }
      });
    }
    document.addEventListener('click', (e) => {
      const x = e.target.closest('[data-tag] button');
      if (x) { x.closest('[data-tag]').remove(); scheduleSave(); }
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
      if (!/^SN-[A-E]-\d{8}-[A-Z0-9]{4}$/.test(v)) { fieldError(input, '文章编号格式不正确'); return; }
      if (!SN.article(v)) { fieldError(input, '没有找到这篇文章'); return; }
      citeList.insertAdjacentHTML('beforeend', `<span class="chip is-active" data-cite>${v} <button type="button" style="border:0;background:none;color:inherit;padding:0">×</button></span>`);
      input.value = '';
      clearFieldFor(input);
      scheduleSave();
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
      else if (z === 'B') identityHint.textContent = 'B 区允许本尊或虚拟身份；A 区未通过的文章可改投至此。';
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
      if (v && !SN.article(v)) fieldError(debateTarget, '目标文章已删除或隐藏，请确认编号');
      else clearFieldFor(debateTarget);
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

    const fileInput = document.getElementById('file-input');
    const uploadBox = document.getElementById('upload-box');
    const fileNote = document.getElementById('file-note');
    const uploadProgress = document.getElementById('upload-progress');
    const uploadBar = document.getElementById('upload-bar');
    const uploadStatus = document.getElementById('upload-status');
    const uploadRetry = document.getElementById('upload-retry');
    const uploadPreview = document.getElementById('upload-preview');
    const draftStatus = document.getElementById('draft-status');
    const draftRestoreNotice = document.getElementById('draft-restore-notice');
    const FILE_MAX = 25 * 1024 * 1024;
    const ALLOWED_EXTS = ['.pdf', '.docx', '.jpg', '.jpeg', '.png', '.txt', '.md'];
    const draftKey = 'sn_publish_draft_' + (SN.auth.currentUserId() || 'guest') + '_' + (editing ? 'edit:' + editing : target ? 'debate:' + target : 'new');
    let uploadedFile = null;
    let uploadState = editArticle && editArticle.sourceFileId ? 'existing' : 'idle';
    let selectedFile = null;
    let uploadSeq = 0;
    let activeUploadXhr = null;
    let draftTimer = null;
    let draftDisabled = false;

    function fieldError(el, message) {
      if (!el) return;
      const field = el.closest && el.closest('.field');
      if (!field) return;
      field.classList.add('has-error');
      let note = field.querySelector('.field-error');
      if (!note) {
        note = document.createElement('span');
        note.className = 'field-error';
        field.appendChild(note);
      }
      note.textContent = message;
    }

    function clearFieldFor(el) {
      if (!el) return;
      const field = el.closest && el.closest('.field');
      if (!field) return;
      field.classList.remove('has-error');
      const note = field.querySelector('.field-error');
      if (note) note.remove();
    }

    function clearValidation() {
      if (!form) return;
      form.querySelectorAll('.field.has-error').forEach((field) => field.classList.remove('has-error'));
      form.querySelectorAll('.field-error').forEach((note) => note.remove());
    }

    function focusInvalid(el) {
      if (!el) return;
      const field = el.closest && el.closest('.field');
      const area = field || el;
      if (area && area.scrollIntoView) area.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const focusable = el.matches && el.matches('input,textarea,select,button') && !el.hidden
        ? el
        : (field && field.querySelector('input:not([hidden]),textarea,select,button'));
      if (focusable) setTimeout(() => { try { focusable.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 80);
    }

    function fileExtension(name) {
      const match = String(name || '').toLowerCase().match(/\.[a-z0-9]+$/);
      return match ? match[0] : '';
    }

    function formatSize(bytes) {
      const n = Number(bytes) || 0;
      return n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
    }

    function renderUploadPreview() {
      if (!uploadPreview) return;
      if (!uploadedFile || uploadState !== 'done') {
        uploadPreview.hidden = true;
        uploadPreview.innerHTML = '';
        return;
      }
      const file = uploadedFile;
      const ext = fileExtension(file.name);
      const text = String(file.text || '').trim();
      const words = text.replace(/\s/g, '').length;
      let content = '';
      if (['.jpg', '.jpeg', '.png'].includes(ext)) {
        content += `<img src="/api/files/${encodeURIComponent(file.id)}/raw" alt="${SN.esc(file.name || '上传图片')}" style="display:block;max-width:100%;max-height:220px;margin:10px 0;border:1px solid var(--rule)">`;
      } else if (ext === '.pdf') {
        content += `<p class="small" style="margin:10px 0"><a class="text-link" href="/api/files/${encodeURIComponent(file.id)}/raw" target="_blank" rel="noopener">在新标签页预览 PDF 原稿 ${SN.icon('arrow')}</a></p>`;
      }
      if (text) {
        content += `<pre class="upload-preview__text">${SN.esc(text.slice(0, 900))}${text.length > 900 ? '\n…' : ''}</pre>`;
      } else if (!content) {
        content += '<div class="notice" style="margin-top:10px">未抽取到可显示的文本。发布后系统会以内嵌文件或占位说明展示。</div>';
      }
      uploadPreview.hidden = false;
      uploadPreview.innerHTML = `<div class="row-between" style="gap:10px;flex-wrap:wrap"><strong>${SN.esc(file.name || '正文文件')}</strong><span class="status status--ok">已上传 · 解析完成</span></div><p class="tiny muted" style="margin:6px 0">${formatSize(file.size)}${words ? ' · ' + words + ' 字' : ''}${ext === '.pdf' ? ' · PDF' : ''}</p>${content}`;
    }

    function xhrUpload(payload, onProgress) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        activeUploadXhr = xhr;
        xhr.open('POST', (SN.apiRoot || '/api') + '/files');
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.setRequestHeader('X-Requested-With', 'SuperNature');
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && typeof onProgress === 'function') onProgress(event.loaded / event.total);
        };
        xhr.onload = () => {
          if (activeUploadXhr === xhr) activeUploadXhr = null;
          let payloadBody = null;
          try { payloadBody = JSON.parse(xhr.responseText || '{}'); } catch (e) { payloadBody = null; }
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(payloadBody || {});
            return;
          }
          const err = new Error((payloadBody && payloadBody.error && payloadBody.error.message) || ('文件上传失败（' + xhr.status + '）'));
          err.code = payloadBody && payloadBody.error && payloadBody.error.code;
          reject(err);
        };
        xhr.onerror = () => {
          if (activeUploadXhr === xhr) activeUploadXhr = null;
          reject(new Error('文件上传失败，请检查网络后重试'));
        };
        xhr.onabort = () => {
          if (activeUploadXhr === xhr) activeUploadXhr = null;
          const err = new Error('上传已取消'); err.code = 'aborted'; reject(err);
        };
        xhr.send(JSON.stringify(payload));
      });
    }

    async function startFileUpload(fileObj) {
      if (!fileObj) return;
      const seq = ++uploadSeq;
      if (activeUploadXhr) { try { activeUploadXhr.abort(); } catch (e) { /* ignore */ } }
      activeUploadXhr = null;
      selectedFile = fileObj;
      uploadedFile = null;
      uploadState = 'uploading';
      clearFieldFor(uploadBox);
      const ext = fileExtension(fileObj.name);
      if (!ALLOWED_EXTS.includes(ext)) {
        uploadState = 'error';
        uploadProgress && (uploadProgress.hidden = true);
        if (fileNote) fileNote.innerHTML = `<span>文件类型不受支持：${SN.esc(fileObj.name)}</span><span>·</span><span>请更换文件</span>`;
        fieldError(uploadBox, '仅支持 PDF、DOCX、JPG、PNG、TXT、MD 文件');
        return;
      }
      if (fileObj.size > FILE_MAX) {
        uploadState = 'error';
        uploadProgress && (uploadProgress.hidden = true);
        if (fileNote) fileNote.innerHTML = `<span>文件过大：${SN.esc(fileObj.name)}</span><span>·</span><span>单文件不能超过 25MB</span>`;
        fieldError(uploadBox, '单个文件不能超过 25MB');
        return;
      }
      if (uploadPreview) { uploadPreview.hidden = true; uploadPreview.innerHTML = ''; }
      if (uploadProgress) uploadProgress.hidden = false;
      if (uploadBar) uploadBar.style.width = '0%';
      if (uploadStatus) uploadStatus.textContent = '正在读取文件…';
      if (uploadRetry) uploadRetry.hidden = true;
      if (fileNote) fileNote.innerHTML = `<span>已选择：${SN.esc(fileObj.name)} · ${formatSize(fileObj.size)}</span><span>·</span><span>正在处理…</span>`;
      if (!SN.apiMode) {
        uploadState = 'selected';
        if (uploadProgress) uploadProgress.hidden = true;
        if (uploadStatus) uploadStatus.textContent = '原型环境不执行真实上传';
        scheduleSave();
        return;
      }
      try {
        const dataBase64 = await readFileBase64(fileObj);
        if (seq !== uploadSeq) return;
        if (uploadStatus) uploadStatus.textContent = '正在上传并解析正文…';
        const res = await xhrUpload({ name: fileObj.name, mime: fileObj.type || 'application/octet-stream', dataBase64 }, (ratio) => {
          if (seq !== uploadSeq) return;
          if (uploadBar) uploadBar.style.width = Math.max(4, Math.round(ratio * 100)) + '%';
          if (uploadStatus) uploadStatus.textContent = ratio >= 1 ? '上传完成，正在解析正文…' : '正在上传 ' + Math.round(ratio * 100) + '%';
        });
        if (seq !== uploadSeq) return;
        if (!res || !res.file) throw new Error('上传返回数据异常');
        uploadedFile = res.file;
        uploadState = 'done';
        if (uploadBar) uploadBar.style.width = '100%';
        if (uploadProgress) uploadProgress.hidden = true;
        if (uploadRetry) uploadRetry.hidden = true;
        if (uploadStatus) uploadStatus.textContent = '已上传并完成正文解析';
        if (fileNote) fileNote.innerHTML = `<span>已上传：${SN.esc(res.file.name || fileObj.name)} · ${formatSize(res.file.size || fileObj.size)}</span><span>·</span><span>已解析正文，可检查预览</span>`;
        renderUploadPreview();
        clearFieldFor(uploadBox);
        scheduleSave();
      } catch (error) {
        if (seq !== uploadSeq || error.code === 'aborted') return;
        uploadState = 'error';
        if (uploadProgress) uploadProgress.hidden = false;
        if (uploadStatus) uploadStatus.textContent = error.message || '文件上传失败';
        if (uploadRetry) uploadRetry.hidden = false;
        if (uploadPreview) { uploadPreview.hidden = true; uploadPreview.innerHTML = ''; }
        if (fileNote) fileNote.innerHTML = `<span>上传失败：${SN.esc(fileObj.name)}</span><span>·</span><span>可重试或更换文件</span>`;
        fieldError(uploadBox, error.message || '文件上传失败，请重试');
      }
    }

    function draftPayload() {
      return {
        version: 1,
        savedAt: new Date().toISOString(),
        title: form.querySelector('[name="title"]')?.value || '',
        subtitle: form.querySelector('[name="subtitle"]')?.value || '',
        abstract: form.querySelector('[name="abstract"]')?.value || '',
        tags: collectTags(),
        citations: collectCitations(),
        citeChecked: !!(citeCheck && citeCheck.checked),
        identityId: identity ? identity.value : '',
        zone: (document.querySelector('[name="zone"]:checked') || {}).value || '',
        original: (document.querySelector('[name="original"]:checked') || {}).value !== '0',
        sourceUrl: (document.getElementById('source-url')?.value || ''),
        debateChecked: !!(debateCheck && debateCheck.checked),
        debateTarget: (debateTarget?.value || ''),
        journal: !!(document.getElementById('journal-check') && document.getElementById('journal-check').checked),
        download: !!(document.getElementById('download-check') && document.getElementById('download-check').checked),
        joints: jointSelections.map((joint) => ({ identityId: joint.identityId, name: joint.name, kind: joint.kind, owner: joint.owner, contribution: joint.contribution || '' })),
        file: uploadedFile ? {
          id: uploadedFile.id, name: uploadedFile.name || '', size: uploadedFile.size || 0,
          mime: uploadedFile.mime || '', text: String(uploadedFile.text || '').slice(0, 4000)
        } : null
      };
    }

    function saveDraftNow() {
      if (draftDisabled) return;
      try {
        localStorage.setItem(draftKey, JSON.stringify(draftPayload()));
        if (draftStatus) draftStatus.textContent = '草稿已自动保存在当前浏览器 · ' + new Date().toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' });
      } catch (e) {
        if (draftStatus) draftStatus.textContent = '草稿保存失败：浏览器存储不可用';
      }
    }

    function scheduleSave() {
      if (draftDisabled) return;
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraftNow, 250);
    }

    function clearDraftStorage() {
      try { localStorage.removeItem(draftKey); } catch (e) { /* ignore */ }
    }

    function tagChipHtml(name) {
      return `<span class="chip is-active" data-tag>${SN.esc(name)} <button type="button" style="border:0;background:none;color:inherit;padding:0;font-size:12px">×</button></span>`;
    }

    function citationChipHtml(name) {
      return `<span class="chip is-active" data-cite>${SN.esc(name)} <button type="button" style="border:0;background:none;color:inherit;padding:0">×</button></span>`;
    }

    function restoreDraft() {
      let draft = null;
      try { draft = JSON.parse(localStorage.getItem(draftKey) || 'null'); } catch (e) { draft = null; }
      if (!draft || typeof draft !== 'object') return;
      const setValue = (selector, value) => {
        const el = form.querySelector(selector);
        if (el && value != null) el.value = value;
      };
      setValue('[name="title"]', draft.title);
      setValue('[name="subtitle"]', draft.subtitle);
      setValue('[name="abstract"]', draft.abstract);
      if (tagRow && Array.isArray(draft.tags)) tagRow.innerHTML = draft.tags.map(tagChipHtml).join('');
      if (citeList && Array.isArray(draft.citations)) citeList.innerHTML = draft.citations.map(citationChipHtml).join('');
      if (citeCheck) {
        citeCheck.checked = !!draft.citeChecked || (Array.isArray(draft.citations) && draft.citations.length > 0);
        if (citeFields) citeFields.hidden = !citeCheck.checked;
      }
      if (identity && draft.identityId && Array.from(identity.options).some((opt) => opt.value === draft.identityId)) identity.value = draft.identityId;
      const zoneRadio = Array.from(zoneOpts).find((radio) => radio.value === draft.zone);
      if (zoneRadio) zoneRadio.checked = true;
      const originalRadio = document.querySelector('[name="original"][value="' + (draft.original === false ? '0' : '1') + '"]');
      if (originalRadio) originalRadio.checked = true;
      const sourceField = document.getElementById('source-field');
      if (sourceField) sourceField.hidden = draft.original !== false;
      setValue('#source-url', draft.sourceUrl);
      if (debateCheck) {
        debateCheck.checked = !!draft.debateChecked;
        if (debateField) debateField.hidden = !debateCheck.checked;
      }
      setValue('#debate-target', draft.debateTarget);
      const journalCheck = document.getElementById('journal-check');
      if (journalCheck && !journalCheck.disabled) journalCheck.checked = !!draft.journal;
      const downloadCheck = document.getElementById('download-check');
      if (downloadCheck) downloadCheck.checked = !!draft.download;
      if (Array.isArray(draft.joints) && draft.joints.length) {
        jointSelections.splice(0, jointSelections.length, ...draft.joints.filter((joint) => joint && joint.identityId));
        renderJointSelections();
      }
      if (draft.file && draft.file.id) {
        uploadedFile = draft.file;
        uploadState = 'done';
        if (uploadProgress) uploadProgress.hidden = true;
        if (fileNote) fileNote.innerHTML = `<span>已恢复草稿文件：${SN.esc(draft.file.name || '正文文件')} · ${formatSize(draft.file.size)}</span><span>·</span><span>该文件仍保存在当前账号</span>`;
        renderUploadPreview();
      }
      if (typeof syncAbs === 'function') syncAbs();
      if (typeof syncZone === 'function') syncZone();
      if (draftStatus) draftStatus.textContent = '已恢复上次未提交的草稿';
      if (draftRestoreNotice) {
        const time = draft.savedAt ? new Date(draft.savedAt).toLocaleString('zh-CN', { hour12: false }) : '未知时间';
        draftRestoreNotice.hidden = false;
        draftRestoreNotice.innerHTML = `已恢复当前浏览器中保存的草稿（${SN.esc(time)}）。<button class="text-link" type="button" data-clear-draft style="font-size:11px;margin-left:6px">丢弃草稿</button>`;
      }
    }

    if (fileInput) fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) startFileUpload(fileInput.files[0]);
    });
    if (uploadRetry) uploadRetry.addEventListener('click', () => {
      if (selectedFile) startFileUpload(selectedFile);
    });
    if (uploadBox) {
      ['dragenter', 'dragover'].forEach((eventName) => uploadBox.addEventListener(eventName, (event) => {
        event.preventDefault();
        uploadBox.classList.add('is-dragover');
      }));
      ['dragleave', 'drop'].forEach((eventName) => uploadBox.addEventListener(eventName, (event) => {
        event.preventDefault();
        uploadBox.classList.remove('is-dragover');
      }));
      uploadBox.addEventListener('drop', (event) => {
        const dropped = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
        if (dropped) startFileUpload(dropped);
      });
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
      scheduleSave();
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
        scheduleSave();
        SN.closeModal();
      });
    }
    document.querySelectorAll('[data-joint]').forEach((b) => b.addEventListener('click', openJointModal));
    if (identity) identity.addEventListener('change', () => {
      const before = jointSelections.length;
      for (let i = jointSelections.length - 1; i >= 0; i--) if (jointSelections[i].identityId === identity.value) jointSelections.splice(i, 1);
      if (jointSelections.length !== before) { renderJointSelections(); scheduleSave(); }
    });
    if (form) form.addEventListener('submit', (e) => {
      e.preventDefault();
      clearValidation();
      let firstInvalid = null;
      const mark = (el, message) => { fieldError(el, message); if (!firstInvalid) firstInvalid = el; };
      const titleEl = form.querySelector('[name="title"]');
      const abstractEl = form.querySelector('[name="abstract"]');
      const title = titleEl.value.trim();
      const abstract = abstractEl.value.trim();
      if (title.length < 4) mark(titleEl, '标题至少需要 4 个字');
      if (title.length > 120) mark(titleEl, '标题不能超过 120 个字');
      if (abstract.length < 8) mark(abstractEl, '摘要至少需要 8 个字');
      if (abstract.length > 600) mark(abstractEl, '摘要不能超过 600 个字');
      if (!identity || !identity.value) mark(identity, '请先创建并选择投稿身份');
      const zoneEl = document.querySelector('[name="zone"]:checked');
      const zone = zoneEl ? zoneEl.value : 'C';
      const identityName = identity && identity.selectedIndex >= 0 ? identity.options[identity.selectedIndex].text : '';
      const tags = collectTags();
      if (!tags.length) mark(tagInput, '请至少添加 1 个关键词');
      const original = (document.querySelector('[name="original"]:checked') || {}).value !== '0';
      const sourceUrlEl = document.getElementById('source-url');
      const sourceUrl = (sourceUrlEl?.value || '').trim();
      if (!original && !sourceUrl) mark(sourceUrlEl, '转载 / 翻译文章必须填写原文链接');
      if (!original && sourceUrl) {
        try {
          const parsed = new URL(sourceUrl);
          if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('bad protocol');
        } catch (e) {
          mark(sourceUrlEl, '原文链接必须是 http(s) 地址');
        }
      }
      const editHasBody = editArticle && Array.isArray(editArticle.body) && editArticle.body.length > 0;
      const editHasFile = editArticle && editArticle.sourceFileId;
      const needsNewFile = !editing || (!editHasBody && !editHasFile);
      const usesPrototypeFile = !SN.apiMode && !!selectedFile;
      if (uploadState === 'uploading') mark(uploadBox, '正文文件仍在上传，请稍候');
      else if (uploadState === 'error') mark(uploadBox, '正文文件上传失败，请更换文件或重试');
      else if (needsNewFile && !(uploadedFile && uploadedFile.id) && !usesPrototypeFile) mark(uploadBox, '请先上传正文文件（PDF / DOCX / JPG / PNG / TXT / MD）');
      const isDebateNow = !!(debateCheck && debateCheck.checked);
      if (isDebateNow && zone !== 'D') mark(document.querySelector('[name="zone"][value="D"]'), '论战文章请选择 D 区');
      if (zone === 'D' && !isDebateNow) mark(debateCheck, 'D 区需要勾选“本文是论战文章”并填写目标文章编号');
      const debateTargetValue = (debateTarget?.value || '').trim().toUpperCase();
      if (isDebateNow) {
        if (!debateTargetValue) mark(debateTarget, '论战目标文章编号不能为空');
        else if (!/^SN-[A-E]-\d{8}-[A-Z0-9]{4}$/.test(debateTargetValue)) mark(debateTarget, '论战目标文章编号格式不正确');
        else if (!SN.article(debateTargetValue)) mark(debateTarget, '目标文章已删除或隐藏，请确认编号');
      }
      if (firstInvalid) {
        focusInvalid(firstInvalid);
        return;
      }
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
            debateTarget: isDebateNow ? debateTargetValue : '',
            submitJournal: document.getElementById('journal-check')?.checked || false,
            downloadAllowed: document.getElementById('download-check')?.checked || false
          };
          if (uploadedFile && uploadedFile.id) payload.fileId = uploadedFile.id;
          const res = editing
            ? await SN.api.patch('/api/articles/' + encodeURIComponent(editing), payload)
            : await SN.api.post('/api/articles', payload);
          const targetId = (res.article && res.article.id) || editing;
          clearDraftStorage();
          draftDisabled = true;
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
            SN.openModal(`<p class="eyebrow">JOINT SUBMISSION</p><h2>文章已提交，部分邀请未发送</h2><p class="m-sub">你可以在“我的稿件”查看状态，并在稍后的修改页面重新添加这些身份。</p><div class="notice" style="line-height:1.8">${jointFailures.map((x) => SN.esc(x)).join('<br>')}</div><div class="row" style="justify-content:flex-end;margin-top:18px"><a class="btn btn--ghost" href="article.html?id=${encodeURIComponent(targetId)}">查看文章</a><a class="btn btn--accent" href="manuscripts.html?id=${encodeURIComponent(targetId)}">我的稿件</a></div>`);
            return;
          }
          SN.toast(jointSelections.length ? '文章已提交，联合投稿身份已处理，可在「我的稿件」查看进度' : (editing ? '修改稿已重新提交审核，可在「我的稿件」查看' : '已提交审核，可在「我的稿件」追踪进度'));
          setTimeout(() => { location.href = 'manuscripts.html?id=' + encodeURIComponent(targetId); }, 500);
        } catch (error) {
          confirm.disabled = false;
          confirm.textContent = '确认发布';
          SN.toast(error.message || '发布失败，请稍后重试');
        }
      });
    });
    if (form) {
      form.addEventListener('input', (e) => {
        clearFieldFor(e.target);
        scheduleSave();
      });
      form.addEventListener('change', (e) => {
        clearFieldFor(e.target);
        scheduleSave();
      });
    }
    document.addEventListener('click', (e) => {
      const citeBtn = e.target.closest('[data-cite] button');
      if (citeBtn) {
        citeBtn.closest('[data-cite]').remove();
        scheduleSave();
      }
      const clearDraft = e.target.closest('[data-clear-draft]');
      if (clearDraft) {
        if (!window.confirm('清除当前浏览器中的草稿并重置表单？')) return;
        clearDraftStorage();
        draftDisabled = true;
        location.reload();
      }
    });
    window.addEventListener('pagehide', saveDraftNow);
    restoreDraft();
  }
})();
