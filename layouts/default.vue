<script setup lang="ts">
const auth = useAuth()
if (!auth.loaded.value) await auth.refresh()
</script>

<template>
  <div class="sn-app">
    <AppHeader />
    <main id="main">
      <slot />
    </main>
    <AppFooter />
    <ToastHost />
  </div>
</template>
