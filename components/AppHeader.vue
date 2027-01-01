<script setup lang="ts">
const auth = useAuth()
const route = useRoute()
const menuOpen = ref(false)
const mobileOpen = ref(false)
const menuRoot = ref<HTMLElement | null>(null)

const nav = [
  { href: '/library', label: '文献库', key: 'library' },
  { href: '/journals', label: '季刊', key: 'journals' },
  { href: '/channels', label: '频道', key: 'channels' },
  { href: '/library?zone=D', label: '论战大厅', key: 'debate' },
  { href: '/about', label: '关于', key: 'about' }
]
const activeKey = computed(() => {
  if (route.path.startsWith('/library')) return route.query.zone === 'D' ? 'debate' : 'library'
  if (route.path.startsWith('/journals')) return 'journals'
  if (route.path.startsWith('/channels')) return 'channels'
  if (route.path.startsWith('/about')) return 'about'
  return ''
})

function onDocumentClick(event: MouseEvent) {
  if (!menuOpen.value) return
  const target = event.target as Node | null
  if (menuRoot.value && target && !menuRoot.value.contains(target)) menuOpen.value = false
}
onMounted(() => document.addEventListener('click', onDocumentClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))
watch(() => route.fullPath, () => { mobileOpen.value = false; menuOpen.value = false })

async function logout() {
  await auth.logout()
  menuOpen.value = false
  await navigateTo('/')
}
</script>

<template>
  <div class="topline">
    <div class="container topline-inner">
      <div class="ticker">
        <span class="dot" />
        <span class="label">征稿</span>
        <p>2027 春季刊「传承与误读」正在征稿，2027.01.20 截止 · <NuxtLink to="/journals">查看要求</NuxtLink></p>
      </div>
      <div class="topline-links">
        <NuxtLink class="hide-sm" to="/about#scoring">评分规则</NuxtLink>
        <span class="sep hide-sm" />
        <NuxtLink to="/notifications" class="hide-sm">消息中心</NuxtLink>
      </div>
    </div>
  </div>
  <header class="masthead">
    <div class="container masthead-inner">
      <NuxtLink class="brand" to="/" aria-label="Super Nature 首页">
        <span class="brand-seal">SN</span>
        <span class="brand-text"><strong>SUPER NATURE</strong><em>虚构设定文献库 · EST. 2024</em></span>
      </NuxtLink>
      <nav class="main-nav" aria-label="主导航">
        <NuxtLink v-for="item in nav" :key="item.key" :to="item.href" :aria-current="activeKey === item.key ? 'page' : undefined">{{ item.label }}</NuxtLink>
      </nav>
      <form class="head-search" action="/library" method="get" role="search">
        <SnIcon name="search" />
        <input name="q" placeholder="搜标题、作者、编号…" aria-label="搜索">
        <button type="submit">检索</button>
      </form>
      <div class="head-actions">
        <NuxtLink class="btn btn--accent hide-sm" to="/publish"><SnIcon name="upload" />投稿</NuxtLink>
        <template v-if="auth.user.value">
          <NuxtLink class="icon-btn" to="/notifications" aria-label="消息通知">
            <SnIcon name="bell" /><span v-if="auth.unreadCount.value > 0" class="badge-dot" />
          </NuxtLink>
          <div ref="menuRoot" class="usermenu" :class="{ open: menuOpen }">
            <button class="user-chip" type="button" aria-haspopup="true" @click="menuOpen = !menuOpen">
              <SnAvatar :name="auth.user.value.name" :color="auth.user.value.color" size="sm" />
              <span>{{ auth.user.value.name }}</span><SnIcon name="chevron" />
            </button>
            <div class="menu-pop">
              <div class="menu-head"><strong>{{ auth.user.value.name }}</strong><span>本尊身份 · {{ auth.user.value.role }}</span></div>
              <NuxtLink class="menu-link" to="/profile"><SnIcon name="user" />个人主页</NuxtLink>
              <NuxtLink class="menu-link" to="/manuscripts"><SnIcon name="file" />我的稿件</NuxtLink>
              <NuxtLink class="menu-link" to="/identities"><SnIcon name="layers" />身份管理</NuxtLink>
              <NuxtLink class="menu-link" to="/favorites"><SnIcon name="bookmark" />收藏夹</NuxtLink>
              <NuxtLink class="menu-link" to="/history"><SnIcon name="clock" />浏览历史</NuxtLink>
              <NuxtLink class="menu-link" to="/notifications"><SnIcon name="bell" />消息通知</NuxtLink>
              <div class="menu-label">ACCOUNT</div>
              <NuxtLink class="menu-link" to="/settings"><SnIcon name="settings" />设置</NuxtLink>
              <button class="menu-link" type="button" @click="logout"><SnIcon name="logout" />退出登录</button>
            </div>
          </div>
        </template>
        <template v-else>
          <NuxtLink class="btn btn--ghost btn--sm auth-link" to="/login">登录</NuxtLink>
          <NuxtLink class="btn btn--sm hide-sm auth-link" to="/register">注册</NuxtLink>
        </template>
        <button class="icon-btn menu-btn" type="button" aria-label="菜单" @click="mobileOpen = !mobileOpen"><SnIcon name="menu" /></button>
      </div>
    </div>
    <nav v-if="mobileOpen" class="mobile-nav" aria-label="移动导航">
      <NuxtLink v-for="item in nav" :key="item.key" :to="item.href">{{ item.label }}</NuxtLink>
      <NuxtLink to="/publish">投稿</NuxtLink>
      <NuxtLink to="/manuscripts">我的稿件</NuxtLink>
    </nav>
  </header>
</template>
