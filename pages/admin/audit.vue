<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
const requestFetch = useRequestFetch()
const q = ref('')
const page = ref(1)
const { data, error, refresh } = await useAsyncData('admin-audit', () => requestFetch<any>('/api/admin/audit', { query: { q: q.value, page: page.value, limit: 30 } }))
function search() { page.value = 1; refresh() }
function goPage(next: number) { page.value = next; refresh() }
function pretty(value: any) {
  if (value == null || value === '') return ''
  try { return JSON.stringify(typeof value === 'string' ? JSON.parse(value) : value, null, 2) } catch { return String(value) }
}
useHead({ title: '审计日志 · 管理后台 · Super Nature' })
</script>

<template>
  <div class="admin-page">
    <header class="admin-header"><div><p class="admin-eyebrow">AUDIT</p><h1>审计日志</h1><p class="admin-lead">所有后台关键操作都记录操作人、目标、前后变化与操作说明；原始 JSON 只在展开时查看。</p></div></header>
    <div class="admin-filter-bar"><input v-model="q" class="input" placeholder="搜索动作、目标或操作人" @keydown.enter.prevent="search"><button class="btn" type="button" @click="search">搜索</button><span class="small muted">{{ data?.total || 0 }} 条记录</span></div>
    <div v-if="error" class="admin-card"><p class="muted">加载失败：{{ errorMessage(error) }}</p></div>
    <div v-else class="admin-audit-page">
      <div v-for="l in data?.items || []" :key="l.id" class="admin-card admin-audit-entry">
        <div class="admin-audit-entry__head"><div class="row"><strong>{{ l.action }}</strong><span class="badge badge--ink">{{ l.targetType || '系统' }}</span></div><span class="tiny muted">{{ l.time }}</span></div>
        <div class="admin-audit-entry__meta"><span>{{ l.actorName }}<template v-if="l.actorRole"> · {{ l.actorRole }}</template></span><span>目标：{{ l.targetLabel || l.targetId || '—' }}</span><span v-if="l.ip">IP：{{ l.ip }}</span></div>
        <p v-if="l.basis" class="admin-audit-entry__basis">说明：{{ l.basis }}</p>
        <details v-if="l.before || l.after" class="admin-raw-json"><summary>原始 JSON</summary><div class="admin-raw-grid"><div v-if="l.before"><h4>变更前</h4><pre>{{ pretty(l.before) }}</pre></div><div v-if="l.after"><h4>变更后</h4><pre>{{ pretty(l.after) }}</pre></div></div></details>
      </div>
      <div v-if="!(data?.items || []).length" class="admin-card admin-empty">没有符合条件的审计记录。</div>
    </div>
    <SnPagination v-if="data" :total="data.total" :page="data.page" :pages="data.pages" @change="goPage" />
  </div>
</template>
