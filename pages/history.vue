<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const { toast } = useToast()
const requestFetch = useRequestFetch()
const { data, error, refresh } = await useAsyncData('history', () => requestFetch<any>('/api/history'))
useHead({ title: '浏览历史 · Super Nature' })
async function clearHistory() {
  if (!window.confirm('确定清空浏览历史吗？')) return
  try { await $fetch('/api/history', { method: 'DELETE' }); toast('浏览历史已清空'); await refresh() } catch (e) { toast(errorMessage(e), 'error') }
}
</script>

<template>
  <section class="page-head" style="padding-bottom:22px">
    <div class="container">
      <p class="eyebrow">HISTORY / 浏览历史</p>
      <h1 class="page-title" style="font-size:clamp(30px,3vw,38px)">最近读过的文献。</h1>
      <p class="lead">登录状态下的阅读记录会自动保存在服务器，可在 <NuxtLink class="text-link" to="/settings">设置</NuxtLink> 中管理记录偏好。</p>
      <div class="row" style="margin-top:14px"><button class="btn btn--ghost btn--sm" type="button" :disabled="!(data?.items || []).length" @click="clearHistory">清空浏览历史</button></div>
    </div>
  </section>
  <div class="container">
    <div v-if="error" class="panel"><p class="muted">历史加载失败：{{ errorMessage(error) }}</p></div>
    <div v-else-if="!(data?.items || []).length" class="panel empty" style="padding:38px;text-align:center"><h3>还没有浏览记录</h3><NuxtLink class="btn btn--accent" to="/library" style="margin-top:16px">进入文献库</NuxtLink></div>
    <div v-else class="article-list"><SnArticleRow v-for="(a, i) in data.items" :key="a.id" :article="a" :index="i + 1" /></div>
  </div>
</template>
