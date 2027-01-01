<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const { toast } = useToast()
const requestFetch = useRequestFetch()
const { data, error, refresh } = await useAsyncData('identities', () => requestFetch<any>('/api/identities'))
const form = reactive({ name: '', bio: '' })
const saving = ref(false)
useHead({ title: '身份管理 · Super Nature' })
async function createIdentity() {
  if (form.name.trim().length < 2) return toast('身份名称至少 2 个字', 'warn')
  saving.value = true
  try {
    await $fetch('/api/identities', { method: 'POST', body: { name: form.name.trim(), bio: form.bio.trim() } })
    form.name = ''; form.bio = ''
    toast('虚拟身份已创建')
    await refresh()
  } catch (e) { toast(errorMessage(e), 'error') } finally { saving.value = false }
}
</script>

<template>
  <section class="page-head" style="padding-bottom:22px">
    <div class="container"><p class="eyebrow">IDENTITIES / 身份管理</p><h1 class="page-title" style="font-size:clamp(30px,3vw,38px)">一个人，也可以有几种署名。</h1><p class="lead">投稿、评论与论战可以使用本尊或虚拟身份。A 区只允许本尊身份，D 区要求与论战目标文章的作者身份类别一致。</p></div>
  </section>
  <div class="container identity-layout">
    <div>
      <div v-if="error" class="panel"><p class="muted">身份加载失败：{{ errorMessage(error) }}</p></div>
      <div v-else class="identity-grid">
        <div v-for="i in (data?.items || [])" :key="i.id" class="panel identity-card">
          <div class="row" style="gap:12px"><SnAvatar :name="i.name" :color="i.color" size="lg" /><div><h3>{{ i.name }}</h3><div class="tiny muted">{{ i.kind === 'self' ? '本尊身份' : '虚拟身份' }} · 加入于 {{ i.since }}</div></div></div>
          <p class="small muted" style="line-height:1.8;margin-top:12px">{{ i.desc || '尚未填写简介。' }}</p>
          <div class="row-between" style="margin-top:14px"><span class="tiny muted">{{ i.works }} 篇公开文献</span><span class="badge badge--ink">{{ i.frozenAt ? '已冻结' : '可用' }}</span></div>
        </div>
      </div>
    </div>
    <aside class="publish-side">
      <div class="panel">
        <h4>新建虚拟身份</h4>
        <div class="field"><label for="identity-name">名称</label><input id="identity-name" v-model="form.name" class="input" maxlength="24" placeholder="例如：某位古神"></div>
        <div class="field"><label for="identity-bio">简介</label><textarea id="identity-bio" v-model="form.bio" class="textarea" rows="4" maxlength="500" placeholder="这个身份写什么、关注什么？" /></div>
        <button class="btn btn--accent btn--block" type="button" :disabled="saving" @click="createIdentity">{{ saving ? '创建中…' : '创建虚拟身份' }}</button>
        <p class="hint" style="margin-top:10px">虚拟身份用于投稿、评论和论战署名，不代表可以绕过 A 区本尊要求。</p>
      </div>
    </aside>
  </div>
</template>
