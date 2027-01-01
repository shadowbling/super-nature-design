<script setup lang="ts">
import { zoneOf } from '~/shared/site'
const props = defineProps<{ zone: string }>()
const z = computed(() => zoneOf(props.zone))
</script>

<template>
  <span :class="['zone-tag', String(z.key).toLowerCase()]"><b>{{ z.key }}</b>{{ z.name }}</span>
</template>
