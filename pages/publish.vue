<script setup lang="ts">
import { ZONES, ZONE_MAP } from '~/shared/site'

definePageMeta({ middleware: 'auth' })
const route = useRoute()
const router = useRouter()
const auth = useAuth()
const { toast } = useToast()
if (!auth.loaded.value) await auth.refresh()
const editing = computed(() => !!route.query.id)
const editId = computed(() => String(route.query.id || ''))
const requestFetch = useRequestFetch()
const { data: base, error: loadError } = await useAsyncData(
  () => 'publish-load-' + editId.value + '-' + String(route.query.target || '') + '-' + String(route.query.journal || ''),
  async () => {
    const ids = await requestFetch<any>('/api/identities')
    const journals = await requestFetch<any>('/api/journals')
    let article: any = null
    if (editId.value) article = (await requestFetch<any>(`/api/articles/${encodeURIComponent(editId.value)}`)).article
    return { identities: ids.items || [], journals: journals.items || [], cfp: (journals.items || []).find((j: any) => j.status === 'cfp') || null, article }
  },
  { watch: [editId] }
)
if (loadError.value) toast(errorMessage(loadError.value), 'error')
const identities = computed<any[]>(() => base.value?.identities || [])
const cfp = computed<any>(() => base.value?.cfp || null)
const article = computed<any>(() => base.value?.article || null)
const zones = ZONES
const form = reactive({
  title: '', subtitle: '', abstract: '', zone: 'C', identityId: '', tags: '',
  original: true, sourceUrl: '', downloadAllowed: false, citations: '', debateTarget: '', submitJournal: false, body: ''
})
const initialBodyText = ref('')
const initialCitations = ref('')
const sourceFile = ref<any>(null)
const hasNonTextBlocks = ref(false)
const uploadedFile = ref<any>(null)
const upload = reactive({ busy: false, progress: 0, error: '', name: '', size: 0, previewText: '', previewUrl: '', done: false })
const errors = reactive<Record<string, string>>({})
const saving = ref(false)
const draftRestored = ref(false)
const draftReady = ref(false)
const hasDraft = ref(false)
let pendingFile: File | null = null
let draftTimer: any = null
let saveTimer: any = null

function resetNewForm() {
  Object.assign(form, {
    title: '', subtitle: '', abstract: '', zone: 'C', identityId: identities.value.find((i) => i.kind === 'self')?.id || identities.value[0]?.id || '',
    tags: '', original: true, sourceUrl: '', downloadAllowed: false, citations: '', debateTarget: '', submitJournal: false, body: ''
  })
  if (String(route.query.mode || '') === 'debate' && route.query.target) { form.zone = 'D'; form.debateTarget = String(route.query.target) }
  if (String(route.query.journal || '') && cfp.value) form.submitJournal = true
  uploadedFile.value = null
  resetUploadState()
}
const initial = computed(() => {
  const a = article.value
  if (!a) return null
  return {
    title: a.title, subtitle: a.subtitle || '', abstract: a.abstract || '', zone: a.zone, identityId: a.authorIdentityId || a.author?.identityId || '',
    tags: (a.tags || []).join(', '), original: a.original !== false, sourceUrl: a.sourceUrl || '', downloadAllowed: !!a.download,
    citations: (a.citedRefs || []).map((r: any) => r.no || r.id).filter(Boolean).join('\n'),
    debateTarget: a.debateRefs?.[0]?.no || a.debateRefs?.[0]?.id || a.debateTarget || '',
    submitJournal: false, body: blocksToText(a.body || [])
  }
})
// Initialize the form from the server article, or from the request context for a new submission.
if (article.value) {
  const init = initial.value!
  Object.assign(form, init)
  initialBodyText.value = init.body
  initialCitations.value = init.citations
  hasNonTextBlocks.value = (article.value.body || []).some((b: any) => ['image', 'pdf', 'fig'].includes(b?.t))
  sourceFile.value = article.value.sourceFile || (article.value.sourceFileId ? { id: article.value.sourceFileId, name: '当前源文件' } : null)
  if (article.value.sourceFileId) upload.previewUrl = `/api/files/${encodeURIComponent(article.value.sourceFileId)}/raw`
} else {
  resetNewForm()
}

