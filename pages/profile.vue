<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const auth = useAuth()
if (!auth.loaded.value) await auth.refresh()
const requestFetch = useRequestFetch()
const { data, error } = await useAsyncData('profile-self', () => requestFetch<any>(`/api/users/${encodeURIComponent(auth.user.value?.id || '')}`))
useHead(() => ({ title: data.value?.user?.name ? `${data.value.user.name} · 个人主页` : '个人主页 · Super Nature' }))
</script>

<template>
  <div v-if="error" class="container section"><div class="panel"><p class="muted">个人主页加载失败：{{ errorMessage(error) }}</p></div></div>
  <SnProfileView v-else-if="data" :profile="data" />
</template>
