<script setup lang="ts">
const route = useRoute()
const id = computed(() => String(route.params.id || ''))
const requestFetch = useRequestFetch()
const { data, error } = await useAsyncData(() => 'journal-' + id.value, () => requestFetch<any>(`/api/journals/${encodeURIComponent(id.value)}`), { watch: [id] })
const journal = computed<any>(() => data.value?.journal || null)
const articles = computed<any[]>(() => data.value?.articles || [])
useHead(() => ({ title: journal.value ? `${journal.value.season} · ${journal.value.theme} · 季刊` : '季刊 · Super Nature' }))
</script>

<template>
  <div v-if="error || !journal" class="container section"><div class="panel"><h2>季刊不存在</h2><p class="muted" style="margin-top:8px">这一期季刊可能已被下架。</p><NuxtLink class="btn" to="/journals" style="margin-top:16px">返回季刊</NuxtLink></div></div>
  <template v-else>
    <section class="page-head" style="padding-bottom:20px">
      <div class="container"><p class="eyebrow">ISSUE / {{ journal.issue }}</p><h1 class="page-title" style="font-size:clamp(32px,4vw,48px)">{{ journal.season }}<br>「{{ journal.theme }}」</h1><p class="lead">{{ journal.intro }}</p></div>
    </section>
    <div class="container journal-detail">
      <aside>
        <div class="journal-detail__cover"><SnCover :issue="journal.issue" :season="journal.season" :theme="journal.theme" :en="journal.en" :colors="journal.colors" :pages="journal.pages" :call="journal.status === 'cfp'" /></div>
        <div class="panel" style="margin-top:18px">
          <dl class="data-list">
            <div class="data-row"><dt>期号</dt><dd>{{ journal.issue }}</dd></div>
            <div class="data-row"><dt>状态</dt><dd>{{ journal.status === 'cfp' ? '征稿中' : journal.status === 'published' ? '已出刊' : journal.status === 'archived' ? '已归档' : '编辑中' }}</dd></div>
            <div class="data-row"><dt>编辑</dt><dd>{{ journal.editor || '编辑部' }}</dd></div>
            <div class="data-row"><dt>出刊日期</dt><dd>{{ displayDate(journal.date) || '待定' }}</dd></div>
            <div v-if="journal.pages" class="data-row"><dt>页数</dt><dd>{{ journal.pages }}</dd></div>
            <div v-if="journal.status === 'cfp' && journal.deadline" class="data-row"><dt>截稿</dt><dd>{{ displayDate(journal.deadline) }}</dd></div>
            <div v-if="journal.status === 'cfp'" class="data-row"><dt>已收到应征</dt><dd>{{ journal.submissions }} 篇</dd></div>
          </dl>
          <NuxtLink v-if="journal.status === 'cfp'" class="btn btn--accent btn--block" style="margin-top:16px" :to="{ path: '/publish', query: { journal: journal.id } }">应征这一期</NuxtLink>
        </div>
      </aside>
      <div>
        <div v-if="journal.editorNote" class="panel" style="margin-bottom:20px"><h4>编辑手记</h4><p class="small muted" style="white-space:pre-line;line-height:1.9;margin-top:8px">{{ journal.editorNote }}</p></div>
        <div v-if="journal.cfpText" class="panel" style="margin-bottom:20px"><h4>征稿说明</h4><p class="small muted" style="white-space:pre-line;line-height:1.9;margin-top:8px">{{ journal.cfpText }}</p></div>
        <div class="section-head"><div><p class="eyebrow">CONTENTS</p><h2>本期目录</h2></div><span class="small muted">{{ articles.length }} 篇文章</span></div>
        <div v-if="articles.length" class="article-list"><SnArticleRow v-for="(a, i) in articles" :key="a.id" :article="a" :index="i + 1" /></div>
        <div v-else class="panel empty" style="padding:32px"><p class="muted">这一期暂未收录公开文章。</p></div>
      </div>
    </div>
  </template>
</template>
