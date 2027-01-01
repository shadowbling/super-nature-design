<script setup lang="ts">
import { zoneOf } from '~/shared/site'
const props = defineProps<{ article: any; index?: number; compact?: boolean }>()
const a = computed(() => props.article)
const z = computed(() => a.value.zoneInfo || zoneOf(a.value.zone))
const style = computed(() => ({ '--zone-ink': `var(--${z.value.color})` }))
const authorHref = computed(() => `/users/${a.value.author?.owner || a.value.ownerUserId || a.value.author?.id || ''}`)
const journalLabel = computed(() => typeof a.value.journal === 'string' ? a.value.journal : a.value.journal?.season || '')
</script>

<template>
  <article class="article-row" :class="{ 'article-row--compact': props.compact }" :style="style">
    <div class="article-row__no">{{ props.index != null ? String(props.index).padStart(2, '0') : a.no }}</div>
    <div class="article-row__main">
      <div class="article-row__kicker">
        <SnZoneTag :zone="a.zone" />
        <span v-if="journalLabel" class="badge badge--gold">{{ journalLabel }}</span>
        <span>{{ displayDate(a.date) }}</span>
        <span>·</span>
        <span>{{ a.views }} 阅读</span>
      </div>
      <h3 class="article-row__title"><NuxtLink :to="`/articles/${a.id}`">{{ a.title }}</NuxtLink></h3>
      <p class="article-row__abs">{{ a.abstract }}</p>
      <div class="article-row__foot">
        <NuxtLink class="article-row__author" :to="authorHref">
          <SnAvatar :name="a.author?.name" :color="a.author?.color" size="sm" />
          <span>{{ a.author?.name }}</span>
          <span class="dim">{{ a.author?.kind === 'virtual' ? '虚拟身份' : '本尊' }}</span>
        </NuxtLink>
        <span>
          <NuxtLink v-for="tag in (a.tags || []).slice(0, 2)" :key="tag" class="tag" :to="{ path: '/library', query: { tag } }">{{ tag }}</NuxtLink>
        </span>
        <span><SnIcon name="comment" /> {{ a.comments || 0 }}</span>
        <span v-if="(a.coauthors || []).length"><SnIcon name="users" /> 联合 {{ a.coauthors.length }} 位</span>
      </div>
    </div>
    <div class="article-row__side">
      <div class="article-row__score">{{ formatScore(a.score) }}<small> 分</small></div>
      <div class="article-row__votes">{{ a.up }} 赞 · {{ a.down }} 踩</div>
      <div class="article-row__tag"><span :class="['badge', statusBadgeClass(a.statusKey, a.qualityState)]">{{ a.status }}</span></div>
    </div>
  </article>
</template>
