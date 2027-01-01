<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const requestFetch = useRequestFetch()
const { data, error } = await useAsyncData('favorites', () => requestFetch<any>('/api/favorites'))
useHead({ title: '收藏夹 · Super Nature' })
</script>

<template>
  <section class="page-head" style="padding-bottom:22px">
    <div class="container"><p class="eyebrow">FAVORITES / 收藏夹</p><h1 class="page-title" style="font-size:clamp(30px,3vw,38px)">你收起来的那些设定。</h1><p class="lead">在文章页点击“收藏”，之后可以从这里快速回到它们。</p></div>
  </section>
  <div class="container">
    <div v-if="error" class="panel"><p class="muted">收藏加载失败：{{ errorMessage(error) }}</p></div>
    <div v-else-if="!(data?.items || []).length" class="panel empty" style="padding:38px;text-align:center"><h3>收藏夹还是空的</h3><p class="small muted" style="margin-top:8px">去文献库读一读，遇到想反复回看的设定就收藏起来。</p><NuxtLink class="btn btn--accent" to="/library" style="margin-top:16px">进入文献库</NuxtLink></div>
    <div v-else class="article-list"><SnArticleRow v-for="(a, i) in data.items" :key="a.id" :article="a" :index="i + 1" /></div>
  </div>
</template>
