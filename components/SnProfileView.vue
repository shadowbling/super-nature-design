<script setup lang="ts">
const props = defineProps<{ profile: any }>()
const user = computed(() => props.profile?.user || {})
const stats = computed(() => user.value.stats || { works: 0, followers: 0, following: 0, articles: 0 })
const works = computed(() => props.profile?.articles || [])
const activity = computed(() => props.profile?.activity || [])
</script>

<template>
  <section class="profile-hero">
    <div class="container">
      <div class="profile-head">
        <SnAvatar :name="user.name" :color="user.color || 'c1'" size="xl" />
        <div class="profile-head__main">
          <p class="eyebrow">PROFILE / {{ user.kind === 'virtual' ? '身份主页' : '作者主页' }}</p>
          <h1>{{ user.name }}</h1>
          <p class="profile-handle">@{{ user.handle }} · {{ user.role }}</p>
          <p class="profile-bio">{{ user.bio || '这个作者还没有写简介。' }}</p>
          <div class="profile-meta"><span>加入于 {{ user.joined || '—' }}</span><span v-if="props.profile?.isSelf && user.email">邮箱：{{ user.email }}</span></div>
          <div v-if="props.profile?.isSelf" class="row" style="margin-top:14px"><NuxtLink class="btn btn--accent btn--sm" to="/manuscripts">我的稿件</NuxtLink><NuxtLink class="btn btn--ghost btn--sm" to="/settings">编辑资料与设置</NuxtLink></div>
        </div>
        <div class="profile-stats">
          <div><b>{{ stats.works }}</b><span>篇公开文献</span></div>
          <div><b>{{ stats.followers }}</b><span>位关注者</span></div>
          <div><b>{{ stats.following }}</b><span>关注</span></div>
        </div>
      </div>
    </div>
  </section>
  <div class="container profile-layout">
    <div>
      <div class="section-head"><div><p class="eyebrow">WORKS</p><h2>公开文献</h2></div><span class="small muted">{{ works.length }} 篇</span></div>
      <div v-if="works.length" class="article-list"><SnArticleRow v-for="(a, i) in works" :key="a.id" :article="a" :index="i + 1" /></div>
      <div v-else class="panel empty" style="padding:32px"><p class="muted">还没有公开发表的文献。</p></div>
    </div>
    <aside class="profile-side">
      <div class="panel">
        <h4>最近动态 / ACTIVITY</h4>
        <div v-if="activity.length" class="activity-list">
          <div v-for="(item, i) in activity" :key="i" class="activity-item">
            <span class="activity-dot" /><div><NuxtLink v-if="item.link" :to="item.link">{{ item.text }}</NuxtLink><span v-else>{{ item.text }}</span><div class="tiny muted">{{ displayDateTime(item.time) }}<template v-if="item.textDetail"> · {{ item.textDetail }}</template></div></div>
          </div>
        </div>
        <p v-else class="small muted">还没有动态。</p>
      </div>
      <div class="panel">
        <h4>说明</h4>
        <p class="small muted" style="line-height:1.85">这里的文章、身份与动态都来自 Super Nature 数据库中的真实记录，没有展示写死的演示数据。</p>
      </div>
    </aside>
  </div>
</template>
