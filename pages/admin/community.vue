<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
const { toast } = useToast()
const requestFetch = useRequestFetch()
const { data, error, refresh } = await useAsyncData('admin-community', () => requestFetch<any>('/api/admin/reports?status=all'))
const tab = ref<'reports' | 'appeals'>('reports')
const reports = computed<any[]>(() => data.value?.reports || [])
const appeals = computed<any[]>(() => data.value?.appeals || [])
const modalOpen = ref(false)
const contextLoading = ref(false)
const contextError = ref('')
const selectedKind = ref<'report' | 'appeal'>('report')
const selected = ref<any>(null)
const contextData = ref<any>(null)
const form = reactive({ action: 'resolve', note: '', hideTarget: false })
const saving = ref(false)
useHead({ title: '举报与申诉 · 管理后台 · Super Nature' })
function reportStatusLabel(status: string) {
  return ({ open: '待处理', assigned: '处理中', resolved: '已处理', dismissed: '暂不处罚 · 持续监控中' } as Record<string, string>)[status] || status
}
function appealStatusLabel(status: string) {
  return ({ open: '待处理', reviewing: '复核中', accepted: '已受理', dismissed: '已驳回' } as Record<string, string>)[status] || status
}
async function openContext(kind: 'report' | 'appeal', record: any) {
  selectedKind.value = kind; selected.value = record; modalOpen.value = true; contextData.value = null; contextError.value = ''; contextLoading.value = true
  form.action = kind === 'report' ? 'resolve' : 'accept'; form.note = ''; form.hideTarget = false
  try {
    const res: any = await $fetch(`/api/admin/community/${kind}/${encodeURIComponent(record.id)}/context`)
    contextData.value = res
  } catch (e) { contextError.value = errorMessage(e) } finally { contextLoading.value = false }
}
async function submit() {
  if (!selected.value) return
  if (form.action === 'reject' || (form.action === 'dismiss')) { /* note optional */ }
  saving.value = true
  try {
    let res: any
    if (selectedKind.value === 'report') {
      res = await $fetch(`/api/admin/reports/${encodeURIComponent(selected.value.id)}/resolve`, { method: 'POST', body: { action: form.action, note: form.note.trim(), hideTarget: form.hideTarget } })
    } else {
      res = await $fetch(`/api/admin/appeals/${encodeURIComponent(selected.value.id)}/resolve`, { method: 'POST', body: { action: form.action, note: form.note.trim() } })
    }
    modalOpen.value = false
    toast(res?.message || '工单已处理，并已通知相关用户')
    await refresh()
  } catch (e) { contextError.value = errorMessage(e) } finally { saving.value = false }
}
</script>