function blocksToText(blocks: any[]) {
  return (blocks || []).map((b: any) => {
    if (b?.t === 'h2') return '## ' + (b.x || '')
    if (b?.t === 'quote') return '> ' + (b.x || '')
    if (b?.t === 'p') return b.x || ''
    return ''
  }).filter(Boolean).join('\n\n')
}
function parseTags() { return form.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean) }
function parseCitations() { return form.citations.split(/[\n,，]/).map((t) => t.trim()).filter(Boolean) }

const draftKey = computed(() => `sn_publish_draft_v2_${auth.user.value?.id || 'anon'}_${route.query.mode || 'new'}_${route.query.target || ''}_${route.query.journal || ''}`)
function hasAnyDraftContent() {
  return !!(form.title.trim() || form.subtitle.trim() || form.abstract.trim() || form.tags.trim() || form.body.trim() || form.citations.trim() || form.sourceUrl.trim() || uploadedFile.value)
}
function draftPayload() {
  return { form: { title: form.title, subtitle: form.subtitle, abstract: form.abstract, zone: form.zone, identityId: form.identityId, tags: form.tags, original: form.original, sourceUrl: form.sourceUrl, downloadAllowed: form.downloadAllowed, citations: form.citations, debateTarget: form.debateTarget, submitJournal: form.submitJournal, body: form.body }, uploadedFile: uploadedFile.value, savedAt: Date.now() }
}
function saveDraftNow() {
  if (!draftReady.value || editing.value || !import.meta.client) return
  try {
    if (hasAnyDraftContent()) { localStorage.setItem(draftKey.value, JSON.stringify(draftPayload())); hasDraft.value = true }
    else { localStorage.removeItem(draftKey.value); hasDraft.value = false }
  } catch {}
}
function scheduleDraft() {
  if (!draftReady.value || editing.value || !import.meta.client) return
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = setTimeout(saveDraftNow, 450)
}
watch(form, scheduleDraft, { deep: true })
function loadDraft() {
  if (editing.value || !import.meta.client) return
  try {
    const raw = localStorage.getItem(draftKey.value)
    if (!raw) return
    const parsed = JSON.parse(raw)
    if (!parsed?.form) return
    const saved = parsed.form
    Object.keys(form).forEach((key) => { if (saved[key] !== undefined && key !== 'identityId') (form as any)[key] = saved[key] })
    if (saved.identityId && identities.value.some((i) => i.id === saved.identityId)) form.identityId = saved.identityId
    if (parsed.uploadedFile) applyUploadedFile(parsed.uploadedFile)
    draftRestored.value = true; hasDraft.value = true
  } catch {}
}
function discardDraft() {
  if (!import.meta.client) return
  localStorage.removeItem(draftKey.value)
  draftRestored.value = false; hasDraft.value = false
  draftReady.value = false
  resetNewForm()
  nextTick(() => { draftReady.value = true })
}
function hasFileDrag(event: DragEvent) {
  return !!event.dataTransfer?.files?.length || Array.from(event.dataTransfer?.types || []).includes('Files')
}
function preventFileDropNavigation(event: DragEvent) {
  if (!hasFileDrag(event)) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
}
function onPageDrop(event: DragEvent) {
  if (!hasFileDrag(event)) return
  event.preventDefault()
  const file = event.dataTransfer?.files?.[0]
  if (file) uploadFile(file)
}
onMounted(() => {
  if (!editing.value) loadDraft()
  draftReady.value = true
  window.addEventListener('dragover', preventFileDropNavigation)
  window.addEventListener('drop', onPageDrop)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragover', preventFileDropNavigation)
  window.removeEventListener('drop', onPageDrop)
  if (draftTimer) clearTimeout(draftTimer)
  if (saveTimer) clearTimeout(saveTimer)
  if (!saving.value) saveDraftNow()
})

