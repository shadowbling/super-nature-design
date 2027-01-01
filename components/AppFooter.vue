<template>
  <footer class="site-foot">
    <div class="container">
      <div class="foot-main">
        <div>
          <div class="foot-brand"><span class="brand-seal">SN</span><strong>SUPER NATURE</strong></div>
          <p class="foot-intro">为虚构世界建立可引用的坐标。一个由作者、读者与编辑共同维护的虚构设定文献库。</p>
          <p class="foot-fictional">本站所有文章、期刊、身份与事件均为虚构设定与创作示例，不构成真实出版物或学术记录。</p>
        </div>
        <div class="foot-col">
          <h4>探索</h4>
          <NuxtLink to="/library">文献库</NuxtLink>
          <NuxtLink to="/journals">季刊</NuxtLink>
          <NuxtLink to="/channels">频道</NuxtLink>
          <NuxtLink :to="{ path: '/library', query: { zone: 'D' } }">论战大厅</NuxtLink>
        </div>
        <div class="foot-col">
          <h4>参与</h4>
          <NuxtLink to="/publish">投稿</NuxtLink>
          <NuxtLink to="/manuscripts">我的稿件</NuxtLink>
          <NuxtLink to="/identities">身份管理</NuxtLink>
          <NuxtLink to="/favorites">收藏夹</NuxtLink>
          <NuxtLink to="/history">浏览历史</NuxtLink>
        </div>
        <div class="foot-col">
          <h4>关于</h4>
          <NuxtLink to="/about">关于本站</NuxtLink>
          <NuxtLink to="/about#scoring">评分规则</NuxtLink>
          <NuxtLink to="/about#faq">常见问题</NuxtLink>
          <NuxtLink to="/about#contact">联系编辑部</NuxtLink>
        </div>
      </div>
      <div class="foot-bottom">
        <span>© 2024–2027 Super Nature · 虚构设定文献库</span>
        <span class="fb-links">
          <NuxtLink to="/about#privacy">隐私</NuxtLink>
          <NuxtLink to="/about#terms">使用条款</NuxtLink>
          <NuxtLink to="/about#contact">联系编辑部</NuxtLink>
        </span>
      </div>
    </div>
  </footer>
</template>
