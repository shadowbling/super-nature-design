<script setup lang="ts">
const { data } = await useFetch<any>('/api/home')
const scoring = computed(() => data.value?.scoring || { k: 12.5, c: 15, gold: 8, warn: -5, lock: -8, min: 5 })
const zones = computed<any[]>(() => data.value?.zones || [])
useHead({ title: '关于 · Super Nature', meta: [{ name: 'description', content: 'Super Nature 是一个虚构设定文献库，采用可引用的文献格式保存设定、评论与回应。' }] })
</script>

<template>
  <section class="page-head" style="padding-bottom:24px">
    <div class="container"><p class="eyebrow">ABOUT / 关于</p><h1 class="page-title" style="font-size:clamp(32px,4vw,50px)">虚构世界，<br>也值得有文献。</h1><p class="lead">Super Nature 是一个虚构设定文献库。我们相信，文学作品与影视作品中的虚幻设定，同样有自己的设计理念、理论依据与引用脉络。这里不是一个“设定百科”，而是一套让设定可以被标注、被反驳、被继续写下去的基础设施。</p></div>
  </section>
  <div class="container container-narrow about-content">
    <div class="panel">
      <h2>为什么要有这个站</h2>
      <p>现实世界的设定有理论依据，也有文献可查。虚构世界的设定同样需要被认真对待：它决定了人物为什么做出选择，冲突为什么成立，读者为什么愿意相信。我们想把这种“可信”积累下来，而不是让每一代作者从零开始。</p>
      <p>因此，本站借用学术文献库的形式：文章有编号、有摘要、有关键词、有引用关系；但它不假装自己是学术期刊。它更像一个认真归档的编辑部，允许暴论、允许虚构身份、允许在评论区吵起来。</p>
      <p>本站所有文章、期刊、身份与事件均为虚构设定与创作示例，不构成真实出版物或学术记录。</p>
    </div>

    <div id="scoring" class="panel">
      <p class="eyebrow">SCORING / 评分规则</p>
      <h2>让评分成为可解释的规则。</h2>
      <p class="lead">所有文章使用同一套评分公式。前台显示一位小数；判定精品、预警或锁定时，使用未四舍五入的原始数值。评分随有效赞踩实时计算；管理员调整评分规则后，已发布文章会按新规则重算。</p>
      <div class="scoring-formula">Score = K × (U − D) / (U + D + C)</div>
      <div class="form-grid" style="margin-top:16px">
        <div class="panel" style="background:var(--surface-2)"><strong>K = {{ scoring.k }}</strong><p class="small muted">刻度系数，决定分数上限</p></div>
        <div class="panel" style="background:var(--surface-2)"><strong>C = {{ scoring.c }}</strong><p class="small muted">平滑常数，避免早期票数波动过大</p></div>
      </div>
      <dl class="data-list" style="margin-top:16px">
        <div class="data-row"><dt>精品</dt><dd>S &gt; {{ scoring.gold }} 且有效票数 ≥ {{ scoring.min }}</dd></div>
        <div class="data-row"><dt>预警</dt><dd>S &lt; {{ scoring.warn }} 且有效票数 ≥ {{ scoring.min }}</dd></div>
        <div class="data-row"><dt>锁定</dt><dd>S &lt; {{ scoring.lock }} 且有效票数 ≥ {{ scoring.min }}</dd></div>
        <div class="data-row"><dt>新稿</dt><dd>有效总票数少于 {{ scoring.min }} 时显示新稿</dd></div>
      </dl>
      <p class="small muted" style="margin-top:12px;line-height:1.85">有效总票数少于 {{ scoring.min }} 时，分数照常计算并显示，但不触发精品、预警、锁定中的任何一项，避免新稿被一两个早期票误伤。点赞与点踩按钮均计为有效票；不能给自己的文章投票。</p>
    </div>

    <div id="zones" class="panel">
      <p class="eyebrow">ZONES / 分区与身份</p>
      <h2>五个分区，五种写法。</h2>
      <div class="about-zones">
        <div v-for="z in zones" :key="z.key" class="about-zone"><span class="zone-letter">{{ z.key }}</span><div><h3>{{ z.name }} <small>{{ z.en }}</small></h3><p>{{ z.desc }}</p><span class="tiny muted">{{ z.note }}</span></div></div>
      </div>
    </div>

    <div id="faq" class="panel">
      <p class="eyebrow">FAQ / 常见问题</p>
      <h2>关于投稿与引用。</h2>
      <h3>为什么投稿后文章没有立刻公开？</h3>
      <p>投稿会先进入对应分区的审核队列。审核通过后才会进入文献库。你可以在“我的稿件”查看待审核、已退回、已发布与审核意见。</p>
      <h3>AI 可以代替审核吗？</h3>
      <p>站点坚持由编辑部的管理员审核。评分用于辅助判断，不自动替代人工审核。</p>
      <h3>引用版本会变化吗？</h3>
      <p>引用关系会记录目标文章当时的版本号；文章被修改后，修订记录会保留在文章页。文章被锁定、隐藏或尚未公开时，普通读者不能通过公开接口访问。</p>
      <h3>为什么上传正文文件还要填写正文？</h3>
      <p>正文或正文文件至少需要一项。文件会被解析为可读内容；PDF 和图片会以附件的展示。上传文件与数据库中的文章、文件记录绑定，不能引用其他账号上传的文件。</p>
    </div>

    <div id="privacy" class="panel"><p class="eyebrow">PRIVACY</p><h2>隐私</h2><p>我们保存你主动提交的账号资料、投稿、评论、收藏与浏览记录，用于提供站点功能。除管理员审核、安全与法律要求外，不会将这些信息用于其他用途。你可以在设置中修改密码，从而退出所有已登录会话。</p></div>
    <div id="terms" class="panel"><p class="eyebrow">TERMS</p><h2>使用条款</h2><p>你在本站发布的内容应当是你拥有权利或获准发布的内容。转载、翻译文章必须填写原文链接。本站的文章、期刊与身份均为虚构示例；请勿把站点内容当作真实学术文献引用。</p></div>
    <div id="contact" class="panel"><p class="eyebrow">CONTACT</p><h2>联系编辑部</h2><p>投稿审核、举报申诉与季刊应征都可以通过站内消息联系编辑部。登录后可在“消息通知”查看来自编辑部的处理结果。</p></div>
  </div>
</template>
