<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
const requestFetch = useRequestFetch()
const q = ref('')
const page = ref(1)
const { data, error, refresh, pending } = await useAsyncData('admin-users', () => requestFetch<any>('/api/admin/users', { query: { q: q.value, page: page.value, limit: 25 } }))
function search() { page.value = 1; refresh() }
function goPage(next: number) { page.value = next; refresh() }
useHead({ title: '用户与身份 · 管理后台 · Super Nature' })
</script>

<template>
  <div class="admin-page">
    <header class="admin-header"><div><p class="admin-eyebrow">PEOPLE</p><h1>用户与身份</h1><p class="admin-lead">查看注册用户、身份数量与后台管理员关联。用户可以看到自己的邮箱与账号状态。</p></div></header>
    <div class="admin-filter-bar"><input v-model="q" class="input" placeholder="搜索昵称、账号或邮箱" @keydown.enter.prevent="search"><button class="btn" type="button" @click="search">搜索</button><span class="small muted">{{ data?.total || 0 }} 个用户</span></div>
    <div v-if="error" class="admin-card"><p class="muted">加载失败：{{ errorMessage(error) }}</p></div>
    <div v-else class="admin-card admin-table-wrap">
      <table class="admin-table">
        <thead><tr><th>用户</th><th>账号</th><th>邮箱</th><th>角色</th><th>状态</th><th>身份 / 后台</th><th>加入时间</th></tr></thead>
        <tbody>
          <tr v-for="u in data?.items || []" :key="u.id">
            <td><NuxtLink class="text-link" :to="`/users/${u.id}`" target="_blank" rel="noopener">{{ u.name }} <SnIcon name="external" /></NuxtLink><div class="admin-sub">{{ u.id }}</div></td>
            <td>{{ u.handle }}</td><td>{{ u.email || '—' }}</td><td>{{ u.role }}</td><td><span class="badge" :class="u.status === 'active' ? 'badge--ink' : 'badge--gold'">{{ u.status }}</span></td><td>{{ u.identities }} 个身份<span v-if="u.admin" class="badge badge--pine" style="margin-left:6px">管理员</span></td><td>{{ u.joined }}</td>
          </tr>
          <tr v-if="!(data?.items || []).length"><td colspan="7" class="admin-empty">没有找到用户。</td></tr>
        </tbody>
      </table>
    </div>
    <SnPagination v-if="data" :total="data.total" :page="data.page" :pages="data.pages" @change="goPage" />
  </div>
</template>