<template>
  <div class="admin-page">
    <header class="admin-header"><div><p class="admin-eyebrow">COMMUNITY</p><h1>举报与申诉</h1><p class="admin-lead">点击工单后先展示被举报内容、举报类型、补充说明、证据链接与申诉原处罚，再选择处置。</p></div></header>
    <div v-if="error" class="admin-card"><p class="muted">加载失败：{{ errorMessage(error) }}</p></div>
    <template v-else>
      <div class="admin-tabs"><button type="button" :class="{ 'is-active': tab === 'reports' }" @click="tab = 'reports'">举报 <span>{{ reports.length }}</span></button><button type="button" :class="{ 'is-active': tab === 'appeals' }" @click="tab = 'appeals'">申诉 <span>{{ appeals.length }}</span></button></div>
      <div v-if="tab === 'reports'" class="admin-ticket-list">
        <article v-for="r in reports" :key="r.id" class="admin-card admin-ticket" :class="{ 'is-open': ['open','assigned'].includes(r.status) }">
          <div class="admin-ticket__head"><div class="row"><span class="badge badge--ink">{{ r.reasonCode }}</span><span class="badge" :class="r.status === 'open' ? 'badge--gold' : 'badge--ink'">{{ reportStatusLabel(r.status) }}</span><span class="tiny muted">{{ r.id }} · {{ r.time }}</span></div><button class="btn btn--sm btn--accent" type="button" @click="openContext('report', r)">处理并预览内容</button></div>
          <h2>{{ r.targetType === 'comment' ? '被举报评论' : r.targetType === 'user' ? '被举报用户' : '被举报内容' }} · {{ r.targetLabel || r.targetId }}</h2>
          <p class="admin-ticket__reason">{{ r.reasonText || '举报人未填写补充说明。' }}</p>
          <div class="admin-sub">举报人：{{ r.reporter }} · 优先级：{{ r.priority }} · 目标：{{ r.targetType }} #{{ r.targetId }}</div>
        </article>
        <p v-if="!reports.length" class="admin-card admin-empty">没有举报工单。</p>
      </div>
      <div v-else class="admin-ticket-list">
        <article v-for="a in appeals" :key="a.id" class="admin-card admin-ticket" :class="{ 'is-open': ['open','reviewing'].includes(a.status) }">
          <div class="admin-ticket__head"><div class="row"><span class="badge badge--ink">申诉</span><span class="badge" :class="['open','reviewing'].includes(a.status) ? 'badge--gold' : 'badge--ink'">{{ appealStatusLabel(a.status) }}</span><span class="tiny muted">{{ a.id }} · {{ a.time }}</span></div><button class="btn btn--sm btn--accent" type="button" @click="openContext('appeal', a)">处理并预览相关记录</button></div>
          <h2>{{ a.user }} · {{ a.targetLabel || a.targetId }}</h2>
          <p class="admin-ticket__reason">{{ a.reason || '申诉人未填写补充说明。' }}</p>
          <div class="admin-sub">关联处罚：{{ a.sanctionType || '—' }} / {{ a.sanctionReason || '—' }} · 目标：{{ a.targetType }} #{{ a.targetId }}</div>
        </article>
        <p v-if="!appeals.length" class="admin-card admin-empty">没有申诉记录。</p>
      </div>
    </template>

    <SnModal :open="modalOpen" wide :title="selectedKind === 'report' ? '处理举报' : '处理申诉'" @close="modalOpen = false">
      <p class="m-sub">{{ selected?.id }} · {{ selected?.targetType }} #{{ selected?.targetId }}</p>
      <div v-if="contextLoading" class="admin-empty">正在读取目标内容…</div>
      <div v-else-if="contextError" class="admin-warning">{{ contextError }}</div>
      <template v-else-if="contextData">
        <div class="admin-context">
          <div class="admin-context__label">目标内容预览</div>
          <div v-if="contextData.target.existed" class="admin-context__box">
            <strong>{{ contextData.target.title || '（无标题）' }}</strong>
            <span v-if="contextData.target.no || contextData.target.id" class="admin-sub"> {{ contextData.target.no || '' }} #{{ contextData.target.id }}</span>
            <span v-if="contextData.target.status" class="badge badge--ink" style="margin-left:8px">{{ contextData.target.status }}</span>
            <p v-if="contextData.target.author" class="admin-sub" style="margin-top:6px">作者：{{ contextData.target.author }}</p>
            <p v-if="contextData.target.content" class="admin-context__text">{{ contextData.target.content }}</p>
            <pre v-if="contextData.target.bodyPreview" class="admin-context__pre">{{ contextData.target.bodyPreview }}</pre>
          </div>
          <div v-else class="admin-warning">目标内容已不存在。{{ selected?.targetLabel ? '工单目标：' + selected.targetLabel : '以下处置只能依据工单记录与快照执行。' }}</div>
          <div v-if="contextData.record.snapshot && Object.keys(contextData.record.snapshot).length" class="admin-snapshot"><strong>工单快照</strong><pre class="admin-context__pre">{{ JSON.stringify(contextData.record.snapshot, null, 2) }}</pre></div>
        </div>
        <template v-if="selectedKind === 'report'">
          <div class="admin-context__label" style="margin-top:14px">举报信息</div>
          <div class="admin-context__box"><div><strong>{{ contextData.record.reason_code }}</strong><span class="admin-sub"> · 举报人 {{ contextData.record.reporter_name || contextData.record.reporter_label_snapshot || '读者' }}</span></div><p v-if="contextData.record.reason_text" class="admin-context__text">{{ contextData.record.reason_text }}</p><a v-if="contextData.record.evidence_url" class="text-link" :href="contextData.record.evidence_url" target="_blank" rel="noopener">查看证据链接 <SnIcon name="external" /></a></div>
          <div class="field" style="margin-top:12px"><label>处置动作</label><select v-model="form.action" class="select"><option value="resolve">处理并关闭工单</option><option value="dismiss">暂不处罚，持续监控中</option></select></div>
          <label v-if="form.action === 'resolve'" class="check" style="margin-top:10px"><input v-model="form.hideTarget" type="checkbox"> 同时隐藏被举报内容（文章 / 帖子 / 评论 / 消息）</label>
        </template>
        <template v-else>
          <div class="admin-context__label" style="margin-top:14px">申诉信息与原处罚</div>
          <div class="admin-context__box"><p class="admin-context__text">{{ contextData.record.reason || '申诉人未填写补充说明。' }}</p><a v-if="contextData.record.evidence_url" class="text-link" :href="contextData.record.evidence_url" target="_blank" rel="noopener">查看证据链接 <SnIcon name="external" /></a><div v-for="s in contextData.sanctions" :key="s.id" class="admin-sanction"><strong>{{ s.type }} · {{ s.status }}</strong><span>{{ s.reason }}</span></div></div>
          <div class="field" style="margin-top:12px"><label>申诉处置</label><select v-model="form.action" class="select"><option value="accept">受理申诉并撤销原处罚</option><option value="dismiss">驳回申诉</option></select></div>
        </template>
        <div class="field" style="margin-top:12px"><label>处理说明</label><textarea v-model="form.note" class="textarea" rows="3" placeholder="写给用户与审计记录的处理说明" /></div>
        <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn btn--ghost" type="button" @click="modalOpen = false">取消</button><button class="btn btn--accent" type="button" :disabled="saving" @click="submit">{{ saving ? '处理中…' : '确认处理' }}</button></div>
      </template>
    </SnModal>
  </div>
</template>
