<script setup lang="ts">
const route = useRoute()
const auth = useAuth()
const { toast } = useToast()
if (!auth.loaded.value) await auth.refresh()
const id = computed(() => String(route.params.id || ''))
const requestFetch = useRequestFetch()
const { data, error, pending } = await useAsyncData(
  () => 'article-' + id.value,
  () => requestFetch<any>(`/api/articles/${encodeURIComponent(id.value)}`),
  { watch: [id] }
)
const article = computed<any>(() => data.value?.article || null)
const rule = computed(() => data.value?.rule || { k: 12.5, c: 15, gold: 8, warn: -5, lock: -8, min: 5 })
const headings = computed(() => (article.value?.body || []).filter((b: any) => b?.t === 'h2').map((b: any, i: number) => ({ id: 'sec-' + (i + 1), text: b.x })))
const score = computed(() => Number(article.value?.score) || 0)
const votes = computed(() => (Number(article.value?.up) || 0) + (Number(article.value?.down) || 0))
const scoreBar = computed(() => Math.max(4, Math.min(100, ((score.value + Number(rule.value.k || 12.5)) / (2 * Number(rule.value.k || 12.5))) * 100)))
const voteHint = computed(() => votes.value < Number(rule.value.min || 5) ? `票数未满 ${rule.value.min}，当前分数仅作预览，不触发精品、预警或锁定。` : '')
const commentText = ref('')
const posting = ref(false)
const reportOpen = ref(false)
const reportForm = reactive({ reasonCode: '内容不当', reasonText: '' })
const viewed = new Set<string>()
useHead(() => ({
  title: article.value ? `${article.value.title} · Super Nature` : '文章 · Super Nature',
  meta: [{ name: 'description', content: article.value?.abstract || 'Super Nature 虚构设定文献库' }]
}))

async function trackView() {
  if (!import.meta.client) return
  const a = article.value
  if (!a?.id || viewed.has(a.id)) return
  viewed.add(a.id)
  try { await $fetch(`/api/articles/${encodeURIComponent(a.id)}/view`, { method: 'POST' }) } catch {}
}
onMounted(trackView)
watch(() => article.value?.id, trackView)

