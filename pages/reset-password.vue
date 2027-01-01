<script setup lang="ts">
const { toast } = useToast()
const form = reactive({ email: '', code: '', newPassword: '', confirmPassword: '' })
const step = ref<'request' | 'confirm'>('request')
const loading = ref(false)
const error = ref('')
const message = ref('')
const devCode = ref('')
useHead({ title: '重置密码 · Super Nature' })
async function requestCode() {
  error.value = ''; message.value = ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { error.value = '请输入正确的邮箱地址'; return }
  loading.value = true
  try {
    const res: any = await $fetch('/api/auth/password-reset/request', { method: 'POST', body: { email: form.email.trim() } })
    message.value = res.message
    devCode.value = res.devCode || ''
    step.value = 'confirm'
  } catch (e) { error.value = errorMessage(e) } finally { loading.value = false }
}
async function confirm() {
  error.value = ''
  if (!/^\d{6}$/.test(form.code.trim())) { error.value = '请输入 6 位验证码'; return }
  if (form.newPassword.length < 8) { error.value = '新密码至少需要 8 位'; return }
  if (form.newPassword !== form.confirmPassword) { error.value = '两次输入的新密码不一致'; return }
  loading.value = true
  try {
    await $fetch('/api/auth/password-reset/confirm', { method: 'POST', body: { email: form.email.trim(), code: form.code.trim(), newPassword: form.newPassword, confirmPassword: form.confirmPassword } })
    toast('密码已重置，请重新登录')
    await navigateTo('/login')
  } catch (e) { error.value = errorMessage(e) } finally { loading.value = false }
}
</script>

<template>
  <section class="page-head auth-page">
    <div class="container container-narrow">
      <p class="eyebrow">ACCOUNT / 重置密码</p>
      <h1 class="page-title">找回你的账号。</h1>
      <p class="lead">通过邮箱验证码重置密码。重置后所有旧登录会话都会失效。</p>
    </div>
  </section>
  <div class="container container-narrow auth-body">
    <div class="panel auth-card">
      <form @submit.prevent="step === 'request' ? requestCode() : confirm()">
        <div class="field"><label for="reset-email">邮箱</label><input id="reset-email" v-model="form.email" class="input" type="email" autocomplete="email" :disabled="step === 'confirm'" placeholder="注册时使用的邮箱"></div>
        <template v-if="step === 'confirm'">
          <div class="field"><label for="reset-code">验证码</label><input id="reset-code" v-model="form.code" class="input" inputmode="numeric" maxlength="6" placeholder="6 位数字"></div>
          <div class="field"><label for="reset-password">新密码</label><input id="reset-password" v-model="form.newPassword" class="input" type="password" autocomplete="new-password" placeholder="至少 8 位"></div>
          <div class="field"><label for="reset-password2">确认新密码</label><input id="reset-password2" v-model="form.confirmPassword" class="input" type="password" autocomplete="new-password" placeholder="再次输入新密码"></div>
        </template>
        <p v-if="devCode" class="form-hint">本地开发验证码：<strong>{{ devCode }}</strong>（生产环境不会显示）</p>
        <p v-if="message" class="form-hint">{{ message }}</p>
        <p v-if="error" class="form-error">{{ error }}</p>
        <button class="btn btn--accent btn--block" type="submit" :disabled="loading">{{ loading ? '处理中…' : step === 'request' ? '发送验证码' : '重置密码' }}</button>
        <button v-if="step === 'confirm'" class="btn btn--quiet btn--block" style="margin-top:8px" type="button" @click="step = 'request'">返回修改邮箱</button>
      </form>
      <div class="auth-links"><NuxtLink class="text-link" to="/login">返回登录</NuxtLink></div>
    </div>
  </div>
</template>
