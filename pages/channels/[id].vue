<script setup lang="ts">
const route = useRoute()
const auth = useAuth()
const { toast } = useToast()
if (!auth.loaded.value) await auth.refresh()
const id = computed(() => String(route.params.id || ''))
const requestFetch = useRequestFetch()
const { data, error, refresh } = await useAsyncData(() => 'post-' + id.value, () => requestFetch<any>(`/api/posts/${encodeURIComponent(id.value)}`), { watch: [id] })
const post = computed<any>(() => data.value?.post || null)
const comments = computed<any[]>(() => data.value?.comments || [])
const commentText = ref('')
const posting = ref(false)
useHead(() => ({ title: post.value ? `${post.value.title} · 频道` : '频道 · Super Nature' }))
async function submitComment() {
  if (!commentText.value.trim()) return toast('请填写评论内容', 'warn')
  if (!auth.user.value) return navigateTo({ path: '/login', query: { redirect: route.fullPath } })
  posting.value = true
  try {
    await $fetch(`/api/posts/${encodeURIComponent(id.value)}/comments`, { method: 'POST', body: { content: commentText.value.trim() } })
    commentText.value = ''; await refresh(); toast('回复已发布')
  } catch (e) { toast(errorMessage(e), 'error') } finally { posting.value = false }
}
async function deleteReply(c: any) {
  if (!window.confirm('确定删除这条回复吗？')) return
  try {
    await $fetch(`/api/comments/${encodeURIComponent(c.id)}`, { method: 'DELETE' })
    await refresh()
    toast('回复已删除')
  } catch (e) { toast(errorMessage(e), 'error') }
}
</script>

<template>
  <div v-if="error || !post" class="container section"><div class="panel"><h2>帖子不存在</h2><p class="muted" style="margin-top:8px">这个帖子可能已被删除或隐藏。</p><NuxtLink class="btn" to="/channels" style="margin-top:16px">返回频道</NuxtLink></div></div>
  <div v-else class="container container-narrow channel-detail">
    <div class="article-top"><div class="container"><span class="crumb"><NuxtLink to="/">首页</NuxtLink><span>/</span><NuxtLink to="/channels">频道</NuxtLink><span>/</span><span class="cur">帖子</span></span></div></div>
    <article class="panel channel-post">
      <div class="row-between"><div class="row"><span class="badge badge--ink">频道讨论</span><span v-if="post.locked" class="badge badge--gold">已锁定</span></div><span class="tiny muted">{{ post.date }}</span></div>
      <h1>{{ post.title }}</h1>
      <div class="article-byline" style="border-bottom:0;padding-bottom:0;margin-bottom:18px"><SnAvatar :name="post.author?.name" :color="post.author?.color" /><div class="who"><strong>{{ post.author?.name }}</strong><span>{{ post.author?.kind === 'virtual' ? '虚拟身份' : '本尊身份' }}</span></div><div class="meta"><span>{{ post.views }} 浏览</span><span>{{ post.likes }} 赞</span><span>{{ post.comments }} 回复</span></div></div>
      <SnArticleBody v-if="post.content?.length" :blocks="post.content" />
      <div v-else class="notice">这个帖子没有正文内容。</div>
      <div v-if="post.linked" class="notice" style="margin-top:18px">关联文章：<NuxtLink class="text-link" :to="`/articles/${post.linked}`">查看关联文献 <SnIcon name="arrow" /></NuxtLink></div>
    </article>
    <section class="comment-section">
      <div class="section-head"><div><p class="eyebrow">DISCUSSION</p><h2>回复 <span class="small muted" style="font-family:var(--sans);font-weight:400">{{ comments.length }} 条</span></h2></div></div>
      <div v-if="auth.user.value" class="comment-form"><SnAvatar :name="auth.user.value.name" :color="auth.user.value.color" /><div style="flex:1"><textarea v-model="commentText" class="textarea" placeholder="写下你的回复…" /><div class="cf-foot"><span class="tiny muted">请友善讨论；不适宜发布的词语会被自动拦截。</span><button class="btn btn--sm" type="button" :disabled="posting" @click="submitComment">{{ posting ? '发布中…' : '发表回复' }}</button></div></div></div>
      <div v-else class="notice" style="margin-bottom:16px"><NuxtLink class="text-link" :to="{ path: '/login', query: { redirect: route.fullPath } }">登录</NuxtLink> 后可以回复。</div>
      <div class="comment-list">
        <template v-for="c in comments" :key="c.id">
          <div class="comment"><SnAvatar :name="c.name" :color="c.color" /><div class="comment__body"><div class="comment__head"><strong>{{ c.name }}</strong><span class="m">{{ c.time }}</span></div><p class="comment__text">{{ c.text }}</p><div class="comment__acts"><span>赞 {{ c.likes }}</span><span>踩 {{ c.dislikes }}</span><button v-if="c.canDelete" type="button" @click="deleteReply(c)">删除</button></div></div></div>
        </template>
        <p v-if="!comments.length" class="small muted">还没有回复。</p>
      </div>
    </section>
  </div>
</template>
