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
const form = reactive({ nickname: '', email: '', phone: '', password: '', passwordConfirm: '', code: '' })
const loading = ref(false)
const sending = ref(false)
const codeSent = ref(false)
const devCode = ref('')
const error = ref('')
const message = ref('')
const countdown = ref(0)
let timer: any = null
useHead({ title: '注册 · Super Nature' })
onBeforeUnmount(() => { if (timer) clearInterval(timer) })
function startCountdown(seconds: number) {
  countdown.value = Math.max(0, seconds)
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    countdown.value = Math.max(0, countdown.value - 1)
    if (countdown.value <= 0 && timer) { clearInterval(timer); timer = null }
  }, 1000)
}
async function sendCode() {
  error.value = ''; message.value = ''
  if (!form.nickname.trim() || form.nickname.trim().length < 2) { error.value = '昵称至少需要 2 个字'; return }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { error.value = '请输入正确的邮箱地址'; return }
  if (form.password.length < 6) { error.value = '密码至少需要 6 位'; return }
  if (form.password !== form.passwordConfirm) { error.value = '两次输入的密码不一致'; return }
  sending.value = true
  try {
    const res: any = await $fetch('/api/auth/register/request-code', { method: 'POST', body: { ...form } })
    codeSent.value = true
    devCode.value = res.devCode || ''
    message.value = res.message || '验证码已发送'
    startCountdown(Number(res.resendAfterSeconds) || 60)
  } catch (e) { error.value = errorMessage(e) } finally { sending.value = false }
}
async function submit() {
  error.value = ''
  if (!codeSent.value) { error.value = '请先获取邮箱验证码'; return }
  if (!/^\d{6}$/.test(form.code.trim())) { error.value = '请输入 6 位邮箱验证码'; return }
  loading.value = true
  try {
    const res: any = await $fetch('/api/auth/register', { method: 'POST', body: { email: form.email.trim(), code: form.code.trim() } })
    auth.setSession(res)
    await auth.refresh(true)
    toast('注册成功')
    await navigateTo(target.value)
  } catch (e) { error.value = errorMessage(e) } finally { loading.value = false }
}
</script>

<template>
  <section class="page-head auth-page">
    <div class="container container-narrow">
      <p class="eyebrow">MEMBER / 注册</p>
      <h1 class="page-title">在档案里留下一个名字。</h1>
      <p class="lead">注册需要完成邮箱验证。初始会同时创建“本尊”身份，之后可以继续建立虚拟身份参与设定写作与论战。</p>
    </div>
  </section>
  <div class="container container-narrow auth-body">
    <div class="panel auth-card">
      <form @submit.prevent="submit">
        <div class="field"><label for="reg-nickname">昵称</label><input id="reg-nickname" v-model="form.nickname" class="input" autocomplete="nickname" placeholder="2–24 个字符"></div>
        <div class="field"><label for="reg-email">邮箱</label><input id="reg-email" v-model="form.email" class="input" type="email" autocomplete="email" placeholder="用于登录和接收通知"></div>
        <div class="field"><label for="reg-phone">手机号（可选）</label><input id="reg-phone" v-model="form.phone" class="input" autocomplete="tel" placeholder="选填"></div>
        <div class="row" style="gap:12px;align-items:flex-start">
          <div class="field" style="flex:1"><label for="reg-password">密码</label><input id="reg-password" v-model="form.password" class="input" type="password" autocomplete="new-password" placeholder="至少 6 位"></div>
          <div class="field" style="flex:1"><label for="reg-password2">确认密码</label><input id="reg-password2" v-model="form.passwordConfirm" class="input" type="password" autocomplete="new-password" placeholder="再次输入密码"></div>
        </div>
        <div class="field">
          <label for="reg-code">邮箱验证码</label>
          <div class="row" style="align-items:stretch">
            <input id="reg-code" v-model="form.code" class="input" style="flex:1" inputmode="numeric" maxlength="6" placeholder="6 位数字">
            <button class="btn" type="button" :disabled="sending || countdown > 0" @click="sendCode">{{ sending ? '发送中…' : countdown > 0 ? `${countdown}s 后重发` : '发送验证码' }}</button>
          </div>
        </div>
        <p v-if="devCode" class="form-hint">本地开发验证码：<strong>{{ devCode }}</strong>（生产环境不会显示）</p>
        <p v-if="message" class="form-hint">{{ message }}</p>
        <p v-if="error" class="form-error">{{ error }}</p>
        <button class="btn btn--accent btn--block" type="submit" :disabled="loading">{{ loading ? '注册中…' : '注册并登录' }}</button>
      </form>
      <div class="auth-links"><span class="small muted">已经有账号？</span><NuxtLink class="text-link" :to="{ path: '/login', query: route.query.redirect ? { redirect: route.query.redirect } : {} }">直接登录</NuxtLink></div>
    </div>
  </div>
</template>
