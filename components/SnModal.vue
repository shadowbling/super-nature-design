<script setup lang="ts">
const props = defineProps<{ open: boolean; title?: string; wide?: boolean; large?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div v-if="props.open" class="modal-mask" @click.self="emit('close')">
      <div class="modal" :class="{ 'modal--wide': props.wide, 'modal--xl': props.large }" role="dialog" aria-modal="true">
        <button class="modal__close" type="button" aria-label="关闭" @click="emit('close')"><SnIcon name="close" /></button>
        <h2 v-if="props.title">{{ props.title }}</h2>
        <slot />
      </div>
    </div>
  </Teleport>
</template>
