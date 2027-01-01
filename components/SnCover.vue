<script setup lang="ts">
const props = defineProps<{ issue?: string; season?: string; theme?: string; en?: string; colors?: string[]; pages?: number; call?: boolean }>()
const colors = computed(() => props.colors?.length ? props.colors : ['#274136', '#101a14'])
const issueNumber = computed(() => String(props.issue || '').replace(/[^0-9]/g, '').padStart(2, '0').slice(-2))
const style = computed(() => ({ '--c1': colors.value[0], '--c2': colors.value[1] || colors.value[0] }))
</script>

<template>
  <div class="cover" :class="{ 'cover--call': props.call }" :style="style">
    <div class="cover__top"><span>{{ props.season }}</span><span class="cover__mark">SN</span></div>
    <span class="cover__issue">{{ issueNumber }}</span>
    <div class="cover__body">
      <span class="cover__title">{{ props.theme }}</span>
      <span class="cover__sub">{{ props.en || 'CALL FOR PAPERS' }}{{ props.call ? ' · 征稿中' : '' }}</span>
      <span class="cover__rule" />
    </div>
    <div class="cover__foot">
      <span>{{ props.issue }}</span>
      <span v-if="props.call">征稿中 · 未出刊</span>
      <span v-else>{{ props.pages || 0 }} PAGES</span>
    </div>
  </div>
</template>