function toLogin() {
  return navigateTo({ path: '/login', query: { redirect: route.fullPath } })
}
async function vote(type: 'up' | 'down') {
  if (!auth.user.value) return toLogin()
  if (!article.value) return
  try {
    const res = await $fetch<any>(`/api/articles/${encodeURIComponent(article.value.id)}/react`, { method: 'POST', body: { type } })
    article.value.myReaction = res.me
    article.value.up = res.up; article.value.down = res.down; article.value.score = res.score
    article.value.qualityState = res.quality
    article.value.status = ({ featured: '精品', warning: '预警', locked: '锁定', normal: '正常', new: '新稿' } as any)[res.quality] || article.value.status
  } catch (e) { toast(errorMessage(e), 'error') }
}
async function toggleFavorite() {
  if (!auth.user.value) return toLogin()
  if (!article.value) return
  try {
    const res = await $fetch<any>(`/api/articles/${encodeURIComponent(article.value.id)}/favorite`, { method: 'POST' })
    article.value.favorited = res.saved
    toast(res.saved ? '已收藏' : '已取消收藏')
  } catch (e) { toast(errorMessage(e), 'error') }
}
async function withdraw() {
  if (!article.value || !window.confirm('确定撤回这篇文章吗？')) return
  try {
    await $fetch(`/api/articles/${encodeURIComponent(article.value.id)}`, { method: 'DELETE' })
    toast('文章已撤回')
    await navigateTo('/manuscripts')
  } catch (e) { toast(errorMessage(e), 'error') }
}
async function submitComment() {
  const text = commentText.value.trim()
  if (!text) return toast('请填写评论内容', 'warn')
  if (!auth.user.value) return toLogin()
  posting.value = true
  try {
    const res = await $fetch<any>(`/api/articles/${encodeURIComponent(article.value.id)}/comments`, { method: 'POST', body: { content: text } })
    data.value = { ...(data.value || {}), article: res.article, rule: rule.value }
    commentText.value = ''
    toast('评论已发布')
  } catch (e) { toast(errorMessage(e), 'error') } finally { posting.value = false }
}
async function reactComment(c: any, type: 'like' | 'dislike') {
  if (!auth.user.value) return toLogin()
  try {
    const res = await $fetch<any>(`/api/comments/${encodeURIComponent(c.id)}/react`, { method: 'POST', body: { type } })
    c.liked = res.liked; c.disliked = res.disliked; c.likes = res.likes; c.dislikes = res.dislikes
  } catch (e) { toast(errorMessage(e), 'error') }
}
async function deleteComment(c: any) {
  const replies = Array.isArray(c.replies) && c.replies.length ? `这条评论下的 ${c.replies.length} 条回复也会一并删除。` : ''
  if (!window.confirm(`确定删除这条评论吗？${replies}`)) return
  try {
    await $fetch(`/api/comments/${encodeURIComponent(c.id)}`, { method: 'DELETE' })
    const fresh: any = await $fetch(`/api/articles/${encodeURIComponent(article.value.id)}`)
    data.value = { ...(data.value || {}), article: fresh.article, rule: fresh.rule || rule.value }
    toast('评论已删除')
  } catch (e) { toast(errorMessage(e), 'error') }
}
async function copyCitation() {
  if (!article.value) return
  const a = article.value
  const text = `${a.author?.name || '佚名'}：${a.title}[J/OL]. Super Nature, ${a.date}. ${a.no}.`
  try {
    await navigator.clipboard.writeText(text)
    toast('引用格式已复制')
  } catch {
    window.prompt('复制引用格式', text)
  }
}
async function submitReport() {
  if (!article.value) return
  try {
    await $fetch('/api/reports', { method: 'POST', body: { targetType: 'article', targetId: article.value.id, ...reportForm } })
    reportOpen.value = false
    reportForm.reasonText = ''
    try { const session: any = await $fetch('/api/auth/session'); auth.unreadCount.value = Number(session?.unreadCount) || 0 } catch {}
    toast('举报已提交，站内回执已发送')
  } catch (e) { toast(errorMessage(e), 'error') }
}
function authorHref(author: any) { return `/users/${author?.owner || author?.id || ''}` }
</script>

