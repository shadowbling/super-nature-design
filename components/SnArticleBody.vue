<script setup lang="ts">
const props = defineProps<{ blocks: any[] }>()
const prepared = computed(() => {
  let h = 0
  return (props.blocks || []).map((b) => b?.t === 'h2' ? { ...b, id: 'sec-' + (++h) } : b)
})
</script>

<template>
  <div class="article-body">
    <template v-for="(b, i) in prepared" :key="i">
      <h2 v-if="b?.t === 'h2'" :id="b.id">{{ b.x }}</h2>
      <blockquote v-else-if="b?.t === 'quote'">{{ b.x }}</blockquote>
      <figure v-else-if="b?.t === 'image'"><img class="article-upload-image" :src="`/api/files/${b.fileId}/raw`" alt="文章附图" loading="lazy"></figure>
      <iframe v-else-if="b?.t === 'pdf'" class="article-upload-pdf" :src="`/api/files/${b.fileId}/raw`" title="PDF 原稿" style="width:100%;height:78vh;border:1px solid var(--rule)" />
      <div v-else-if="b?.t === 'fig'" v-html="b.x" />
      <p v-else-if="b?.t === 'p'" style="white-space:pre-line">{{ b.x }}</p>
      <p v-else-if="b?.x">{{ b.x }}</p>
    </template>
  </div>
</template>
