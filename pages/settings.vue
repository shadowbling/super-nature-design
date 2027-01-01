<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const auth = useAuth()
const { toast } = useToast()
if (!auth.loaded.value) await auth.refresh()
const profile = reactive({ nickname: auth.user.value?.name || '', bio: auth.user.value?.bio || '' })
const emailForm = reactive({ email: auth.user.value?.email || '', password: '', code: '' })
const passwordForm = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' })
const savingProfile = ref(false)
const sendingEmail = ref(false)
const verifyingEmail = ref(false)
const changingPassword = ref(false)
const emailCodeSent = ref(false)
const emailDevCode = ref('')
const emailMessage = ref('')
useHead({ title: '设置 · Super Nature' })
watch(() => auth.user.value, (u) => { if (u) { profile.nickname = u.name || ''; profile.bio = u.bio || ''; emailForm.email = u.email || '' } })
async function saveProfile() {
  if (profile.nickname.trim().length < 2) return toast('昵称至少需要 2 个字', 'warn')
  savingProfile.value = true
  try {
    const res: any = await $fetch('/api/auth/profile', { method: 'PATCH', body: { nickname: profile.nickname.trim(), bio: profile.bio.trim() } })
    auth.setSession({ user: res.user }); await auth.refresh(true)
    toast('资料已保存')
  } catch (e) { toast(errorMessage(e), 'error') } finally { savingProfile.value = false }
}
async function sendEmailCode() {
  emailMessage.value = ''; emailDevCode.value = ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailForm.email.trim())) return toast('请输入正确的邮箱', 'warn')
  if (!emailForm.password) return toast('请输入当前密码', 'warn')
  sendingEmail.value = true
  try {
    const res: any = await $fetch('/api/auth/email/request-code', { method: 'POST', body: { email: emailForm.email.trim(), password: emailForm.password } })
    emailCodeSent.value = true; emailDevCode.value = res.devCode || ''; emailMessage.value = res.message
  } catch (e) { toast(errorMessage(e), 'error') } finally { sendingEmail.value = false }
}
async function verifyEmail() {
  if (!/^\d{6}$/.test(emailForm.code.trim())) return toast('请输入 6 位验证码', 'warn')
  verifyingEmail.value = true
  try {
    await $fetch('/api/auth/email/verify', { method: 'POST', body: { email: emailForm.email.trim(), code: emailForm.code.trim() } })
    toast('邮箱已完成验证'); emailForm.code = ''; emailCodeSent.value = false; emailDevCode.value = ''
    await auth.refresh(true)
  } catch (e) { toast(errorMessage(e), 'error') } finally { verifyingEmail.value = false }
}
async function changePassword() {
  if (passwordForm.newPassword.length < 8) return toast('新密码至少需要 8 位', 'warn')
  if (passwordForm.newPassword !== passwordForm.confirmPassword) return toast('两次输入的新密码不一致', 'warn')
  changingPassword.value = true
  try {
    await $fetch('/api/auth/password', { method: 'POST', body: { currentPassword: passwordForm.currentPassword, newPassword: passwordForm.newPassword, confirmPassword: passwordForm.confirmPassword } })
    toast('密码已修改，请重新登录')
    await auth.refresh(true)
    await navigateTo('/login')
  } catch (e) { toast(errorMessage(e), 'error') } finally { changingPassword.value = false }
}
</script>

<template>
  <section class="page-head" style="padding-bottom:22px">
    <div class="container"><p class="eyebrow">ACCOUNT / 设置</p><h1 class="page-title" style="font-size:clamp(30px,3vw,38px)">管理你的档案与账号。</h1><p class="lead">账号资料、登录密码与安全邮箱都在这里维护。修改密码后所有旧会话会退出。</p></div>
  </section>
  <div class="container container-narrow settings-stack">
    <div class="panel">
      <h2>个人资料</h2>
      <div class="form-grid" style="margin-top:16px">
        <div class="field"><label for="set-nickname">昵称</label><input id="set-nickname" v-model="profile.nickname" class="input" maxlength="24"></div>
        <div class="field"><label for="set-bio">简介</label><input id="set-bio" v-model="profile.bio" class="input" maxlength="1000" placeholder="介绍一下你关注的方向"></div>
      </div>
      <button class="btn btn--accent" type="button" :disabled="savingProfile" style="margin-top:14px" @click="saveProfile">{{ savingProfile ? '保存中…' : '保存资料' }}</button>
    </div>

    <div class="panel">
      <h2>安全邮箱</h2>
      <p class="small muted" style="margin-top:6px">注册和找回密码需要邮箱验证。{{ auth.user.value?.emailVerifiedAt ? '当前邮箱已完成验证。' : '当前邮箱尚未完成验证。' }}</p>
      <div class="form-grid" style="margin-top:16px">
        <div class="field"><label for="set-email">邮箱</label><input id="set-email" v-model="emailForm.email" class="input" type="email" autocomplete="email"></div>
        <div class="field"><label for="set-email-password">当前密码</label><input id="set-email-password" v-model="emailForm.password" class="input" type="password" autocomplete="current-password" placeholder="验证身份后才会发送验证码"></div>
        <div v-if="emailCodeSent" class="field"><label for="set-email-code">邮箱验证码</label><input id="set-email-code" v-model="emailForm.code" class="input" inputmode="numeric" maxlength="6"></div>
      </div>
      <p v-if="emailDevCode" class="form-hint">本地开发验证码：<strong>{{ emailDevCode }}</strong>（生产环境不会显示）</p>
      <p v-if="emailMessage" class="form-hint">{{ emailMessage }}</p>
      <div class="row" style="margin-top:14px">
        <button class="btn" type="button" :disabled="sendingEmail" @click="sendEmailCode">{{ sendingEmail ? '发送中…' : '发送验证码' }}</button>
        <button v-if="emailCodeSent" class="btn btn--accent" type="button" :disabled="verifyingEmail" @click="verifyEmail">{{ verifyingEmail ? '验证中…' : '验证并保存邮箱' }}</button>
      </div>
    </div>

    <div class="panel">
      <h2>修改密码</h2>
      <div class="form-grid" style="margin-top:16px">
        <div class="field"><label for="set-current-password">当前密码</label><input id="set-current-password" v-model="passwordForm.currentPassword" class="input" type="password" autocomplete="current-password"></div>
        <div class="field"><label for="set-new-password">新密码</label><input id="set-new-password" v-model="passwordForm.newPassword" class="input" type="password" autocomplete="new-password" placeholder="至少 8 位"></div>
        <div class="field"><label for="set-confirm-password">确认新密码</label><input id="set-confirm-password" v-model="passwordForm.confirmPassword" class="input" type="password" autocomplete="new-password"></div>
      </div>
      <button class="btn btn--accent" type="button" :disabled="changingPassword" style="margin-top:14px" @click="changePassword">{{ changingPassword ? '修改中…' : '修改密码' }}</button>
    </div>

    <div class="panel">
      <h2>数据与隐私</h2>
      <p class="small muted" style="margin-top:8px;line-height:1.85">本站为虚构设定文献库。你的账号、投稿、评论和收藏记录保存在 Super Nature 的服务器数据库中。需要退出所有设备时，请修改登录密码。</p>
    </div>
  </div>
</template>
