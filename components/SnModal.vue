<script setup lang="ts">
const props = defineProps<{ open: boolean; title?: string; wide?: boolean; large?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()
</script>

<template>
  <Teleport to="body">
    <!-- Dialogs close only through an explicit close/cancel button, never by an accidental outside click. -->
    <div v-if="props.open" class="modal-mask">
      <div class="modal" :class="{ 'modal--wide': props.wide, 'modal--xl': props.large }" role="dialog" aria-modal="true">
        <button class="modal__close" type="button" aria-label="关闭" @click="emit('close')"><SnIcon name="close" /></button>
        <h2 v-if="props.title">{{ props.title }}</h2>
        <slot />
      </div>
    </div>
  </Teleport>
</template>
