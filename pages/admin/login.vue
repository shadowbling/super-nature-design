<script setup lang="ts">
definePageMeta({ layout: false })
const route = useRoute()
const { toast } = useToast()
const adminAuth = useAdminAuth()
if (!adminAuth.loaded.value) await adminAuth.refresh()
const target = computed(() => {
  const value = String(route.query.redirect || '/admin')
  return value.startsWith('/admin') ? value : '/admin'
})
if (adminAuth.admin.value) await navigateTo(target.value)
const form = reactive({ username: '', password: '' })
const loading = ref(false)
const error = ref('')
useHead({ title: '管理后台登录 · Super Nature' })
async function submit() {
  error.value = ''
  if (!form.username.trim() || !form.password) { error.value = '请输入管理员账号和密码'; return }
  loading.value = true
  try {
    const res: any = await $fetch('/api/admin/auth/login', { method: 'POST', body: { username: form.username.trim(), password: form.password } })
    adminAuth.setAdmin(res)
    toast('登录成功')
    await navigateTo(target.value)
  } catch (e) { error.value = errorMessage(e) } finally { loading.value = false }
}
</script>

<template>
  <div class="admin-login-page">
    <div class="admin-login-card">
      <div class="brand"><span class="brand-seal">SN</span><span class="brand-text"><strong>SUPER NATURE</strong><em>ADMIN CONSOLE</em></span></div>
      <h1>管理后台</h1>
      <p class="muted small">审核队列、文章编辑、社区工单与审计记录。</p>
      <form @submit.prevent="submit" style="margin-top:22px">
        <div class="field"><label for="admin-username">管理员账号</label><input id="admin-username" v-model="form.username" class="input" autocomplete="username" placeholder="账号"></div>
        <div class="field" style="margin-top:12px"><label for="admin-password">密码</label><input id="admin-password" v-model="form.password" class="input" type="password" autocomplete="current-password" placeholder="密码"></div>
        <p v-if="error" class="form-error">{{ error }}</p>
        <button class="btn btn--accent btn--block" type="submit" :disabled="loading" style="margin-top:16px">{{ loading ? '登录中…' : '登录管理后台' }}</button>
      </form>
      <div class="auth-links"><NuxtLink class="text-link" to="/">返回前台</NuxtLink></div>
    </div>
    <ToastHost />
  </div>
</template>
