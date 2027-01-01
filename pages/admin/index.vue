<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
const requestFetch = useRequestFetch()
const { data, error } = await useAsyncData('admin-dashboard', () => requestFetch<any>('/api/admin/dashboard'))
const kpis = computed(() => data.value?.kpis || {})
useHead({ title: '仪表盘 · 管理后台 · Super Nature' })
</script>

<template>
  <div class="admin-page">
    <header class="admin-header"><div><p class="admin-eyebrow">OVERVIEW</p><h1>仪表盘</h1><p class="admin-lead">今天需要处理的审核、工单和最近操作。</p></div><NuxtLink class="btn btn--accent" to="/admin/review">进入审核队列</NuxtLink></header>
    <div v-if="error" class="admin-card"><p class="muted">加载失败：{{ errorMessage(error) }}</p></div>
    <template v-else-if="data">
      <div class="admin-kpis">
        <div class="admin-kpi"><span>待审核</span><b>{{ kpis.queue }}</b><small>{{ kpis.overdue }} 篇超期</small></div>
        <div class="admin-kpi"><span>已发布文章</span><b>{{ kpis.published }}</b><small>当前状态为已发布</small></div>
        <div class="admin-kpi"><span>未处理举报</span><b>{{ kpis.reports }}</b><small>{{ kpis.appeals }} 条申诉待复核</small></div>
        <div class="admin-kpi"><span>用户</span><b>{{ kpis.users }}</b><small>{{ kpis.journals }} 期季刊</small></div>
      </div>
      <div class="admin-columns">
        <div class="admin-card">
          <div class="admin-card-title"><div><h2>待审核队列</h2><span>按提交时间排序，超期会标红</span></div><NuxtLink class="text-link" to="/admin/review">全部 <SnIcon name="arrow" /></NuxtLink></div>
          <div v-if="data.queue.length" class="admin-queue-list">
            <div v-for="a in data.queue" :key="a.id" class="admin-queue-row">
              <div><h3><NuxtLink :to="{ path: '/admin/articles', query: { id: a.id } }">{{ a.title }}</NuxtLink></h3><p>{{ a.author?.name }} · {{ a.zone }} 区 · {{ a.no }}</p></div>
              <div class="admin-queue-meta"><span :class="{ overdue: a.overdue }">已等待 {{ a.waitingDays }} 天 / SLA {{ a.slaDays }} 天</span><span v-if="!a.hasBody && !a.hasFile" class="badge badge--gold">缺正文</span></div>
            </div>
          </div>
          <p v-else class="admin-empty">当前没有待审核稿件。</p>
        </div>
        <div class="admin-card">
          <div class="admin-card-title"><div><h2>最近操作</h2><span>最近的审计记录</span></div><NuxtLink class="text-link" to="/admin/audit">全部 <SnIcon name="arrow" /></NuxtLink></div>
          <div v-if="data.recentAudit.length" class="admin-audit-list">
            <div v-for="l in data.recentAudit" :key="l.id" class="admin-audit-row"><div><strong>{{ l.action }}</strong><p>{{ l.actorName }} · {{ l.targetLabel || l.targetId || '' }}</p></div><span>{{ l.time }}</span></div>
          </div>
          <p v-else class="admin-empty">还没有审计记录。</p>
        </div>
      </div>
    </template>
  </div>
</template>
