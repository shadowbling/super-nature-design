<script setup lang="ts">
const route = useRoute()
const id = computed(() => String(route.params.id || ''))
const requestFetch = useRequestFetch()
const { data, error } = await useAsyncData(() => 'user-' + id.value, () => requestFetch<any>(`/api/users/${encodeURIComponent(id.value)}`))
useHead(() => ({ title: data.value?.user?.name ? `${data.value.user.name} · Super Nature` : '用户 · Super Nature' }))
</script>

<template>
  <div v-if="error" class="container section"><div class="panel"><h2>用户不存在</h2><p class="muted" style="margin-top:8px">这个用户可能不存在，或者隐藏了个人主页。</p><NuxtLink class="btn" to="/library" style="margin-top:16px">返回文献库</NuxtLink></div></div>
  <SnProfileView v-else-if="data" :profile="data" />
</template>
