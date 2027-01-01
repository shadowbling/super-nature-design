<script setup lang="ts">
import { ZONES } from '~/shared/site'
definePageMeta({ layout: 'admin', middleware: 'admin' })
const route = useRoute()
const adminAuth = useAdminAuth()
const { toast } = useToast()
const requestFetch = useRequestFetch()
const filters = reactive({ q: '', status: 'all', zone: 'all', page: 1 })
const { data, error, refresh, pending } = await useAsyncData('admin-articles', () => requestFetch<any>('/api/admin/articles', { query: { q: filters.q, status: filters.status, zone: filters.zone, page: filters.page, limit: 20 } }))
const items = computed<any[]>(() => data.value?.items || [])
const editorOpen = ref(false)
const detail = ref<any>(null)
const editorLoading = ref(false)
const saving = ref(false)
const modalError = ref('')
const editorBodyOriginal = ref('')
const editorForm = reactive({
  title: '', subtitle: '', abstract: '', tags: '', bodyText: '', zone: 'C', manualQualityState: 'auto', status: 'pending',
  pinned: false, downloadAllowed: false, allowDebate: true, reason: '', changeNote: ''
})
const canWrite = computed(() => adminAuth.can('content.write'))
const hasNonTextBlocks = computed(() => (detail.value?.body || []).some((b: any) => ['image', 'pdf', 'fig'].includes(b?.t)))
useHead({ title: '文章管理 · 管理后台 · Super Nature' })

function search(page = 1) { filters.page = page; refresh() }
function reset() { Object.assign(filters, { q: '', status: 'all', zone: 'all', page: 1 }); refresh() }
function pageTo(next: number) { search(next) }
async function openEditor(id: string) {
  if (!id) return
  editorOpen.value = true; editorLoading.value = true; modalError.value = ''; detail.value = null
  try {
    const res: any = await $fetch(`/api/admin/articles/${encodeURIComponent(id)}`)
    detail.value = res.article
    editorBodyOriginal.value = res.article.bodyEditorText || ''
    Object.assign(editorForm, {
      title: res.article.title || '', subtitle: res.article.subtitle || '', abstract: res.article.abstract || '',
      tags: (res.article.tags || []).join(', '), bodyText: res.article.bodyEditorText || '', zone: res.article.zone,
      manualQualityState: res.article.manualQualityState || 'auto', status: res.article.statusKey,
      pinned: !!res.article.pinned, downloadAllowed: !!res.article.download, allowDebate: res.article.allowDebate !== false,
      reason: '', changeNote: ''
    })
  } catch (e) { modalError.value = errorMessage(e) } finally { editorLoading.value = false }
}
function closeEditor() { editorOpen.value = false; modalError.value = '' }
function openFromList(id: string) { openEditor(id) }
function parseTags() { return editorForm.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean) }
async function saveEditor() {
  if (!detail.value) return
  modalError.value = ''
  const original = detail.value
  if (editorForm.title.trim().length < 4) { modalError.value = '标题至少需要 4 个字'; return }
  if (editorForm.abstract.trim().length < 8) { modalError.value = '摘要至少需要 8 个字'; return }
  if (!parseTags().length) { modalError.value = '至少填写一个关键词'; return }
  const zoneChanged = editorForm.zone !== original.zone
  const statusChanged = editorForm.status !== original.statusKey
  const manualChanged = (editorForm.manualQualityState === 'auto' ? null : editorForm.manualQualityState) !== (original.manualQualityState || null)
  if ((zoneChanged || statusChanged || manualChanged) && !editorForm.reason.trim()) { modalError.value = '调整分区、状态或人工质量状态必须填写操作说明'; return }
  saving.value = true
  try {
    const payload: any = {
      title: editorForm.title.trim(), subtitle: editorForm.subtitle.trim(), abstract: editorForm.abstract.trim(),
      tags: parseTags(), zone: editorForm.zone, manualQualityState: editorForm.manualQualityState === 'auto' ? null : editorForm.manualQualityState,
      status: editorForm.status, pinned: editorForm.pinned, downloadAllowed: editorForm.downloadAllowed,
      allowDebate: editorForm.allowDebate, reason: editorForm.reason.trim(), changeNote: editorForm.changeNote.trim()
    }
    if (editorForm.bodyText.trim() !== editorBodyOriginal.value.trim()) payload.body = editorForm.bodyText
    await $fetch(`/api/admin/articles/${encodeURIComponent(original.id)}`, { method: 'PATCH', body: payload })
    editorOpen.value = false
    toast('文章已保存')
    await refresh()
  } catch (e) { modalError.value = errorMessage(e) } finally { saving.value = false }
}
onMounted(() => {
  const id = String(route.query.id || '')
  if (id) openEditor(id)
})
watch(() => route.query.id, (id) => { if (id) openEditor(String(id)) })
</script>

