<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const { toast } = useToast()
const zones = [
  { key: 'A', name: '研究论文' }, { key: 'B', name: '评论与争鸣' }, { key: 'C', name: '设定档案' },
  { key: 'D', name: '论战与回应' }, { key: 'E', name: '衍生创作' }
]
function one(value: any) { return Array.isArray(value) ? value[0] : (value ?? '') }
function fromRoute() {
  const q: any = route.query
  return {
    q: String(one(q.q) || ''), type: String(one(q.type) || 'all'), zone: String(one(q.zone) || 'all'),
    tag: String(one(q.tag) || ''), author: String(one(q.author) || ''), no: String(one(q.no) || ''),
    quality: String(one(q.quality) || 'all'), sort: String(one(q.sort) || (one(q.q) ? 'relevance' : 'date')),
    page: Math.max(1, Number(one(q.page) || 1) || 1)
  }
}
const filters = reactive(fromRoute())
watch(() => route.query, () => Object.assign(filters, fromRoute()))
const apiQuery = computed(() => {
  const out: any = { page: filters.page, limit: 12, sort: filters.sort }
  for (const key of ['q', 'type', 'zone', 'tag', 'author', 'no', 'quality']) {
    const value = String((filters as any)[key] || '').trim()
    if (value && value !== 'all') out[key] = value
  }
  return out
})
const { data, pending, error } = await useFetch<any>('/api/articles', { query: apiQuery, watch: [apiQuery] })

function cleanQuery() {
  const q: any = { sort: filters.sort }
  for (const key of ['q', 'type', 'zone', 'tag', 'author', 'no', 'quality']) {
    const value = String((filters as any)[key] || '').trim()
    if (value && value !== 'all') q[key] = value
  }
  if (filters.page > 1) q.page = String(filters.page)
  return q
}
async function apply(page = 1) {
  filters.page = page
  await router.push({ path: '/library', query: cleanQuery() })
}
function reset() {
  Object.assign(filters, { q: '', type: 'all', zone: 'all', tag: '', author: '', no: '', quality: 'all', sort: 'date', page: 1 })
  router.push({ path: '/library' })
}
function submitSearch() { filters.page = 1; apply(1) }
function changePage(page: number) { apply(page); if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' }) }
const title = computed(() => (filters.q ? `检索：${filters.q}` : '文献库') + ' · Super Nature')
useHead({ title, meta: [{ name: 'description', content: 'Super Nature 文献库：按分区、题材、作者、编号和评分检索虚构设定、研究论文与评论。' }] })
</script>

<template>
  <section class="page-head" style="padding-bottom:24px">
    <div class="container">
      <p class="eyebrow">LIBRARY / 文献库</p>
      <h1 class="page-title" style="font-size:clamp(30px,3vw,38px);margin-bottom:12px">{{ filters.q ? '检索结果' : '全部文献，按你的方式读。' }}</h1>
      <p class="lead">五个分区分别对应不同的写作伦理与审核标准。支持标题、作者、文章编号、分区、关键词、评分与多重条件组合检索。</p>
      <form class="search-bar-lg" role="search" style="margin-top:20px" @submit.prevent="submitSearch">
        <select v-model="filters.type" aria-label="检索类型">
          <option value="all">全部字段</option><option value="title">标题</option><option value="author">作者</option>
          <option value="no">文章编号</option><option value="keyword">关键词</option>
        </select>
        <input v-model="filters.q" placeholder="搜标题、作者、编号或关键词…" aria-label="搜索关键词">
        <button type="submit">检索</button>
      </form>
      <div class="hot-keywords" style="margin-top:10px">
        <span>当前筛选</span>
        <span>{{ data?.total || 0 }} 篇文献</span>
        <button v-if="filters.q || filters.zone !== 'all' || filters.tag || filters.author || filters.no || filters.quality !== 'all'" type="button" class="text-link" style="background:none;border:0;padding:0" @click="reset">清除筛选</button>
      </div>
    </div>
  </section>

  <div class="container search-layout">
    <aside class="filter-side">
      <div class="filter-group">
        <h4>分区</h4>
        <div class="filter-options">
          <button v-for="zone in zones" :key="zone.key" type="button" class="filter-option" :class="{ 'is-active': filters.zone === zone.key }" @click="filters.zone = filters.zone === zone.key ? 'all' : zone.key; apply(1)">{{ zone.key }} · {{ zone.name }}</button>
          <button v-if="filters.zone !== 'all'" type="button" class="filter-option" @click="filters.zone = 'all'; apply(1)">全部分区</button>
        </div>
      </div>
      <div class="filter-group">
        <h4>评分</h4>
        <div class="filter-options">
          <button v-for="item in [['all','全部'],['featured','精品'],['normal','正常'],['warning','预警'],['locked','锁定'],['new','新稿']]" :key="item[0]" type="button" class="filter-option" :class="{ 'is-active': filters.quality === item[0] }" @click="filters.quality = item[0]; apply(1)">{{ item[1] }}</button>
        </div>
      </div>
      <div class="filter-group">
        <h4>关键词 / 作者 / 编号</h4>
        <div class="stack">
          <input v-model="filters.tag" class="input" placeholder="关键词（精确）" @keydown.enter.prevent="apply(1)">
          <input v-model="filters.author" class="input" placeholder="作者昵称或账号" @keydown.enter.prevent="apply(1)">
          <input v-model="filters.no" class="input" placeholder="如 SN-C-20261213-1N9S" @keydown.enter.prevent="apply(1)">
          <button class="btn btn--sm" type="button" @click="apply(1)">应用筛选</button>
        </div>
      </div>
      <div class="filter-note"><b>说明</b> 只有已发布且未被锁定的文章会出现在公开文献库中；作者在“我的稿件”中仍可查看自己的待审核和已退回稿件。</div>
    </aside>
    <div>
      <div class="result-head">
        <div class="count">{{ data?.total || 0 }} <small>篇文献</small><span v-if="pending" class="small muted" style="margin-left:10px">正在加载…</span></div>
        <div class="result-tools">
          <span class="tiny muted">排序</span>
          <select v-model="filters.sort" class="select" @change="apply(1)">
            <option value="relevance">相关性</option><option value="date">最新发布</option><option value="score">评分最高</option>
            <option value="views">阅读最多</option><option value="likes">点赞最多</option>
          </select>
        </div>
      </div>
      <p v-if="filters.q" class="small muted" style="margin-top:12px">“{{ filters.q }}” 的检索结果</p>
      <div v-if="error" class="panel" style="margin-top:16px"><p class="muted">文献加载失败：{{ errorMessage(error) }}</p></div>
      <div v-else class="article-list" style="margin-top:16px">
        <SnArticleRow v-for="(a, i) in (data?.items || [])" :key="a.id" :article="a" :index="((filters.page - 1) * 12) + i + 1" />
        <div v-if="!pending && !(data?.items || []).length" class="empty panel" style="padding:36px;text-align:center"><h3>没有找到相关文献</h3><p class="small muted" style="margin-top:8px">换一个关键词，或减少筛选条件。</p></div>
      </div>
      <SnPagination v-if="data" :total="data.total" :page="data.page" :pages="data.pages" @change="changePage" />
    </div>
  </div>
</template>
