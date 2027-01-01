<script setup lang="ts">
const requestFetch = useRequestFetch()
const { data, error } = await useAsyncData('journals', () => requestFetch<any>('/api/journals'))
const items = computed<any[]>(() => data.value?.items || [])
const cfp = computed(() => items.value.find((j) => j.status === 'cfp') || null)
const issues = computed(() => items.value.filter((j) => j.status !== 'cfp'))
useHead({ title: '季刊 · Super Nature', meta: [{ name: 'description', content: 'Super Nature 季刊：虚构设定档案、专题与征稿。' }] })
</script>

<template>
  <section class="page-head" style="padding-bottom:24px">
    <div class="container"><p class="eyebrow">QUARTERLY / 季刊</p><h1 class="page-title" style="font-size:clamp(30px,3vw,38px)">一期一题，把设定编成档案。</h1><p class="lead">季刊围绕一个主题汇集论文、评论、设定档案与回应。征稿期间，你也可以把稿件应征到当前主题。</p></div>
  </section>
  <div class="container">
    <div v-if="error" class="panel"><p class="muted">季刊加载失败：{{ errorMessage(error) }}</p></div>
    <template v-else>
      <div v-if="cfp" class="journal-cfp panel">
        <div class="journal-cfp__cover"><SnCover :issue="cfp.issue" :season="cfp.season" :theme="cfp.theme" :en="cfp.en" :colors="cfp.colors" call /></div>
        <div class="journal-cfp__body">
          <p class="eyebrow">CALL FOR PAPERS / 征稿中</p>
          <h2>{{ cfp.season }}「{{ cfp.theme }}」</h2>
          <p class="lead" style="margin-top:8px">{{ cfp.intro }}</p>
          <div v-if="cfp.cfpText" class="journal-cfp__text">{{ cfp.cfpText }}</div>
          <div class="row-between" style="margin-top:16px"><div class="small muted">截稿 {{ displayDate(cfp.deadline) }}<span v-if="cfp.expectedPublishAt"> · 预计出刊 {{ displayDate(cfp.expectedPublishAt) }}</span></div><NuxtLink class="btn btn--accent" :to="{ path: '/publish', query: { journal: cfp.id } }">投稿应征</NuxtLink></div>
        </div>
      </div>
      <div class="section-head" style="margin-top:40px"><div><p class="eyebrow">ARCHIVE</p><h2>往期季刊</h2></div><span class="small muted">{{ issues.length }} 期</span></div>
      <div class="journal-strip">
        <NuxtLink v-for="j in issues" :key="j.id" class="issue-card" :to="`/journals/${j.id}`">
          <SnCover :issue="j.issue" :season="j.season" :theme="j.theme" :en="j.en" :colors="j.colors" :pages="j.pages" />
          <div class="issue-card__meta"><h3>{{ j.season }} · {{ j.theme }}</h3><p>{{ j.intro }}</p><div class="meta-row"><span>{{ j.issue }}</span><span>{{ j.articleCount }} 篇文章</span><span>{{ displayDate(j.date) }}</span></div></div>
        </NuxtLink>
      </div>
      <div v-if="!issues.length" class="panel empty" style="padding:36px;text-align:center"><p class="muted">还没有往期季刊。</p></div>
    </template>
  </div>
</template>
