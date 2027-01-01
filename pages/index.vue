<script setup lang="ts">
const { data: home, error } = await useFetch<any>('/api/home')
const { data: postsData } = await useFetch<any>('/api/posts')
const posts = computed(() => (postsData.value?.items || []).slice(0, 4))
const call = computed(() => home.value?.currentCall || null)
const num = (n: any) => new Intl.NumberFormat('zh-CN').format(Number(n) || 0)
useHead({ title: '首页 · Super Nature', meta: [{ name: 'description', content: '把虚构世界，写成可被引用的文献。' }] })
</script>

<template>
  <div v-if="error" class="container section">
    <div class="panel"><p class="muted">首页数据加载失败，请稍后再试。</p></div>
  </div>
  <template v-else-if="home">
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <p class="eyebrow">FICTIONAL SETTING ARCHIVE · 虚构设定文献库</p>
          <h1>为虚构世界<br>建立<em>可引用</em>的坐标。</h1>
          <p class="lead">文学作品与影视作品中的虚幻设定，也应当有自己的设计理念、理论依据与文献脉络。在这里，作者上传设定，读者标注引用，编辑把它编成可以继续被写下去的档案。</p>
          <form class="hero-search" action="/library" method="get" role="search">
            <label class="hero-search__type">
              <select name="type" aria-label="检索类型">
                <option value="all">全部</option>
                <option value="title">标题</option>
                <option value="author">作者</option>
                <option value="no">文章编号</option>
                <option value="keyword">关键词</option>
              </select>
            </label>
            <input name="q" placeholder="搜一个设定、一个作者，或一段编号…" aria-label="搜索关键词">
            <button type="submit"><SnIcon name="search" />检索文献</button>
          </form>
          <nav class="hero-zones" aria-label="按分区浏览">
            <span>分区</span>
            <NuxtLink v-for="z in home.zones" :key="z.key" :to="{ path: '/library', query: { zone: z.key } }">{{ z.key }} · {{ z.name }}</NuxtLink>
          </nav>
          <div v-if="home.hotTags.length" class="hot-keywords">
            <span>热门检索</span>
            <NuxtLink v-for="tag in home.hotTags.slice(0, 5)" :key="tag.name" :to="{ path: '/library', query: { tag: tag.name } }">{{ tag.name }}</NuxtLink>
          </div>
          <div class="hero-stats">
            <div class="hero-stat"><b>{{ num(home.stats.articles) }}</b><span>篇公开文献</span></div>
            <div class="hero-stat"><b>{{ num(home.stats.authors) }}</b><span>位作者</span></div>
            <div class="hero-stat"><b>{{ num(home.stats.journals) }}</b><span>期季刊</span></div>
            <div class="hero-stat"><b>{{ num(home.stats.reads) }}</b><span>累计阅读</span></div>
          </div>
        </div>
        <aside class="hero-feature">
          <template v-if="call">
            <div class="feature-label"><span>本期季刊 · 征稿中</span><span>{{ call.issue }}</span></div>
            <SnCover :issue="call.issue" :season="call.season" :theme="call.theme" :en="call.en" :colors="call.colors" call />
            <div class="feature-caption">
              <h3>{{ call.theme }}</h3>
              <p>{{ call.intro }}</p>
              <p class="small muted" style="margin-top:8px">已收到 {{ call.submitted }} 篇应征 · {{ call.deadline ? '截稿 ' + call.deadline.replaceAll('-', '.') : '截稿日期待定' }}</p>
              <div class="feature-meta"><span>{{ call.season }}</span><NuxtLink class="text-link" to="/journals">查看征稿 <SnIcon name="arrow" /></NuxtLink></div>
            </div>
          </template>
          <template v-else>
            <div class="feature-label"><span>本期季刊</span></div>
            <div class="feature-caption"><h3>本期征稿暂未开启</h3><p>编辑部正在准备下一期内容，可以先浏览往期季刊。</p><div class="feature-meta"><NuxtLink class="text-link" to="/journals">查看季刊 <SnIcon name="arrow" /></NuxtLink></div></div>
          </template>
        </aside>
      </div>
    </section>

    <section class="section--tight">
      <div class="container">
        <div class="section-head">
          <div><p class="eyebrow">FIVE ZONES</p><h2>五个分区，五种写法</h2></div>
          <div class="side"><NuxtLink class="text-link" to="/library">进入文献库 <SnIcon name="arrow" /></NuxtLink></div>
        </div>
        <div class="zone-index">
          <NuxtLink v-for="z in home.zones" :key="z.key" class="zone-row" :to="{ path: '/library', query: { zone: z.key } }" :style="{ '--zone-ink': `var(--${z.color})` }">
            <div class="zone-letter">{{ z.key }}</div>
            <div><div class="z-title"><h3>{{ z.name }}</h3><span>{{ z.en }}</span></div><p>{{ z.desc }}</p></div>
            <div class="z-count"><b>{{ num(z.count) }}</b><span>篇文献 · 本周 +{{ z.week }}</span></div>
            <div class="z-go"><span class="text-link">浏览 <SnIcon name="arrow" /></span></div>
          </NuxtLink>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container home-split">
        <div>
          <div class="section-head">
            <div><p class="eyebrow">RECOMMENDED</p><h2>近期推荐</h2></div>
            <div class="side"><span class="small muted">按评分与阅读量综合推荐</span><NuxtLink class="text-link" to="/library">全部文献 <SnIcon name="arrow" /></NuxtLink></div>
          </div>
          <div class="article-list">
            <SnArticleRow v-for="(a, i) in home.recommended" :key="a.id" :article="a" :index="i + 1" />
          </div>
        </div>
        <aside class="home-side">
          <div class="panel">
            <div class="side-title"><h3>最近入库</h3><span>LATEST</span></div>
            <div class="latest-list">
              <div v-for="(a, i) in home.latest" :key="a.id" class="latest-item">
                <span class="n">{{ String(i + 1).padStart(2, '0') }}</span>
                <div><h4><NuxtLink :to="`/articles/${a.id}`">{{ a.title }}</NuxtLink></h4><div class="m">{{ a.no }} · {{ a.zoneInfo?.name || a.zone }}</div></div>
              </div>
            </div>
          </div>
          <div v-if="posts.length" class="panel">
            <div class="side-title"><h3>频道速递</h3><NuxtLink class="text-link" to="/channels">进入频道 <SnIcon name="arrow" /></NuxtLink></div>
            <div>
              <div v-for="p in posts.slice(0, 3)" :key="p.id" class="channel-post-row">
                <SnAvatar :name="p.author?.name" :color="p.author?.color" size="sm" />
                <div><h4><NuxtLink :to="`/channels/${p.id}`">{{ p.title }}</NuxtLink></h4><div class="m"><span>{{ p.author?.name }}</span><span>{{ p.comments }} 回复</span></div></div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>

    <section v-if="home.journals.length" class="section">
      <div class="container">
        <div class="section-head">
          <div><p class="eyebrow">QUARTERLY</p><h2>季刊</h2></div>
          <div class="side"><span class="small muted">往期与征稿</span><NuxtLink class="text-link" to="/journals">查看往期 <SnIcon name="arrow" /></NuxtLink></div>
        </div>
        <div class="journal-strip">
          <NuxtLink v-for="j in home.journals.slice(0, 3)" :key="j.id" class="issue-card" :to="`/journals/${j.id}`">
            <SnCover :issue="j.issue" :season="j.season" :theme="j.theme" :en="j.en" :colors="j.colors" :pages="j.pages" />
            <div class="issue-card__meta">
              <h3>{{ j.season }} · {{ j.theme }}</h3>
              <p>{{ j.intro }}</p>
              <div class="meta-row"><span>{{ j.issue }}</span><span>{{ j.articleCount }} 篇文章</span><span>{{ displayDate(j.date) }}</span></div>
            </div>
          </NuxtLink>
        </div>
      </div>
    </section>

    <section v-if="call" class="section--tight">
      <div class="container channel-preview">
        <div>
          <div class="section-head"><div><p class="eyebrow">CHANNEL</p><h2>频道里，先随便聊聊</h2></div><NuxtLink class="text-link" to="/channels">全部帖子 <SnIcon name="arrow" /></NuxtLink></div>
          <p class="lead" style="margin-bottom:20px">篇幅太小、算不上文章的内容，可以发在频道：吐槽、求助、灵感、失败设定，或者一句还没想清楚的暴论。</p>
          <div v-for="p in posts.slice(1, 4)" :key="p.id" class="channel-post-row">
            <SnAvatar :name="p.author?.name" :color="p.author?.color" size="sm" />
            <div><h4><NuxtLink :to="`/channels/${p.id}`">{{ p.title }}</NuxtLink></h4><div class="m"><span>{{ p.author?.name }}</span><span>{{ p.views }} 浏览</span><span>{{ p.comments }} 回复</span></div></div>
          </div>
        </div>
        <div>
          <div class="panel" style="padding:26px">
            <p class="eyebrow">OPEN CALL</p>
            <h3 style="font-size:24px;margin-bottom:8px">{{ call.season }}<br>「{{ call.theme }}」</h3>
            <p class="small muted" style="line-height:1.85;margin-bottom:18px">{{ call.intro }}<template v-if="call.deadline"> 截止 {{ call.deadline.replaceAll('-', '.') }}。</template></p>
            <div class="row-between small muted" style="margin-bottom:18px"><span>已收到 {{ call.submitted }} 篇应征</span><span>{{ call.daysLeft != null ? '还剩 ' + call.daysLeft + ' 天' : '征稿进行中' }}</span></div>
            <NuxtLink class="btn btn--block" :to="{ path: '/publish', query: { journal: call.id } }">应征本期季刊</NuxtLink>
            <div class="divider-text" style="margin:18px 0">或者</div>
            <NuxtLink class="text-link" to="/journals">先看看征稿要求 <SnIcon name="arrow" /></NuxtLink>
          </div>
        </div>
      </div>
    </section>
  </template>
</template>
