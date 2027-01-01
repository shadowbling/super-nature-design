<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const auth = useAuth()
const route = useRoute()
const { toast } = useToast()
if (!auth.loaded.value) await auth.refresh()
const requestFetch = useRequestFetch()
const { data, error, refresh } = await useAsyncData('notifications', () => requestFetch<any>('/api/notifications'))
const items = computed(() => data.value?.items || [])
useHead({ title: '消息通知 · Super Nature' })
async function readAll() {
  try {
    const res: any = await $fetch('/api/notifications/read', { method: 'POST', body: { all: true } })
    items.value.forEach((n: any) => { n.unread = false })
    auth.unreadCount.value = Number(res.unreadCount) || 0
  } catch (e) { toast(errorMessage(e), 'error') }
}
async function open(n: any) {
  if (n.unread) {
    try {
      const res: any = await $fetch('/api/notifications/read', { method: 'POST', body: { id: n.id } })
      n.unread = false
      auth.unreadCount.value = Number(res.unreadCount) || 0
    } catch {}
  }
  if (!n.link) return
  const target = legacyToPath(String(n.link))
  if (/^https?:\/\//i.test(target)) { if (import.meta.client) window.location.href = target; return }
  await navigateTo(target)
}
</script>

<template>
  <section class="page-head" style="padding-bottom:20px">
    <div class="container">
      <p class="eyebrow">INBOX / 消息通知</p>
      <h1 class="page-title" style="font-size:clamp(30px,3vw,38px)">来自编辑部的回音。</h1>
      <p class="lead">投稿受理、审核结果、评论、评分、社区处理与系统通知都会汇总在这里。</p>
    </div>
  </section>
  <div class="container container-narrow">
    <div class="row-between" style="margin-bottom:14px"><span class="small muted">{{ auth.unreadCount.value }} 条未读 · 共 {{ items.length }} 条</span><button class="btn btn--ghost btn--sm" type="button" :disabled="!auth.unreadCount.value" @click="readAll">全部标为已读</button></div>
    <div v-if="error" class="panel"><p class="muted">消息加载失败：{{ errorMessage(error) }}</p></div>
    <div v-else-if="!items.length" class="panel empty" style="padding:38px;text-align:center"><h3>还没有消息</h3><p class="small muted" style="margin-top:8px">投稿、评论与系统通知会出现在这里。</p></div>
    <div v-else class="notification-list">
      <div v-for="n in items" :key="n.id" class="notification-card" :class="{ 'is-unread': n.unread }" role="button" tabindex="0" @click="open(n)" @keydown.enter="open(n)">
        <div class="row"><span class="badge badge--ink">{{ n.kind }}</span><span class="tiny muted">{{ n.from }} · {{ n.date }}</span><span v-if="n.unread" class="unread-dot">未读</span></div>
        <h3>{{ n.title }}</h3>
        <p>{{ n.body }}</p>
        <span v-if="n.link" class="text-link" style="margin-top:8px">查看相关内容 <SnIcon name="arrow" /></span>
      </div>
    </div>
  </div>
</template>
