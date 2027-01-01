<script setup lang="ts">
const route = useRoute()
const auth = useAuth()
const { toast } = useToast()
if (!auth.loaded.value) await auth.refresh()
const target = computed(() => {
  const value = String(route.query.redirect || '/')
  return value.startsWith('/') && !value.startsWith('//') ? value : '/'
})
if (auth.user.value) await navigateTo(target.value)
const account = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')
useHead({ title: '登录 · Super Nature' })
async function submit() {
  error.value = ''
  if (!account.value.trim() || !password.value) { error.value = '请填写账号和密码'; return }
  loading.value = true
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: { account: account.value.trim(), password: password.value } })
    await auth.refresh(true)
    toast('登录成功')
    await navigateTo(target.value)
  } catch (e) { error.value = errorMessage(e) } finally { loading.value = false }
}
</script>

<template>
  <section class="page-head auth-page">
    <div class="container container-narrow">
      <p class="eyebrow">MEMBER / 登录</p>
      <h1 class="page-title">回到档案里。</h1>
      <p class="lead">登录后可以投稿、查看自己的审核进度、评论、评分、收藏与接收通知。</p>
    </div>
  </section>
  <div class="container container-narrow auth-body">
    <div class="panel auth-card">
      <form @submit.prevent="submit">
        <div class="field"><label for="login-account">邮箱 / 账号</label><input id="login-account" v-model="account" class="input" autocomplete="username" placeholder="邮箱、昵称或账号"></div>
        <div class="field"><label for="login-password">密码</label><input id="login-password" v-model="password" class="input" type="password" autocomplete="current-password" placeholder="请输入密码"></div>
        <p v-if="error" class="form-error">{{ error }}</p>
        <button class="btn btn--accent btn--block" type="submit" :disabled="loading">{{ loading ? '登录中…' : '登录' }}</button>
      </form>
      <div class="auth-links"><span class="small muted">还没有账号？</span><NuxtLink class="text-link" :to="{ path: '/register', query: route.query.redirect ? { redirect: route.query.redirect } : {} }">注册一个</NuxtLink><span class="dim">·</span><NuxtLink class="text-link" to="/reset-password">忘记密码</NuxtLink></div>
    </div>
  </div>
</template>
