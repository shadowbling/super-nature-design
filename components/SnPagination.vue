<script setup lang="ts">
const props = defineProps<{ total: number; page: number; pages: number }>()
const emit = defineEmits<{ (e: 'change', page: number): void }>()
const items = computed(() => {
  const pages = Math.max(1, props.pages)
  const current = props.page
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  if (current <= 4) return [1, 2, 3, 4, 5, 'gap', pages]
  if (current >= pages - 3) return [1, 'gap', pages - 4, pages - 3, pages - 2, pages - 1, pages]
  return [1, 'gap', current - 1, current, current + 1, 'gap', pages]
})
</script>

<template>
  <div v-if="pages > 1" class="pagination">
    <button class="page-btn page-btn--prev" type="button" :disabled="page <= 1" aria-label="上一页" @click="emit('change', page - 1)"><SnIcon name="chevron" /></button>
    <template v-for="(item, idx) in items" :key="String(item) + idx">
      <span v-if="item === 'gap'" class="page-gap">…</span>
      <button v-else class="page-btn" :class="{ 'is-current': item === page }" type="button" @click="emit('change', Number(item))">{{ String(item).padStart(2, '0') }}</button>
    </template>
    <button class="page-btn page-btn--next" type="button" :disabled="page >= pages" aria-label="下一页" @click="emit('change', page + 1)"><SnIcon name="chevron" /></button>
    <span class="page-total">共 {{ total }} 条 · {{ page }} / {{ pages }}</span>
  </div>
</template>
