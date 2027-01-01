<script setup lang="ts">
const { toasts, remove } = useToast()
</script>

<template>
  <Teleport to="body">
    <div v-if="toasts.length" class="toast-wrap">
      <div v-for="t in toasts" :key="t.id" class="toast" :class="t.kind" role="status" @click="remove(t.id)">
        {{ t.message }}
      </div>
    </div>
  </Teleport>
</template>
