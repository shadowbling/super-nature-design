<script setup lang="ts">
import { ZONE_KEYS, ZONE_MAP, ZONES } from '~/shared/site'
definePageMeta({ layout: 'admin', middleware: 'admin' })
const adminAuth = useAdminAuth()
const { toast } = useToast()
const requestFetch = useRequestFetch()
const { data, error, refresh } = await useAsyncData('admin-review', () => requestFetch<any>('/api/admin/review'))
const items = computed<any[]>(() => data.value?.items || [])
const q = ref('')
const zoneFilter = ref('all')
const filtered = computed(() => items.value.filter((a) => {
  if (zoneFilter.value !== 'all' && a.zone !== zoneFilter.value) return false
  const needle = q.value.trim().toLowerCase()
  if (!needle) return true
  return [a.title, a.no, a.author?.name].some((v) => String(v || '').toLowerCase().includes(needle))
}))
const modalOpen = ref(false)
const selected = ref<any>(null)
const action = ref<'approve' | 'reject'>('approve')
const saving = ref(false)
const form = reactive({ note: '', zone: 'C', reason: '' })
const modalError = ref('')
const canEditContent = computed(() => adminAuth.can('content.write'))
useHead({ title: '审核队列 · 管理后台 · Super Nature' })
function openReview(item: any, nextAction: 'approve' | 'reject') {
  selected.value = item
  action.value = nextAction
  form.note = ''; form.zone = item.zone; form.reason = ''; modalError.value = ''
  modalOpen.value = true
}
async function submitReview() {
  if (!selected.value) return
  modalError.value = ''
  if (action.value === 'approve' && !selected.value.hasBody && !selected.value.hasFile) { modalError.value = '稿件缺少正文文件和正文内容，不能通过发布。'; return }
  if (action.value === 'reject' && !form.note.trim()) { modalError.value = '退回稿件必须填写审核意见。'; return }
  if (action.value === 'approve' && form.zone !== selected.value.zone && !form.reason.trim()) { modalError.value = '调整分区必须填写分区调整说明。'; return }
  saving.value = true
  try {
    const body: any = { action: action.value, note: form.note.trim() }
    if (action.value === 'approve') { body.zone = form.zone; if (form.zone !== selected.value.zone) body.reason = form.reason.trim() }
    await $fetch(`/api/admin/articles/${encodeURIComponent(selected.value.id)}/review`, { method: 'POST', body })
    modalOpen.value = false
    toast(action.value === 'approve' ? '已通过审核并发表' : '稿件已退回')
    await refresh()
  } catch (e) { modalError.value = errorMessage(e) } finally { saving.value = false }
}
</script>

<template>
  <div class="admin-page">
    <header class="admin-header"><div><p class="admin-eyebrow">REVIEW</p><h1>审核队列</h1><p class="admin-lead">通过前请核对正文、分区与审核意见；缺正文的稿件不能通过发布。</p></div><div class="row"><span class="badge badge--ink">{{ items.length }} 篇待审</span><span class="badge badge--gold">{{ items.filter((a) => a.overdue).length }} 篇超期</span></div></header>
    <div v-if="error" class="admin-card"><p class="muted">加载失败：{{ errorMessage(error) }}</p></div>
    <template v-else>
      <div class="admin-filter-bar"><input v-model="q" class="input" placeholder="搜索标题、作者、文章编号"><select v-model="zoneFilter" class="select"><option value="all">全部分区</option><option v-for="z in ZONES" :key="z.key" :value="z.key">{{ z.key }} · {{ z.name }}</option></select><span class="small muted">{{ filtered.length }} / {{ items.length }} 篇</span></div>
      <div v-if="!filtered.length" class="admin-card admin-empty">当前没有符合条件的待审核稿件。</div>
      <div v-else class="admin-review-list">
        <article v-for="a in filtered" :key="a.id" class="admin-card admin-review-card" :class="{ 'is-overdue': a.overdue }">
          <div class="admin-review-card__main">
            <div class="row"><SnZoneTag :zone="a.zone" /><span class="badge badge--ink">{{ a.status }}</span><span v-if="a.overdue" class="badge badge--gold">超过 SLA {{ a.slaDays }} 天</span><span v-if="!a.hasBody && !a.hasFile" class="badge badge--gold">缺正文</span><span v-if="a.hasFile" class="badge badge--ink">有正文文件</span></div>
            <h2>{{ a.title }}</h2>
            <p class="admin-review-card__abs">{{ a.abstract }}</p>
            <div class="admin-review-card__meta"><span>{{ a.author?.name }} · {{ a.author?.kind === 'virtual' ? '虚拟身份' : '本尊身份' }}</span><span>{{ a.no }} · 提交于 {{ displayDate(a.submittedAt) }}</span><span :class="{ overdue: a.overdue }">已等待 {{ a.waitingDays }} 天 / SLA {{ a.slaDays }} 天</span><span>有效票 {{ a.up + a.down }}</span></div>
          </div>
          <div class="admin-review-card__side">
            <button class="btn btn--accent" type="button" :disabled="!a.hasBody && !a.hasFile" :title="!a.hasBody && !a.hasFile ? '稿件缺少正文文件和正文内容，不能通过发布' : ''" @click="openReview(a, 'approve')">通过并发布</button>
            <button class="btn btn--ghost" type="button" @click="openReview(a, 'reject')">退回修改</button>
            <NuxtLink v-if="canEditContent" class="btn btn--quiet btn--sm" :to="{ path: '/admin/articles', query: { id: a.id } }"><SnIcon name="edit" />查看 / 补录正文</NuxtLink>
          </div>
        </article>
      </div>
    </template>

    <SnModal :open="modalOpen" :title="action === 'approve' ? '通过并发布' : '退回稿件'" @close="modalOpen = false">
      <p class="m-sub">{{ selected?.title }}</p>
      <div v-if="selected && !selected.hasBody && !selected.hasFile" class="admin-warning">这篇稿件缺少正文文件和正文内容，不能通过发布。{{ canEditContent ? '请先在文章管理中补录正文。' : '请联系内容编辑补录。' }}</div>
      <div v-if="action === 'approve'" class="field"><label>发布分区</label><select v-model="form.zone" class="select"><option v-for="z in ZONES" :key="z.key" :value="z.key">{{ z.key }} · {{ z.name }}</option></select></div>
      <div v-if="action === 'approve' && selected && form.zone !== selected.zone" class="field" style="margin-top:12px"><label>分区调整说明 <span class="req">*</span></label><input v-model="form.reason" class="input" placeholder="为什么调整分区"></div>
      <div class="field" style="margin-top:12px"><label>审核意见 <span v-if="action === 'reject'" class="req">*</span></label><textarea v-model="form.note" class="textarea" rows="4" :placeholder="action === 'reject' ? '请说明需要修改的问题（退回后作者可以看到）' : '可选：给作者的补充说明'" /></div>
      <p v-if="modalError" class="form-error">{{ modalError }}</p>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn btn--ghost" type="button" @click="modalOpen = false">取消</button><button class="btn btn--accent" type="button" :disabled="saving" @click="submitReview">{{ saving ? '提交中…' : action === 'approve' ? '确认通过' : '确认退回' }}</button></div>
    </SnModal>
  </div>
</template>
