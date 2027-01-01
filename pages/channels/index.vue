<script setup lang="ts">
const requestFetch = useRequestFetch()
const { data, error } = await useAsyncData('channels', () => requestFetch<any>('/api/posts'))
const items = computed<any[]>(() => data.value?.items || [])
useHead({ title: '频道 · Super Nature' })
</script>

<template>
  <section class="page-head" style="padding-bottom:22px">
    <div class="container"><p class="eyebrow">CHANNEL / 频道</p><h1 class="page-title" style="font-size:clamp(30px,3vw,38px)">篇幅太小，就先在这里聊聊。</h1><p class="lead">吐槽、求助、灵感、失败设定，或者一句还没想清楚的暴论。频道保存的是更轻、更即时的讨论。</p></div>
  </section>
  <div class="container container-narrow">
    <div v-if="error" class="panel"><p class="muted">频道加载失败：{{ errorMessage(error) }}</p></div>
    <div v-else-if="!items.length" class="panel empty" style="padding:36px;text-align:center"><h3>频道还没有帖子</h3></div>
    <div v-else class="channel-list">
      <NuxtLink v-for="p in items" :key="p.id" class="panel channel-card" :to="`/channels/${p.id}`">
        <div class="row-between"><div class="row"><span v-if="p.pinned" class="badge badge--gold">置顶</span><span class="badge badge--ink">{{ p.locked ? '已锁定' : '讨论' }}</span></div><span class="tiny muted">{{ p.date }}</span></div>
        <h2>{{ p.title }}</h2>
        <p class="channel-card__excerpt">{{ p.excerpt || '点击查看帖子内容' }}</p>
        <div class="row-between"><div class="row"><SnAvatar :name="p.author?.name" :color="p.author?.color" size="sm" /><span class="small">{{ p.author?.name }}</span><span class="tiny muted">{{ p.author?.kind === 'virtual' ? '虚拟身份' : '本尊' }}</span></div><div class="row tiny muted"><span>{{ p.views }} 浏览</span><span>{{ p.likes }} 赞</span><span>{{ p.comments }} 回复</span></div></div>
      </NuxtLink>
    </div>
  </div>
</template>
