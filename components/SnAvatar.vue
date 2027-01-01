<script setup lang="ts">
const props = defineProps<{ name?: string; color?: string; size?: string }>()
</script>

<template>
  <span :class="['avatar', props.color || 'c1', props.size ? 'avatar--' + props.size : '']" aria-hidden="true">{{ String(props.name || '?').slice(0, 1) }}</span>
</template>