<template>
  <div v-if="pending && !data" class="container" style="padding:80px 0"><p class="muted">正在加载…</p></div>
  <div v-else-if="error || !article" class="container" style="padding:80px 0">
    <div class="panel">
      <h2>文章不存在或暂不可见</h2>
      <p class="muted" style="margin-top:8px">它可能已被删除、尚未公开，或因评分锁定只对作者可见。{{ error ? ' ' + errorMessage(error) : '' }}</p>
      <NuxtLink class="btn" to="/library" style="margin-top:16px">返回文献库</NuxtLink>
    </div>
  </div>
  <template v-else>
    <div class="article-top">
      <div class="container">
        <span class="crumb">
          <NuxtLink to="/">首页</NuxtLink><span>/</span><NuxtLink to="/library">文献库</NuxtLink><span>/</span>
          <NuxtLink :to="{ path: '/library', query: { zone: article.zone } }">{{ article.zoneInfo?.key || article.zone }} 区 · {{ article.zoneInfo?.name }}</NuxtLink><span>/</span><span class="cur">{{ article.no }}</span>
        </span>
      </div>
    </div>
    <div class="container article-layout">
      <aside class="article-toc">
        <h4>目录 / CONTENTS</h4>
        <div id="toc">
          <template v-if="headings.length"><a v-for="h in headings" :key="h.id" :href="'#' + h.id">{{ h.text }}</a></template>
          <span v-else class="tiny muted">暂无正文目录</span>
        </div>
        <div class="toc-progress">阅读进度</div>
      </aside>

      <div class="article-center">
        <article class="article-paper">
          <div class="article-paper__kicker">
            <SnZoneTag :zone="article.zone" />
            <NuxtLink v-if="article.journal" class="badge badge--gold" :to="article.journalId ? `/journals/${article.journalId}` : '/journals'">{{ article.journalTheme || article.journal }}</NuxtLink>
            <span class="status" :class="{ 'status--gold': article.qualityState === 'featured', 'status--warn': article.qualityState === 'warning' || article.qualityState === 'locked' }">{{ article.status }}</span>
            <span class="tiny muted">v{{ article.revision?.versionNo || 1 }}</span>
          </div>
          <h1>{{ article.title }}</h1>
          <p v-if="article.subtitle" class="article-subtitle">{{ article.subtitle }}</p>
          <div class="article-byline">
            <SnAvatar :name="article.author?.name" :color="article.author?.color" size="lg" />
            <div class="who">
              <strong><NuxtLink :to="authorHref(article.author)">{{ article.author?.name }}</NuxtLink></strong>
              <span>{{ article.author?.kind === 'virtual' ? '虚拟身份' : '本尊身份' }} · {{ displayDate(article.date) }} 投稿</span>
            </div>
            <div class="meta"><span>{{ article.views }} 阅读</span><span>{{ article.comments }} 评论</span><span>{{ article.up }} 赞 · {{ article.down }} 踩</span></div>
          </div>
          <div v-if="(article.coauthors || []).length" class="article-coauthors" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px">
            <span class="tiny muted">联合投稿</span>
            <template v-for="(c, i) in article.coauthors" :key="c.id"><span v-if="i" class="tiny dim">·</span><NuxtLink class="text-link" :to="`/users/${c.owner || c.id}`">{{ c.name }}</NuxtLink></template>
          </div>
          <div class="article-abstract"><h4>摘要 / ABSTRACT</h4><p>{{ article.abstract }}</p></div>
          <div class="article-keywords"><span>关键词 / KEYWORDS</span><div><NuxtLink v-for="t in article.tags" :key="t" class="tag" :to="{ path: '/library', query: { tag: t } }">{{ t }}</NuxtLink></div></div>
          <SnArticleBody v-if="article.hasBody" :blocks="article.body || []" />
          <div v-else class="notice">该文章尚未提供正文内容，目前仅显示摘要。</div>

          <div class="article-actions">
            <template v-if="article.isOwner">
              <NuxtLink class="btn btn--ghost" :to="{ path: '/publish', query: { id: article.id } }"><SnIcon name="edit" />修改并重新送审</NuxtLink>
              <button class="btn btn--ghost" type="button" @click="withdraw"><SnIcon name="trash" />撤回文章</button>
              <a v-if="article.download && article.sourceFileId" class="btn btn--ghost" :href="`/api/files/${article.sourceFileId}/raw?download=1`"><SnIcon name="download" />下载源文件</a>
              <span class="grow" />
            </template>
            <template v-else>
              <button class="btn btn--ghost" :class="{ 'is-on': article.myReaction === 'up' }" type="button" title="点赞计为一张有效票" @click="vote('up')"><SnIcon name="heart" /> 赞（投票） {{ article.up }}</button>
              <button class="btn btn--ghost" :class="{ 'is-on': article.myReaction === 'down' }" type="button" title="点踩计为一张有效票" @click="vote('down')"><SnIcon name="arrowDown" /> 踩（投票） {{ article.down }}</button>
              <button class="btn btn--ghost" :class="{ 'is-on': article.favorited }" type="button" @click="toggleFavorite"><SnIcon name="bookmark" />{{ article.favorited ? '已收藏' : '收藏' }}</button>
              <a v-if="article.download && article.sourceFileId" class="btn btn--ghost" :href="`/api/files/${article.sourceFileId}/raw?download=1`"><SnIcon name="download" />下载源文件</a>
              <NuxtLink class="btn btn--ghost" :to="{ path: '/publish', query: { target: article.no, mode: 'debate' } }"><SnIcon name="flag" />发起论战</NuxtLink>
              <button class="btn btn--quiet" type="button" @click="reportOpen = true"><SnIcon name="flag" />举报</button>
            </template>
            <div v-if="!article.isOwner" class="tiny muted" style="flex-basis:100%;margin-top:4px;line-height:1.8">
              赞与踩都计为有效票，参与评分与质量状态判定。{{ voteHint }} <NuxtLink class="text-link" to="/about#scoring">查看评分规则 <SnIcon name="arrow" /></NuxtLink>
            </div>
          </div>

          <div class="article-foot">
            <div class="license">本文为原创设定文献，首发于 Super Nature，采用“署名—非商业性使用—相同方式共享”协议。{{ article.download && article.sourceFileId ? '作者已允许下载源文件。' : '作者未开放源文件下载。' }} 转载须标注文章编号与原文链接。</div>
            <div class="cite-row"><span class="small muted">引用格式已按 GB/T 7714 风格生成</span><button class="btn btn--ghost btn--sm" type="button" @click="copyCitation">复制引用格式</button></div>
          </div>
        </article>

        <section id="comments" class="comment-section">
          <div class="section-head">
            <div><p class="eyebrow">DISCUSSION</p><h2>评论 <span class="small muted" style="font-family:var(--sans);font-weight:400">{{ article.comments || 0 }} 条</span></h2></div>
            <span class="small muted">按时间排序</span>
          </div>
          <div v-if="auth.user.value" class="comment-form">
            <SnAvatar :name="auth.user.value.name" :color="auth.user.value.color" />
            <div style="flex:1">
              <textarea v-model="commentText" class="textarea" placeholder="写下你的看法。引用他人观点时，请标注文章编号。" />
              <div class="cf-foot"><span class="tiny muted">请友善讨论；不适宜发布的词语会被自动拦截。引用他人观点时，请标注文章编号。</span><button class="btn btn--sm" type="button" :disabled="posting" @click="submitComment">{{ posting ? '发布中…' : '发表评论' }}</button></div>
            </div>
          </div>
          <div v-else class="notice" style="margin-bottom:16px"><NuxtLink class="text-link" :to="{ path: '/login', query: { redirect: route.fullPath } }">登录</NuxtLink> 后可以发表评论、参与评分与收藏。</div>
          <div class="comment-list">
            <template v-for="c in (article.commentThreads || [])" :key="c.id">
              <div class="comment">
                <SnAvatar :name="c.name" :color="c.color" />
                <div class="comment__body">
                  <div class="comment__head"><strong>{{ c.name }}</strong><span class="m">{{ c.time }}</span></div>
                  <p class="comment__text">{{ c.text }}</p>
                  <div class="comment__acts">
                    <button type="button" :class="{ 'is-on': c.liked }" @click="reactComment(c, 'like')">赞 {{ c.likes }}</button>
                    <button type="button" :class="{ 'is-on': c.disliked }" @click="reactComment(c, 'dislike')">踩 {{ c.dislikes }}</button>
                    <button v-if="c.canDelete" type="button" @click="deleteComment(c)">删除</button>
                  </div>
                  <div v-for="r in (c.replies || [])" :key="r.id" class="comment comment--reply">
                    <SnAvatar :name="r.name" :color="r.color" size="sm" />
                    <div class="comment__body">
                      <div class="comment__head"><strong>{{ r.name }}</strong><span class="m">{{ r.time }}</span></div>
                      <p class="comment__text">{{ r.text }}</p>
                      <div class="comment__acts">
                        <button type="button" :class="{ 'is-on': r.liked }" @click="reactComment(r, 'like')">赞 {{ r.likes }}</button>
                        <button type="button" :class="{ 'is-on': r.disliked }" @click="reactComment(r, 'dislike')">踩 {{ r.dislikes }}</button>
                        <button v-if="r.canDelete" type="button" @click="deleteComment(r)">删除</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </template>
            <p v-if="!(article.commentThreads || []).length" class="small muted">还没有评论，来说第一句。</p>
          </div>
        </section>
      </div>

      <aside class="article-side">
        <div class="panel">
          <h4>评分 / SCORE</h4>
          <div class="score-box" style="padding:14px;gap:14px">
            <div class="score-box__num" style="font-size:38px">{{ formatScore(score) }}</div>
            <div class="score-box__meta">
              <div>{{ article.status }} · 有效票 {{ votes }}</div>
              <div class="score-box__bar"><span :style="{ width: scoreBar + '%' }" /></div>
              <div>K={{ rule.k }} · C={{ rule.c }}</div>
            </div>
          </div>
          <dl class="data-list" style="margin-top:12px">
            <div class="data-row"><dt>有效赞</dt><dd>{{ article.up }}</dd></div>
            <div class="data-row"><dt>有效踩</dt><dd>{{ article.down }}</dd></div>
            <div class="data-row"><dt>总票数</dt><dd>{{ votes }}</dd></div>
            <div class="data-row"><dt>状态</dt><dd>{{ article.status }}</dd></div>
          </dl>
          <p v-if="voteHint" class="tiny muted" style="line-height:1.7;margin:8px 0 0">{{ voteHint }}</p>
          <NuxtLink class="text-link" style="margin-top:10px" to="/about#scoring">评分细则 <SnIcon name="arrow" /></NuxtLink>
        </div>
        <div v-if="article.journal" class="panel">
          <h4>收录于</h4>
          <p class="serif" style="font-size:16px;line-height:1.5;margin-bottom:8px">{{ article.journal }}</p>
          <p class="small muted" style="line-height:1.7;margin-bottom:10px">{{ article.journalTheme }}</p>
          <NuxtLink class="text-link" :to="article.journalId ? `/journals/${article.journalId}` : '/journals'">查看目录 <SnIcon name="arrow" /></NuxtLink>
        </div>
        <div class="panel">
          <h4>关系 / RELATIONS</h4>
          <template v-if="(article.citedRefs || []).length">
            <div class="tiny muted" style="margin-bottom:6px">引用</div>
            <div v-for="r in article.citedRefs" :key="r.id || r.no" class="relation-item">
              <NuxtLink class="text-link" :to="r.id ? `/articles/${r.id}` : { path: '/library', query: { no: r.no } }">{{ r.title || r.no }}</NuxtLink>
              <span v-if="r.version" class="version-badge">v{{ r.version }}</span>
            </div>
          </template>
          <p v-else class="small muted">本文暂未引用站内文章。</p>
          <template v-if="(article.citedByRefs || []).length">
            <div class="tiny muted" style="margin:12px 0 6px">被引用</div>
            <div v-for="r in article.citedByRefs" :key="r.id" class="relation-item">
              <NuxtLink class="text-link" :to="`/articles/${r.id}`">{{ r.title || r.no }}</NuxtLink>
            </div>
          </template>
          <p v-else class="small muted" style="margin-top:8px">暂无文章引用本文。</p>
        </div>
        <div v-if="(article.revisions || []).length > 1" class="panel">
          <h4>修订记录 / VERSIONS</h4>
          <div v-for="r in article.revisions" :key="r.version" class="revision-item">
            <span class="version-badge">v{{ r.version }}</span>
            <div><strong>{{ r.changeNote || r.title }}</strong><div class="tiny muted">{{ displayDate(r.createdAt) }}<template v-if="r.editor"> · {{ r.editor }}</template></div></div>
          </div>
        </div>
        <div class="panel">
          <h4>作者</h4>
          <div class="row" style="gap:10px">
            <SnAvatar :name="article.author?.name" :color="article.author?.color" />
            <div><strong style="font-size:11px">{{ article.author?.name }}</strong><div class="tiny muted">{{ article.author?.kind === 'virtual' ? '虚拟身份' : '本尊身份' }}</div></div>
          </div>
          <NuxtLink class="text-link" style="margin-top:10px" :to="authorHref(article.author)">查看作者主页 <SnIcon name="arrow" /></NuxtLink>
        </div>
        <div v-if="!article.isOwner" class="notice">本文属于 {{ article.zone }} 区。{{ article.zone === 'A' ? 'A 区只接受本尊身份投稿，审核标准较严。' : article.zone === 'D' ? '论战文章须与目标文章的作者身份类别一致。' : '如发现分区不符，可通过举报告知编辑。' }}</div>
      </aside>
    </div>
  </template>

  <SnModal :open="reportOpen" title="举报文章" @close="reportOpen = false">
    <p class="m-sub">请说明问题，编辑部会在核对后处理。</p>
    <div class="field"><label>举报类型</label><select v-model="reportForm.reasonCode" class="select"><option>内容不当</option><option>抄袭或侵权</option><option>分区不符</option><option>其他</option></select></div>
    <div class="field"><label>补充说明</label><textarea v-model="reportForm.reasonText" class="textarea" placeholder="请描述具体问题" /></div>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn btn--ghost" type="button" @click="reportOpen = false">取消</button><button class="btn btn--accent" type="button" @click="submitReport">提交举报</button></div>
  </SnModal>
</template>
