<script setup lang="ts">
const adminAuth = useAdminAuth()
const route = useRoute()
if (!adminAuth.loaded.value) await adminAuth.refresh()
if (!adminAuth.admin.value) await navigateTo({ path: '/admin/login', query: { redirect: route.fullPath } })
const nav = computed(() => {
  const items = [
    { to: '/admin', label: '仪表盘', icon: 'chart', perms: [] as string[] },
    { to: '/admin/review', label: '审核队列', icon: 'file', perms: ['review.read', 'review.write'] },
    { to: '/admin/articles', label: '文章管理', icon: 'layers', perms: ['content.read', 'content.write', 'review.read', 'review.write'] },
    { to: '/admin/community', label: '举报与申诉', icon: 'shield', perms: ['community.read', 'community.write'] },
    { to: '/admin/users', label: '用户与身份', icon: 'users', perms: ['users.read'] },
    { to: '/admin/scoring', label: '评分与规则', icon: 'chart', perms: ['scoring.read', 'scoring.write'] },
    { to: '/admin/audit', label: '审计日志', icon: 'audit', perms: ['audit.read'] }
  ]
  return items.filter((item) => !item.perms.length || adminAuth.can(...item.perms))
})
const active = (to: string) => to === '/admin' ? route.path === '/admin' : route.path.startsWith(to)
async function logout() {
  await adminAuth.logout()
  await navigateTo('/admin/login')
}
</script>

<template>
  <div v-if="adminAuth.admin.value" class="admin-shell">
    <aside class="admin-sidebar">
      <NuxtLink class="admin-brand" to="/admin"><span class="brand-seal">SN</span><span><strong>SUPER NATURE</strong><em>ADMIN CONSOLE</em></span></NuxtLink>
      <nav class="admin-nav" aria-label="后台导航">
        <NuxtLink v-for="item in nav" :key="item.to" :to="item.to" :class="{ 'is-active': active(item.to) }"><SnIcon :name="item.icon" />{{ item.label }}</NuxtLink>
      </nav>
      <div class="admin-sidebar-foot">
        <div class="admin-me"><SnAvatar :name="adminAuth.admin.value.name" color="c1" size="sm" /><div><strong>{{ adminAuth.admin.value.name }}</strong><span>{{ adminAuth.admin.value.role }}</span></div></div>
        <div class="row" style="gap:8px"><NuxtLink class="admin-link" to="/" target="_blank">查看前台</NuxtLink><button class="admin-link" type="button" @click="logout">退出</button></div>
      </div>
    </aside>
    <div class="admin-main"><slot /><ToastHost /></div>
  </div>
</template>
