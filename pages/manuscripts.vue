<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const route = useRoute()
const auth = useAuth()
const { toast } = useToast()
if (!auth.loaded.value) await auth.refresh()
const requestFetch = useRequestFetch()
const { data, error, refresh } = await useAsyncData('manuscripts', () => requestFetch<any>('/api/manuscripts'))
const items = computed<any[]>(() => data.value?.items || [])
const tabs = [
  { key: 'all', label: '全部' }, { key: 'pending', label: '待审核' }, { key: 'rejected', label: '已退回' },
  { key: 'published', label: '已发布' }, { key: 'other', label: '已撤回 / 已下架' }
]
const tab = ref('all')
const countOf = (key: string) => key === 'all' ? items.value.length : key === 'other' ? items.value.filter((a) => !['pending','rejected','published'].includes(a.statusKey)).length : items.value.filter((a) => a.statusKey === key).length
const filtered = computed(() => tab.value === 'all' ? items.value : tab.value === 'other' ? items.value.filter((a) => !['pending','rejected','published'].includes(a.statusKey)) : items.value.filter((a) => a.statusKey === tab.value))
const selected = computed(() => String(route.query.id || ''))
useHead({ title: '我的稿件 · Super Nature' })
async function withdraw(a: any) {
  if (!window.confirm(`确定撤回《${a.title}》吗？`)) return
  try {
    await $fetch(`/api/articles/${encodeURIComponent(a.id)}`, { method: 'DELETE' })
    toast('文章已撤回')
    await refresh()
  } catch (e) { toast(errorMessage(e), 'error') }
}
onMounted(() => {
  if (selected.value) {
    document.getElementById('manuscript-' + selected.value)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
})
</script>

<template>
  <section class="page-head" style="padding-bottom:24px">
    <div class="container">
      <p class="eyebrow">AUTHOR DESK / 我的稿件</p>
      <h1 class="page-title" style="font-size:clamp(30px,3vw,38px)">从投稿到发表，都在这里追踪。</h1>
      <p class="lead">查看审核状态、编辑意见、退回原因，并直接修改重投。待审核稿件在通过前不会公开展示。</p>
      <div class="head-row" style="margin-top:18px"><div class="row"><NuxtLink class="btn btn--accent" to="/publish"><SnIcon name="plus" />新建投稿</NuxtLink><NuxtLink class="btn btn--ghost" to="/notifications"><SnIcon name="bell" />审核通知</NuxtLink></div></div>
    </div>
  </section>
  <div class="container">
    <div class="manuscript-summary">
      <button v-for="t in tabs" :key="t.key" type="button" class="manuscript-tab" :class="{ 'is-active': tab === t.key }" @click="tab = t.key">{{ t.label }} <span>{{ countOf(t.key) }}</span></button>
    </div>
    <div v-if="error" class="panel" style="margin-top:18px"><p class="muted">稿件加载失败：{{ errorMessage(error) }}</p></div>
    <template v-else>
      <div v-if="!filtered.length" class="panel empty" style="padding:42px;text-align:center">
        <h3>{{ tab === 'all' ? '还没有投稿' : '这个分类下暂时没有稿件' }}</h3>
        <p class="small muted" style="margin-top:8px">{{ tab === 'all' ? '从第一篇文章开始，把一个设定写进可以引用的档案。' : '切换分类查看，或新建一篇投稿。' }}</p>
        <NuxtLink v-if="tab === 'all'" class="btn btn--accent" to="/publish" style="margin-top:16px">开始投稿</NuxtLink>
      </div>
      <div v-else class="manuscript-list">
        <article v-for="a in filtered" :id="'manuscript-' + a.id" :key="a.id" class="manuscript-card" :class="{ 'is-highlight': selected === a.id }">
          <div class="manuscript-card__head">
            <div class="row"><SnZoneTag :zone="a.zone" /><span :class="['badge', statusBadgeClass(a.statusKey, a.qualityState)]">{{ a.status }}</span><span class="tiny muted">{{ a.no }} · v{{ a.revision?.versionNo || 1 }}</span></div>
            <span class="tiny muted">{{ displayDateTime(a.updatedAt || a.createdAt) }} 更新</span>
          </div>
          <h2><NuxtLink :to="`/articles/${a.id}`">{{ a.title }}</NuxtLink></h2>
          <p class="manuscript-card__abs">{{ a.abstract }}</p>
          <div v-if="a.reviewNote" class="manuscript-note"><strong>审核意见</strong><p>{{ a.reviewNote }}</p></div>
          <div class="row-between manuscript-card__foot">
            <div class="row"><span class="tiny muted">{{ a.author?.name }} · {{ displayDate(a.date) }} 投稿</span><span v-if="!a.hasBody && !a.hasFile" class="tiny" style="color:var(--danger)">缺少正文内容 / 文件</span></div>
            <div class="row">
              <NuxtLink class="btn btn--ghost btn--sm" :to="`/articles/${a.id}`">查看</NuxtLink>
              <NuxtLink class="btn btn--ghost btn--sm" :to="{ path: '/publish', query: { id: a.id } }"><SnIcon name="edit" />修改</NuxtLink>
              <button v-if="['pending','published'].includes(a.statusKey)" class="btn btn--quiet btn--sm" type="button" @click="withdraw(a)">撤回</button>
            </div>
          </div>
        </article>
      </div>
    </template>
  </div>
</template>