function applyUploadedFile(file: any) {
  const meta = { id: file.id, name: file.name || file.original_name || '文件', mime: file.mime || '', size: Number(file.size) || 0, text: file.text || '' }
  uploadedFile.value = meta
  upload.name = meta.name; upload.size = meta.size; upload.progress = 100; upload.done = true; upload.error = ''
  upload.previewText = String(meta.text || '').slice(0, 1200)
  upload.previewUrl = meta.mime.startsWith('image/') || meta.mime === 'application/pdf' ? `/api/files/${encodeURIComponent(meta.id)}/raw` : ''
  if (meta.text && !form.body.trim() && !editing.value) form.body = meta.text
}
function resetUploadState() {
  upload.busy = false; upload.progress = 0; upload.error = ''; upload.name = ''; upload.size = 0; upload.previewText = ''; upload.done = false
  upload.previewUrl = editing.value && article.value?.sourceFileId ? `/api/files/${encodeURIComponent(article.value.sourceFileId)}/raw` : ''
  pendingFile = null
}
function clearNewUpload() {
  uploadedFile.value = null
  resetUploadState()
  if (editing.value && article.value?.sourceFileId) {
    sourceFile.value = article.value.sourceFile || { id: article.value.sourceFileId, name: '当前源文件' }
    upload.previewUrl = `/api/files/${encodeURIComponent(article.value.sourceFileId)}/raw`
  }
  const input = document.getElementById('pub-file') as HTMLInputElement | null
  if (input) input.value = ''
}
function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) uploadFile(file)
}
function onDrop(event: DragEvent) {
  event.stopPropagation()
  const file = event.dataTransfer?.files?.[0]
  if (file) uploadFile(file)
}
async function uploadFile(file: File) {
  if (!file) return
  if (upload.busy) { toast('文件正在上传，请稍候', 'warn'); return }
  const allowed = ['.pdf', '.docx', '.jpg', '.jpeg', '.png', '.txt', '.md']
  const ext = (file.name.match(/\.[^.]+$/) || [''])[0].toLowerCase()
  if (!allowed.includes(ext)) { upload.error = '仅支持 PDF、DOCX、JPG、PNG、TXT、MD 文件'; upload.busy = false; toast(upload.error, 'warn'); return }
  if (file.size > 25 * 1024 * 1024) { upload.error = '单个文件不能超过 25MB'; upload.busy = false; toast(upload.error, 'warn'); return }
  pendingFile = file
  upload.busy = true; upload.progress = 0; upload.error = ''; upload.done = false; upload.name = file.name; upload.size = file.size; upload.previewText = ''; upload.previewUrl = ''
  const mime = file.type || (ext === '.pdf' ? 'application/pdf' : ext === '.png' ? 'image/png' : ext === '.txt' || ext === '.md' ? 'text/plain' : 'application/octet-stream')
  try {
    const init: any = await $fetch('/api/files/init', { method: 'POST', body: { name: file.name, mime, size: file.size } })
    for (let i = 0; i < Number(init.totalChunks); i++) {
      const start = i * Number(init.chunkSize)
      const blob = file.slice(start, Math.min(file.size, start + Number(init.chunkSize)))
      let done = false
      let lastError: any = null
      for (let attempt = 0; attempt < 3 && !done; attempt++) {
        try {
          const res = await fetch(`/api/files/${encodeURIComponent(init.uploadId)}/chunk?index=${i}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: blob, credentials: 'include' })
          if (!res.ok) { let data: any = null; try { data = await res.json() } catch {}; throw new Error(data?.data?.message || data?.message || '分片上传失败') }
          done = true
        } catch (e) { lastError = e }
      }
      if (!done) throw lastError || new Error('分片上传失败')
      upload.progress = Math.round(((i + 1) / Number(init.totalChunks)) * 94)
    }
    const result: any = await $fetch(`/api/files/${encodeURIComponent(init.uploadId)}/complete`, { method: 'POST' })
    applyUploadedFile(result.file)
    upload.progress = 100
    if (uploadedFile.value && !uploadedFile.value.text) upload.previewText = ''
    saveDraftNow()
    toast('文件已上传并解析')
  } catch (e) {
    upload.error = errorMessage(e)
    upload.busy = false
    upload.done = false
    upload.progress = 0
  } finally { upload.busy = false }
}

function clearError(field: string) { if (errors[field]) delete errors[field] }
function fail(field: string, message: string) { errors[field] = message }
async function validateForm() {
  Object.keys(errors).forEach((k) => delete errors[k])
  if (form.title.trim().length < 4) fail('title', '标题至少需要 4 个字')
  if (form.title.trim().length > 120) fail('title', '标题不能超过 120 个字')
  if (form.subtitle.trim().length > 200) fail('subtitle', '副标题不能超过 200 个字')
  if (form.abstract.trim().length < 8) fail('abstract', '摘要至少需要 8 个字')
  if (form.abstract.trim().length > 600) fail('abstract', '摘要不能超过 600 个字')
  if (!['A','B','C','D','E'].includes(form.zone)) fail('zone', '请选择分区')
  if (!form.identityId && !editing.value) fail('identityId', '请选择投稿身份')
  const tags = parseTags()
  if (!tags.length) fail('tags', '请至少填写 1 个关键词')
  if (tags.length > 6) fail('tags', '最多填写 6 个关键词')
  if (tags.some((t) => t.length > 20)) fail('tags', '单个关键词不能超过 20 个字符')
  if (!form.original && !form.sourceUrl.trim()) fail('sourceUrl', '转载 / 翻译文章必须填写原文链接')
  if (form.zone === 'D' && !form.debateTarget.trim()) fail('debateTarget', 'D 区必须填写论战目标文章编号')
  if (upload.busy) fail('file', '文件仍在上传，请等待上传完成')
  if (!form.body.trim() && !uploadedFile.value && !(editing.value && sourceFile.value?.id)) fail('body', '请填写正文，或上传正文文件')
  const order = ['title','subtitle','abstract','zone','identityId','tags','sourceUrl','citations','debateTarget','body','file']
  const first = order.find((k) => errors[k])
  if (first) {
    await nextTick()
    const el = document.getElementById('pub-' + first) || document.querySelector(`[name="${first}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    ;(el as HTMLElement | null)?.focus?.()
    return false
  }
  return true
}
async function submit() {
  if (saving.value) return
  if (upload.busy) { toast('文件仍在上传，请稍候再提交', 'warn'); return }
  if (!(await validateForm())) { toast('请先修正标出的问题', 'warn'); return }
  saving.value = true
  try {
    const tags = parseTags()
    const citations = parseCitations()
    const zone = form.zone
    if (editing.value) {
      const payload: any = {
        title: form.title.trim(), subtitle: form.subtitle.trim(), abstract: form.abstract.trim(), zone, tags,
        original: form.original, sourceUrl: form.original ? '' : form.sourceUrl.trim(), downloadAllowed: form.downloadAllowed,
        submitJournal: form.submitJournal && !!cfp.value
      }
      if (form.body.trim() !== initialBodyText.value.trim()) payload.body = form.body
      if (citations.join('\n') !== initialCitations.value.trim()) payload.citations = citations
      if (zone === 'D') payload.debateTarget = form.debateTarget.trim()
      if (uploadedFile.value?.id) payload.fileId = uploadedFile.value.id
      await $fetch(`/api/articles/${encodeURIComponent(editId.value)}`, { method: 'PATCH', body: payload })
      toast('修改稿已提交审核')
      await navigateTo({ path: '/manuscripts', query: { id: editId.value } })
    } else {
      const payload: any = {
        title: form.title.trim(), subtitle: form.subtitle.trim(), abstract: form.abstract.trim(), zone,
        identityId: form.identityId, tags, original: form.original, sourceUrl: form.original ? '' : form.sourceUrl.trim(),
        downloadAllowed: form.downloadAllowed, citations, debateTarget: zone === 'D' ? form.debateTarget.trim() : '',
        submitJournal: form.submitJournal && !!cfp.value, body: form.body
      }
      if (uploadedFile.value?.id) payload.fileId = uploadedFile.value.id
      saving.value = true
      const res: any = await $fetch('/api/articles', { method: 'POST', body: payload })
      saving.value = false
      if (import.meta.client) { localStorage.removeItem(draftKey.value); draftReady.value = false }
      toast('投稿已受理')
      await navigateTo({ path: '/manuscripts', query: { id: res.article.id } })
    }
  } catch (e) { toast(errorMessage(e), 'error') } finally { saving.value = false }
}
watch(() => form.zone, (zone) => { clearError('zone'); if (zone !== 'D') clearError('debateTarget') })
useHead(() => ({ title: (editing.value ? '修改稿件' : String(route.query.mode || '') === 'debate' ? '发起论战' : '投稿') + ' · Super Nature' }))
</script>

<template>
  <section class="page-head" style="padding-bottom:24px">
    <div class="container">
      <p class="eyebrow">{{ editing ? 'REVISE / 修改稿件' : 'SUBMIT / 投稿' }}</p>
      <h1 class="page-title" style="font-size:clamp(30px,3vw,38px)">{{ editing ? '修改稿件，重新送审。' : String(route.query.mode || '') === 'debate' ? '发起一场论战。' : '把你的设定，交给档案。' }}</h1>
      <p class="lead">{{ editing ? '修改稿会进入待审核队列，审核通过后重新公开展示。' : '投稿会进入对应分区审核队列。请先确认正文、关键词、分区和身份，提交后在“我的稿件”查看进度。' }}</p>
    </div>
  </section>

  <div v-if="loadError" class="container publish-layout">
    <div class="panel"><p class="muted">稿件加载失败：{{ errorMessage(loadError) }}</p><NuxtLink class="btn" to="/manuscripts" style="margin-top:12px">返回我的稿件</NuxtLink></div>
  </div>
  <div v-else class="container publish-layout">
    <form novalidate @submit.prevent="submit">
      <div v-if="draftRestored" class="notice" style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px">
        <span>已恢复当前浏览器中保存的草稿。{{ uploadedFile?.name ? '（包含已上传文件：' + uploadedFile.name + '）' : '' }}</span>
        <button class="btn btn--ghost btn--sm" type="button" @click="discardDraft">丢弃草稿</button>
      </div>
      <div v-if="editing && hasNonTextBlocks" class="notice" style="margin-bottom:16px">当前正文包含图片 / PDF / 原稿附件块。保存文本正文会以文本段落替换这些块；如需保留原稿附件，可仅修改其他字段，不要改动正文框。</div>
      <div class="panel" style="padding:24px">
        <div class="section-head" style="margin-bottom:20px"><div><p class="eyebrow">01 / 基本信息</p><h2 style="font-size:22px">标题与摘要</h2></div></div>
        <div class="form-grid">
          <div class="field full" :class="{ 'has-error': errors.title }"><label for="pub-title">标题 <span class="req">*</span></label><input id="pub-title" v-model="form.title" class="input" maxlength="120" placeholder="给这篇文章一个能被引用的标题" @input="clearError('title')"><span v-if="errors.title" class="field-error">{{ errors.title }}</span></div>
          <div class="field full" :class="{ 'has-error': errors.subtitle }"><label for="pub-subtitle">副标题</label><input id="pub-subtitle" v-model="form.subtitle" class="input" maxlength="200" placeholder="选填，可以补充文章的核心限定" @input="clearError('subtitle')"><span v-if="errors.subtitle" class="field-error">{{ errors.subtitle }}</span></div>
          <div class="field full" :class="{ 'has-error': errors.abstract }"><label for="pub-abstract">摘要 <span class="req">*</span></label><textarea id="pub-abstract" v-model="form.abstract" class="textarea" maxlength="600" rows="4" placeholder="用几句话说明这篇设定 / 论文讨论什么、为什么值得引用。" @input="clearError('abstract')" /><span v-if="errors.abstract" class="field-error">{{ errors.abstract }}</span></div>
        </div>
      </div>

      <div class="panel" style="padding:24px;margin-top:18px">
        <div class="section-head" style="margin-bottom:20px"><div><p class="eyebrow">02 / 分区与身份</p><h2 style="font-size:22px">文章放在哪里</h2></div><span class="small muted">{{ editing ? '分区调整会重新送审' : '请选择最符合内容的分区' }}</span></div>
        <div class="field" :class="{ 'has-error': errors.zone }"><label>投稿分区 <span class="req">*</span></label><div class="radio-row"><label v-for="z in zones" :key="z.key" class="radio-pill"><input v-model="form.zone" type="radio" :value="z.key">{{ z.key }} · {{ z.name }}</label></div><span v-if="errors.zone" class="field-error">{{ errors.zone }}</span></div>
        <p class="field hint" style="margin:10px 0 18px">{{ ZONE_MAP[form.zone]?.desc }} <strong>{{ ZONE_MAP[form.zone]?.note }}</strong></p>
        <div class="form-grid">
          <div class="field" :class="{ 'has-error': errors.identityId }"><label for="pub-identityId">投稿身份 <span class="req">*</span></label><select id="pub-identityId" v-model="form.identityId" class="select" :disabled="editing" @change="clearError('identityId')"><option v-for="i in identities" :key="i.id" :value="i.id">{{ i.name }} · {{ i.kind === 'self' ? '本尊' : '虚拟身份' }}</option></select><span v-if="errors.identityId" class="field-error">{{ errors.identityId }}</span><span v-else class="hint">A 区只允许本尊身份；D 区须与目标文章作者身份类别一致。</span></div>
          <div class="field" :class="{ 'has-error': errors.tags }"><label for="pub-tags">关键词 <span class="req">*</span></label><input id="pub-tags" v-model="form.tags" class="input" placeholder="用逗号分隔，最多 6 个" @input="clearError('tags')"><span v-if="errors.tags" class="field-error">{{ errors.tags }}</span><span v-else class="hint">会显示在文章页和文献库筛选中。</span></div>
        </div>
      </div>

      <div class="panel" style="padding:24px;margin-top:18px">
        <div class="section-head" style="margin-bottom:20px"><div><p class="eyebrow">03 / 正文与文件</p><h2 style="font-size:22px">可阅读的正文</h2></div><span class="small muted">正文或正文文件至少一项</span></div>
        <div class="field" :class="{ 'has-error': errors.body }"><label for="pub-body">正文</label><textarea id="pub-body" v-model="form.body" class="textarea" rows="10" placeholder="直接粘贴正文。空行分段；以“## ”开头可生成小标题，以“> ”开头可生成引用。" @input="clearError('body')" /><span v-if="errors.body" class="field-error">{{ errors.body }}</span><span v-else class="hint">也可以直接上传文件，系统会解析可读文本；PDF 与图片会以附件块展示。</span></div>
        <div class="field" style="margin-top:18px">
          <label>正文文件</label>
          <label class="upload-box" for="pub-file" :class="{ 'is-dragover': upload.busy }" @dragover.prevent @drop.prevent.stop="onDrop">
            <span class="ico">↥</span><strong>点击上传，或把文件拖到这里</strong>
            <span>支持 PDF、DOCX、JPG、PNG、TXT、MD；单文件不超过 25MB。也可以拖到本页面任意位置，上传会分成 4MB 分片并显示进度。</span>
            <input id="pub-file" type="file" hidden accept=".pdf,.docx,.jpg,.jpeg,.png,.txt,.md" @change="onFileChange">
          </label>
          <div v-if="upload.busy" class="upload-progress">
            <div class="progress"><span :style="{ width: upload.progress + '%' }" /></div>
            <div class="row-between" style="margin-top:6px"><span class="hint">正在上传 {{ upload.name }}… {{ upload.progress }}%</span></div>
          </div>
          <div v-if="upload.error" class="field-error">{{ upload.error }}<button class="text-link" type="button" style="margin-left:8px;background:none;border:0;padding:0" @click="pendingFile && uploadFile(pendingFile)">重试上传</button></div>
          <div v-if="uploadedFile || (editing && sourceFile)" class="upload-preview">
            <div class="row-between">
              <div><strong>{{ uploadedFile ? upload.name : sourceFile?.name || '当前源文件' }}</strong><div class="tiny muted">{{ uploadedFile ? (uploadedFile.size / 1024 / 1024).toFixed(2) + ' MB · ' + (upload.previewText ? '已解析文本' : '原稿') : (sourceFile?.size ? (sourceFile.size / 1024 / 1024).toFixed(2) + ' MB' : '编辑时保留当前源文件') }}</div></div>
              <button v-if="uploadedFile" class="btn btn--ghost btn--sm" type="button" @click="clearNewUpload">移除本次上传</button>
            </div>
            <img v-if="upload.previewUrl && (uploadedFile?.mime || '').startsWith('image/')" :src="upload.previewUrl" alt="上传预览" style="max-height:220px;margin-top:10px">
            <iframe v-if="upload.previewUrl && uploadedFile?.mime === 'application/pdf'" :src="upload.previewUrl" title="PDF 预览" style="width:100%;height:360px;border:1px solid var(--rule);margin-top:10px" />
            <pre v-if="upload.previewText" class="upload-preview__text">{{ upload.previewText }}</pre>
            <a v-if="editing && sourceFile?.id && !uploadedFile" class="text-link" style="margin-top:10px" :href="`/api/files/${sourceFile.id}/raw`" target="_blank" rel="noopener">打开当前源文件 <SnIcon name="external" /></a>
          </div>
        </div>
      </div>

      <div class="panel" style="padding:24px;margin-top:18px">
        <div class="section-head" style="margin-bottom:20px"><div><p class="eyebrow">04 / 引用与发布设置</p><h2 style="font-size:22px">让它接入文献网络</h2></div></div>
        <div class="form-grid">
          <div class="field full"><label>原创 / 转载</label><div class="radio-row"><label class="radio-pill"><input v-model="form.original" type="radio" :value="true">原创</label><label class="radio-pill"><input v-model="form.original" type="radio" :value="false">转载 / 翻译</label></div></div>
          <div class="field full" :class="{ 'has-error': errors.sourceUrl }"><label for="pub-sourceUrl">原文链接 <span v-if="!form.original" class="req">*</span></label><input id="pub-sourceUrl" v-model="form.sourceUrl" class="input" placeholder="转载 / 翻译文章必填；原创可不填" @input="clearError('sourceUrl')"><span v-if="errors.sourceUrl" class="field-error">{{ errors.sourceUrl }}</span></div>
          <div class="field"><label class="check"><input v-model="form.downloadAllowed" type="checkbox"> 允许读者下载源文件</label><span class="hint">发布后阅读页会提供源文件下载。</span></div>
          <div class="field"><label class="check"><input v-model="form.submitJournal" type="checkbox" :disabled="!cfp"> 同时应征本期季刊</label><span class="hint">{{ cfp ? cfp.season + '「' + cfp.theme + '」征稿中' : '本期征稿暂未开启' }}</span></div>
          <div class="field full"><label for="pub-citations">引用站内文章</label><textarea id="pub-citations" v-model="form.citations" class="textarea" rows="3" placeholder="填写文章编号，例如 SN-C-20261213-1N9S；每行一个或用逗号分隔。" @input="clearError('citations')" /><span class="hint">引用关系会记录目标文章当前版本号。</span></div>
          <div v-if="form.zone === 'D'" class="field full" :class="{ 'has-error': errors.debateTarget }"><label for="pub-debateTarget">论战目标文章编号 <span class="req">*</span></label><input id="pub-debateTarget" v-model="form.debateTarget" class="input" placeholder="填写文章编号" @input="clearError('debateTarget')"><span v-if="errors.debateTarget" class="field-error">{{ errors.debateTarget }}</span></div>
        </div>
      </div>

      <div class="row" style="justify-content:flex-end;margin-top:20px">
        <NuxtLink class="btn btn--ghost" to="/manuscripts">取消</NuxtLink>
        <button class="btn btn--accent" type="submit" :disabled="saving">{{ saving ? '提交中…' : editing ? '保存并重新送审' : '提交审核' }}</button>
      </div>
    </form>

    <aside class="publish-side">
      <div class="panel">
        <h4>投稿须知</h4>
        <ul class="check-list">
          <li>正文和正文文件至少要有一项，否则不能进入审核队列。</li>
          <li>A 区仅限本尊身份；D 区必须填写论战目标文章编号。</li>
          <li>转载 / 翻译文章必须提供原文链接。</li>
          <li>文件上传支持 PDF、DOCX、JPG、PNG、TXT、MD，单个文件不超过 25MB。</li>
          <li>稿件会先进入审核队列，通过后才在文献库公开。</li>
          <li>审核意见和进度可在 <NuxtLink class="text-link" to="/manuscripts">我的稿件</NuxtLink> 查看。</li>
        </ul>
      </div>
      <div v-if="cfp" class="panel">
        <h4>本期征稿</h4>
        <p class="serif" style="font-size:17px;line-height:1.5;margin-bottom:6px">{{ cfp.season }}「{{ cfp.theme }}」</p>
        <p class="small muted" style="line-height:1.8">{{ cfp.intro }}</p>
        <p class="tiny muted" style="margin-top:8px">截止 {{ displayDate(cfp.deadline) }}</p>
      </div>
      <div v-if="!editing" class="panel">
        <h4>草稿</h4>
        <p class="small muted">本页内容会自动保存在当前浏览器中，刷新后可继续填写。提交成功后草稿会清除。</p>
        <div class="row" style="margin-top:8px"><span class="tiny muted">{{ hasDraft ? '已有本地草稿' : '暂无本地草稿' }}</span><button class="text-link" type="button" style="background:none;border:0;padding:0" @click="saveDraftNow">立即保存草稿</button></div>
      </div>
    </aside>
  </div>
</template>