<template>
  <div class="admin-page">
    <header class="admin-header"><div><p class="admin-eyebrow">CONTENT</p><h1>文章管理</h1><p class="admin-lead">查看全量文章，编辑正文、人工质量状态、状态与分区。所有改动都会写入审计日志。</p></div></header>
    <div class="admin-filter-bar"><input v-model="filters.q" class="input" placeholder="搜索标题、编号、作者" @keydown.enter.prevent="search(1)"><select v-model="filters.status" class="select" @change="search(1)"><option value="all">全部状态</option><option value="pending">待审核</option><option value="published">已发布</option><option value="rejected">已退回</option><option value="hidden">已隐藏</option><option value="withdrawn">已撤回</option><option value="draft">草稿</option></select><select v-model="filters.zone" class="select" @change="search(1)"><option value="all">全部分区</option><option v-for="z in ZONES" :key="z.key" :value="z.key">{{ z.key }} · {{ z.name }}</option></select><button class="btn" type="button" @click="search(1)">查询</button><button class="btn btn--quiet" type="button" @click="reset">重置</button><span class="small muted">{{ data?.total || 0 }} 篇</span></div>
    <div v-if="error" class="admin-card"><p class="muted">加载失败：{{ errorMessage(error) }}</p></div>
    <div v-else class="admin-card admin-table-wrap">
      <table class="admin-table">
        <thead><tr><th>文章</th><th>作者 / 分区</th><th>状态</th><th>内容</th><th>更新时间</th><th /></tr></thead>
        <tbody>
          <tr v-for="a in items" :key="a.id">
            <td><strong>{{ a.title }}</strong><div class="admin-sub">{{ a.no }}</div></td>
            <td>{{ a.author?.name }}<div class="admin-sub">{{ a.zone }} · {{ a.zoneInfo?.name }}</div></td>
            <td><span :class="['badge', statusBadgeClass(a.statusKey, a.qualityState)]">{{ a.status }}</span><div class="admin-sub">v{{ a.revision?.versionNo || 1 }} · {{ a.reviewNote ? '有审核意见' : '—' }}</div></td>
            <td><span :class="a.hasBody ? 'admin-ok' : 'admin-warn'">{{ a.hasBody ? '正文' : '无正文' }}</span><span class="admin-sub"> · {{ a.hasFile ? '正文文件' : '无文件' }}</span></td>
            <td>{{ displayDateTime(a.updatedAt) }}</td>
            <td><button class="btn btn--sm btn--ghost" type="button" @click="openFromList(a.id)"><SnIcon name="edit" />{{ canWrite ? '编辑' : '查看' }}</button></td>
          </tr>
          <tr v-if="!items.length"><td colspan="6" class="admin-empty">没有符合条件的文章。</td></tr>
        </tbody>
      </table>
    </div>
    <SnPagination v-if="data" :total="data.total" :page="data.page" :pages="data.pages" @change="pageTo" />
  </div>

  <SnModal :open="editorOpen" :title="detail ? '编辑文章 · ' + detail.no : '编辑文章'" large @close="closeEditor">
    <div v-if="editorLoading" class="admin-empty">正在读取文章…</div>
    <template v-else-if="detail">
      <div v-if="!canWrite" class="admin-warning">当前管理员只有查看权限，不能修改文章。</div>
      <div class="admin-editor-meta"><span>{{ detail.author?.name }} · {{ detail.zone }} 区</span><span>当前状态：{{ detail.status }}</span><span v-if="detail.revisions?.length">已保存 {{ detail.revisions.length }} 个版本</span><a v-if="detail.sourceFile" class="text-link" :href="`/api/files/${detail.sourceFile.id}/raw?download=1`" target="_blank" rel="noopener">原稿：{{ detail.sourceFile.name }} <SnIcon name="external" /></a></div>
      <div v-if="hasNonTextBlocks" class="admin-warning">该文章正文包含图片 / PDF / 原稿附件块。如果不改动正文文本框，保存时会保留这些块；改动正文会替换文本块。</div>
      <div class="field" style="margin-top:12px"><label>标题</label><input v-model="editorForm.title" class="input" :disabled="!canWrite" maxlength="120"></div>
      <div class="field" style="margin-top:12px"><label>副标题</label><input v-model="editorForm.subtitle" class="input" :disabled="!canWrite" maxlength="200"></div>
      <div class="field" style="margin-top:12px"><label>摘要</label><textarea v-model="editorForm.abstract" class="textarea" rows="3" :disabled="!canWrite" maxlength="600" /></div>
      <div class="field" style="margin-top:12px"><label>关键词</label><input v-model="editorForm.tags" class="input" :disabled="!canWrite" placeholder="用逗号分隔，最多 6 个"></div>
      <div class="field" style="margin-top:12px"><label>正文文本</label><textarea v-model="editorForm.bodyText" class="textarea" rows="12" :disabled="!canWrite" placeholder="空行分段；## 生成小标题；> 生成引用。" /><span class="hint">保存时正文变动会生成修订版本与审计记录。</span></div>
      <div class="admin-editor-grid">
        <div class="field"><label>分区</label><select v-model="editorForm.zone" class="select" :disabled="!canWrite"><option v-for="z in ZONES" :key="z.key" :value="z.key">{{ z.key }} · {{ z.name }}</option></select></div>
        <div class="field"><label>人工质量状态</label><select v-model="editorForm.manualQualityState" class="select" :disabled="!canWrite"><option value="auto">恢复自动判定</option><option value="featured">精品</option><option value="normal">正常</option><option value="warning">预警</option><option value="locked">锁定</option></select></div>
        <div class="field"><label>文章状态</label><select v-model="editorForm.status" class="select" :disabled="!canWrite"><option value="pending">待审核</option><option value="published">已发布 / 恢复发布</option><option value="hidden">已隐藏 / 下架</option><option value="rejected">已退回</option><option value="withdrawn">已撤回</option><option value="draft">草稿</option></select></div>
      </div>
      <div class="row" style="margin-top:12px"><label class="check"><input v-model="editorForm.pinned" type="checkbox" :disabled="!canWrite"> 置顶文章</label><label class="check"><input v-model="editorForm.downloadAllowed" type="checkbox" :disabled="!canWrite"> 允许下载源文件</label><label class="check"><input v-model="editorForm.allowDebate" type="checkbox" :disabled="!canWrite"> 允许论战</label></div>
      <div class="field" style="margin-top:12px"><label>操作说明 {{ (editorForm.zone !== detail.zone || editorForm.status !== detail.statusKey || (editorForm.manualQualityState === 'auto' ? null : editorForm.manualQualityState) !== (detail.manualQualityState || null)) ? '（分区 / 状态 / 人工质量变更时必填）' : '（可选）' }}</label><input v-model="editorForm.reason" class="input" :disabled="!canWrite" placeholder="写入审计日志的操作原因"><span class="hint">分区调整、人工质量设置、上下架都需要填写操作说明。</span></div>
      <div class="field" style="margin-top:12px"><label>修订说明</label><input v-model="editorForm.changeNote" class="input" :disabled="!canWrite" placeholder="可选，写入修订记录"></div>
      <div v-if="detail.revisions?.length" class="admin-revision-list"><h4>修订记录</h4><div v-for="r in detail.revisions.slice(0, 6)" :key="r.version" class="admin-revision-row"><span class="version-badge">v{{ r.version }}</span><div><strong>{{ r.changeNote || r.title }}</strong><span>{{ displayDateTime(r.createdAt) }}<template v-if="r.editor"> · {{ r.editor }}</template></span></div></div></div>
      <p v-if="modalError" class="form-error">{{ modalError }}</p>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn btn--ghost" type="button" @click="closeEditor">关闭</button><button class="btn btn--accent" type="button" :disabled="saving || !canWrite" @click="saveEditor">{{ saving ? '保存中…' : '保存修改' }}</button></div>
    </template>
  </SnModal>
</template>
