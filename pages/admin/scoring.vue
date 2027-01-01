<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
const adminAuth = useAdminAuth()
const { toast } = useToast()
const requestFetch = useRequestFetch()
const { data, error, refresh } = await useAsyncData('admin-scoring', () => requestFetch<any>('/api/admin/scoring'))
const current = computed<any>(() => data.value?.current || {})
const form = reactive({ k: 12.5, c: 15, featuredThreshold: 8, warningThreshold: -5, lockThreshold: -8, minVotes: 5, editWindowHours: 72, changeNote: '', changeReason: '', version: '' })
const saving = ref(false)
const canWrite = computed(() => adminAuth.can('scoring.write'))
useHead({ title: '评分与规则 · 管理后台 · Super Nature' })
watch(current, (next) => {
  if (!next) return
  Object.assign(form, { k: Number(next.k) || 12.5, c: Number(next.c) || 15, featuredThreshold: Number(next.featured_threshold) || 8, warningThreshold: Number(next.warning_threshold) ?? -5, lockThreshold: Number(next.lock_threshold) ?? -8, minVotes: Number(next.min_votes) || 5, editWindowHours: Number(next.edit_window_hours) || 72 })
}, { immediate: true })
async function saveRule() {
  if (!canWrite.value) return
  saving.value = true
  try {
    await $fetch('/api/admin/scoring', { method: 'POST', body: { ...form } })
    form.changeNote = ''; form.changeReason = ''; form.version = ''
    toast('新评分规则已生效')
    await refresh()
  } catch (e) { toast(errorMessage(e), 'error') } finally { saving.value = false }
}
</script>

<template>
  <div class="admin-page">
    <header class="admin-header"><div><p class="admin-eyebrow">SCORING</p><h1>评分与规则</h1><p class="admin-lead">评分公式、阈值与最低票数由管理员维护。每次修改都会记录版本、操作人和变更说明，并按新规则重算文章分数。</p></div></header>
    <div v-if="error" class="admin-card"><p class="muted">加载失败：{{ errorMessage(error) }}</p></div>
    <template v-else>
      <div class="admin-columns">
        <div class="admin-card">
          <div class="admin-card-title"><div><h2>当前规则</h2><span>版本 {{ current.version }}</span></div></div>
          <div class="admin-kpis admin-kpis--small">
            <div class="admin-kpi"><span>K</span><b>{{ current.k }}</b></div><div class="admin-kpi"><span>C</span><b>{{ current.c }}</b></div>
            <div class="admin-kpi"><span>精品</span><b>&gt; {{ current.featured_threshold }}</b></div><div class="admin-kpi"><span>预警</span><b>&lt; {{ current.warning_threshold }}</b></div>
            <div class="admin-kpi"><span>锁定</span><b>&lt; {{ current.lock_threshold }}</b></div><div class="admin-kpi"><span>最低票数</span><b>{{ current.min_votes }}</b></div>
          </div>
          <p class="small muted" style="line-height:1.85">Score = K × (U − D) / (U + D + C)，U 为有效赞，D 为有效踩。有效总票数少于 {{ current.min_votes }} 时显示新稿，不触发精品 / 预警 / 锁定。</p>
        </div>
        <div class="admin-card">
          <div class="admin-card-title"><div><h2>创建新版本</h2><span>{{ canWrite ? '仅对有权限的管理员开放' : '当前管理员只读' }}</span></div></div>
          <div class="admin-form-grid">
            <div class="field"><label>K（刻度系数）</label><input v-model.number="form.k" class="input" type="number" step="0.1" :disabled="!canWrite"></div>
            <div class="field"><label>C（平滑常数）</label><input v-model.number="form.c" class="input" type="number" step="0.1" :disabled="!canWrite"></div>
            <div class="field"><label>精品阈值</label><input v-model.number="form.featuredThreshold" class="input" type="number" step="0.5" :disabled="!canWrite"></div>
            <div class="field"><label>预警阈值</label><input v-model.number="form.warningThreshold" class="input" type="number" step="0.5" :disabled="!canWrite"></div>
            <div class="field"><label>锁定阈值</label><input v-model.number="form.lockThreshold" class="input" type="number" step="0.5" :disabled="!canWrite"></div>
            <div class="field"><label>最低有效票数</label><input v-model.number="form.minVotes" class="input" type="number" step="1" :disabled="!canWrite"></div>
            <div class="field"><label>编辑窗口（小时）</label><input v-model.number="form.editWindowHours" class="input" type="number" step="1" :disabled="!canWrite"></div>
            <div class="field"><label>版本号（可选）</label><input v-model="form.version" class="input" placeholder="留空自动生成" :disabled="!canWrite"></div>
            <div class="field full"><label>变更说明</label><input v-model="form.changeNote" class="input" placeholder="例如：调整新稿门槛" :disabled="!canWrite"></div>
            <div class="field full"><label>变更原因</label><textarea v-model="form.changeReason" class="textarea" rows="2" placeholder="写入审计记录的原因" :disabled="!canWrite" /></div>
          </div>
          <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn btn--accent" type="button" :disabled="saving || !canWrite" @click="saveRule">{{ saving ? '保存中…' : '保存并生效' }}</button></div>
        </div>
      </div>
      <div class="admin-card" style="margin-top:18px">
        <div class="admin-card-title"><div><h2>规则历史</h2><span>最近的版本与变更</span></div></div>
        <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>版本</th><th>K / C</th><th>阈值</th><th>最低票数</th><th>修订说明</th><th>操作人</th><th>生效时间</th></tr></thead><tbody><tr v-for="r in data?.history || []" :key="r.id"><td><strong>{{ r.version }}</strong></td><td>{{ r.k }} / {{ r.c }}</td><td>精品 &gt; {{ r.featuredThreshold }} · 预警 &lt; {{ r.warningThreshold }} · 锁定 &lt; {{ r.lockThreshold }}</td><td>{{ r.minVotes }}</td><td>{{ r.changeNote || r.changeReason || '—' }}</td><td>{{ r.adminName || '系统' }}</td><td>{{ r.time }}</td></tr><tr v-if="!(data?.history || []).length"><td colspan="7" class="admin-empty">还没有规则版本。</td></tr></tbody></table></div>
      </div>
    </template>
  </div>
</template>
