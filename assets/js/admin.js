/* ============================================================
   Admin console — shell + ten modules
   ============================================================ */
(function () {
  const SN = window.SN;
  const d = SN.data;
  const admin = d.admin;

  const pages = {
    dashboard: { title: '仪表盘', kicker: 'OVERVIEW', desc: '今日站点概况与待处理事项。' },
    review: { title: '审核队列', kicker: 'REVIEW QUEUE', desc: '文章初审、终审与分区调整。' },
    articles: { title: '文章管理', kicker: 'CONTENT', desc: '全部文章、状态与批量操作。' },
    users: { title: '用户与身份', kicker: 'MEMBERS', desc: '账号、身份、封禁与限流。' },
    community: { title: '举报与申诉', kicker: 'COMMUNITY', desc: '举报工单、申诉复核与社区处置。' },
    journals: { title: '季刊管理', kicker: 'QUARTERLY', desc: '期目、征稿、收录与发布。' },
    scoring: { title: '评分与规则', kicker: 'SCORING', desc: '评分参数、阈值与版本记录。' },
    messages: { title: '消息公告', kicker: 'MESSAGES', desc: '站内信、公告与审核通知。' },
    audit: { title: '审计日志', kicker: 'AUDIT', desc: '所有管理操作的不可变记录。' },
    roles: { title: '管理员与权限', kicker: 'PERMISSIONS', desc: '角色、权限矩阵与成员。' }
  };

  const navGroups = [
    { label: '概览', items: [['dashboard', '仪表盘', 'chart']] },
    { label: '内容', items: [['review', '审核队列', 'file', 18], ['articles', '文章管理', 'layers'], ['journals', '季刊管理', 'folder']] },
    { label: '社区', items: [['community', '举报与申诉', 'flag', 7], ['users', '用户与身份', 'users']] },
    { label: '系统', items: [['scoring', '评分与规则', 'chart'], ['messages', '消息公告', 'message'], ['audit', '审计日志', 'audit'], ['roles', '管理员与权限', 'role']] }
  ];

  const sidebar = () => `
    <aside class="admin-side" id="admin-side">
      <a class="admin-brand" href="../index.html"><span class="seal">SN</span><div><strong>SUPER NATURE</strong><span>ADMIN CONSOLE</span></div></a>
      <nav class="admin-nav" aria-label="后台导航">
        ${navGroups.map((g) => `<div class="nav-group"><div class="nav-group__label">${g.label}</div>${g.items.map(([k, label, icon, n]) => `<a class="side-link${k === current ? ' is-active' : ''}" href="${k}.html">${SN.icon(icon)}<span>${label}</span>${n ? `<span class="n">${n}</span>` : ''}</a>`).join('')}</div>`).join('')}
      </nav>
      <div class="admin-side__foot">${SN.avatar('用户10086', 'c1', 'sm')}<div class="who"><strong>用户10086</strong><span>SUPER ADMIN</span></div><a href="../index.html">前台</a></div>
    </aside>`;

  const topbar = () => `
    <header class="admin-top">
      <button class="icon-btn admin-menu-btn" type="button" data-admin-menu aria-label="打开菜单">${SN.icon('menu')}</button>
      <div class="admin-crumb"><span>管理后台</span><span>/</span><b>${pages[current].title}</b></div>
      <label class="admin-top__search">${SN.icon('search')}<input placeholder="搜索文章、用户、工单…" aria-label="后台搜索"></label>
      <div class="admin-top__actions">
        <a class="icon-btn" href="../index.html" title="返回前台">${SN.icon('external')}</a>
        <a class="icon-btn" href="messages.html" title="消息">${SN.icon('bell')}<span class="badge-dot"></span></a>
        ${SN.avatar('用户10086', 'c1', 'sm')}
      </div>
    </header>`;

  const pageHead = (actions) => `<div class="admin-page-head"><div><div class="kicker">${pages[current].kicker}</div><h1>${pages[current].title}</h1><p>${pages[current].desc}</p></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;

  const card = (title, sub, body, actions, flush) => `<section class="a-card"><div class="a-card__head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</div><div class="a-card__body${flush ? ' a-card__body--flush' : ''}">${body}</div></section>`;

  const kpi = (label, num, foot, icon) => `<div class="kpi"><div class="kpi__label"><span>${label}</span>${SN.icon(icon)}</div><div class="kpi__num">${num}</div><div class="kpi__foot">${foot}</div></div>`;

  const statusBadge = (s) => {
    if (s === '精品') return '<span class="badge badge--gold">精品</span>';
    if (s === '预警') return '<span class="badge">预警</span>';
    if (s === '锁定') return '<span class="badge">锁定</span>';
    if (s === '待审核') return '<span class="badge badge--ink">待审核</span>';
    if (s === '正常') return '<span class="badge badge--pine">正常</span>';
    return `<span class="badge badge--ink">${s}</span>`;
  };

  function renderDashboard() {
    const weeks = [42, 55, 48, 66, 72, 58, 81, 76, 92, 88, 104, 96];
    const weeks2 = [31, 40, 38, 49, 55, 44, 62, 59, 71, 68, 82, 76];
    const max = Math.max(...weeks, ...weeks2);
    return `${pageHead(`<a class="btn btn--ghost btn--sm" href="review.html">${SN.icon('file')}进入审核队列</a><button class="btn btn--sm" data-export>${SN.icon('download')}导出周报</button>`)}
      <div class="kpi-grid">
        ${kpi('待审核', admin.metrics.pending, `<b>${admin.metrics.pendingDelta}</b> 较昨日`, 'file')}
        ${kpi('今日投稿', admin.metrics.today, `<b>${admin.metrics.todayDelta}</b> 较上周同期`, 'upload')}
        ${kpi('待处理举报', admin.metrics.reports, `<b class="danger">${admin.metrics.reportsDelta}</b> 较昨日`, 'flag')}
        ${kpi('今日活跃', SN.num(admin.metrics.active), `<b>${admin.metrics.activeDelta}</b> 较上周`, 'users')}
      </div>
      <div class="dash-grid">
        ${card('投稿与通过', '近 12 周 · 每周一统计', `<div class="chart">${weeks.map((v, i) => `<div class="chart__col"><div class="chart__bars"><span class="chart__bar" style="height:${v / max * 100}%"></span><span class="chart__bar chart__bar--alt" style="height:${weeks2[i] / max * 100}%"></span></div><span class="chart__x">W${i + 1}</span></div>`).join('')}</div><div class="chart-legend"><span><i style="background:var(--pine)"></i>投稿</span><span><i style="background:var(--accent)"></i>通过</span></div>`, `<span class="status status--ok">实时</span>`)}
        ${card('审核队列', '按等待时长排序', `<div class="queue-mini">${admin.queue.slice(0, 5).map((q) => `<a class="queue-mini__item" href="review.html">${SN.zoneTag(q.zone)}<div class="t"><strong>${SN.esc(q.title)}</strong><span>${SN.esc(q.no)} · ${SN.esc(q.author)}</span></div><span class="time">${q.time}</span></a>`).join('')}</div>`, `<a class="text-link" href="review.html">全部 ${SN.icon('arrow')}</a>`, true)}
      </div>
      <div class="dash-grid">
        ${card('最近操作', '来自审计日志', `<div class="activity">${admin.audit.slice(0, 6).map((l) => `<div class="activity__item"><span class="activity__dot ${l.type === 'ok' ? 'ok' : l.type === 'danger' ? 'accent' : ''}"></span><div><p>${SN.esc(l.actor)} · ${SN.esc(l.action)} <strong style="font-weight:500">${SN.esc(l.target)}</strong></p><span>${l.time} · ${SN.esc(l.detail)}</span></div></div>`).join('')}</div>`, `<a class="text-link" href="audit.html">审计日志 ${SN.icon('arrow')}</a>`, true)}
        ${card('分区分布', '本周新增投稿', `<div>${d.zones.map((z) => `<div style="padding:7px 0"><div class="row-between" style="font-size:10px;margin-bottom:4px"><span>${z.key} · ${z.name}</span><span class="mono" style="color:var(--ink-3)">${z.week}</span></div><div class="progress"><span style="width:${Math.round(z.week / 100 * 100)}%;background:var(--${z.color})"></span></div></div>`).join('')}</div>`)}
      </div>`;
  }

  function renderReview() {
    const q = admin.queue[selectedQueue];
    return `${pageHead(`<button class="btn btn--ghost btn--sm" data-refresh>${SN.icon('refresh')}刷新</button><button class="btn btn--sm" data-bulk>${SN.icon('check')}批量通过</button>`)}
      <div class="review-layout">
        <section class="a-card">
          <div class="a-tabs"><button class="a-tab is-active">待初审 <span class="n">12</span></button><button class="a-tab">待终审 <span class="n">6</span></button><button class="a-tab">已通过 <span class="n">24</span></button></div>
          <div class="a-toolbar"><label class="a-search">${SN.icon('search')}<input placeholder="搜索编号、标题…" id="review-search"></label><span class="grow"></span><span class="tiny muted">按等待时长</span></div>
          <div class="review-queue" id="review-queue">${admin.queue.map((it, i) => `<button class="queue-item${i === selectedQueue ? ' is-active' : ''}" data-queue="${i}"><div class="queue-item__top">${SN.zoneTag(it.zone)}<span class="no">${it.no}</span></div><h3>${SN.esc(it.title)}</h3><p>${SN.esc(it.author)} · ${it.kind} · ${it.words} 字</p><div class="queue-item__foot"><span>${it.tags.join(' / ')}</span><span>${it.time}</span></div></button>`).join('')}</div>
        </section>
        <section class="a-card review-doc">
          <div class="review-doc__head">
            <div class="top">${SN.zoneTag(q.zone)}<span class="badge badge--ink">${q.kind}身份</span><span class="status status--warn">等待初审 · 46 分钟</span><span class="mono tiny" style="margin-left:auto">${q.no}</span></div>
            <h2>${SN.esc(q.title)}</h2>
            <div class="meta"><span>${SN.esc(q.author)}</span><span>·</span><span>${q.words} 字</span><span>·</span><span>${q.tags.join(' / ')}</span></div>
          </div>
          <div class="review-doc__body">
            <h3>摘要</h3><p>本文讨论 ${SN.esc(q.tags[0])} 在当前投稿生态中的位置。作者认为，真正的问题不是设定太多，而是设定与叙事之间缺少可被读者感知的代价；当设定不再承担选择，它就会退化为一份无人使用的地图。</p>
            <h3>正文节选</h3><p>如果把最近两年的投稿按“设定集 / 论文 / 观点”三类粗分，会发现一个不太健康的结构：设定集越来越多，论文越来越少，观点则集中在少数几个热门题材上。</p><p>这并不完全是作者的问题。设定集的门槛低、反馈快，且容易被引用；论文需要论证，观点需要承担被反驳的风险。平台如果只在推荐位上奖励前者，就会得到更多前者。</p><blockquote>“可引用”不是“可以被放进百科”，而是“可以被后来者拿去做点什么”。</blockquote><p>因此，编辑在审核时或许应该多问一句：这篇文章的设定，能否支撑一个具体的叙事选择？如果不能，它可能更适合留在频道，而不是文献库。</p>
          </div>
          <div class="review-side">
            <dl class="data-list"><div class="data-row"><dt>投稿分区</dt><dd>${q.zone} 区 · ${SN.zone(q.zone).name}</dd></div><div class="data-row"><dt>身份类别</dt><dd>${q.kind} · 符合分区要求</dd></div><div class="data-row"><dt>原创声明</dt><dd>原创 · 引用 2 篇</dd></div><div class="data-row"><dt>文件</dt><dd>原稿.pdf · 2.4 MB</dd></div></dl>
            <dl class="data-list"><div class="data-row"><dt>自动检查</dt><dd><span class="status status--ok">查重 3%</span></dd></div><div class="data-row"><dt>格式</dt><dd>标题 / 摘要 / 关键词完整</dd></div><div class="data-row"><dt>敏感内容</dt><dd><span class="status status--ok">未发现</span></dd></div></dl>
          </div>
          <div style="padding:0 24px 14px"><textarea class="textarea" placeholder="审核意见（可选，会通过站内信发送给作者）" style="min-height:64px;font-size:11px"></textarea></div>
          <div class="review-doc__foot"><button class="btn btn--ghost btn--sm" data-review-action="reject">拒绝</button><button class="btn btn--ghost btn--sm" data-review-action="return">退回修改</button><button class="btn btn--ghost btn--sm" data-review-action="down">降区至 B</button><span class="grow"></span><button class="btn btn--sm" data-review-action="pass">通过并发布</button></div>
        </section>
      </div>`;
  }

  function renderArticles() {
    const rows = d.articles.filter((a) => a.status !== '待审核').slice(0, 12);
    return `${pageHead(`<button class="btn btn--ghost btn--sm" data-export>${SN.icon('download')}导出 CSV</button><button class="btn btn--sm" data-new-article>${SN.icon('plus')}新建文章</button>`)}
      <section class="a-card">
        <div class="a-tabs"><button class="a-tab is-active">全部 <span class="n">${d.articles.length}</span></button><button class="a-tab">已发布 <span class="n">16</span></button><button class="a-tab">待审核 <span class="n">2</span></button><button class="a-tab">预警 <span class="n">2</span></button><button class="a-tab">锁定 <span class="n">1</span></button></div>
        <div class="a-table-toolbar"><div class="left"><label class="a-search">${SN.icon('search')}<input placeholder="搜索标题或编号…" id="article-search"></label><select class="a-select"><option>全部分区</option><option>A 区</option><option>B 区</option><option>C 区</option><option>D 区</option><option>E 区</option></select><select class="a-select"><option>全部状态</option><option>精品</option><option>正常</option><option>预警</option><option>锁定</option></select></div><div class="right"><span class="tiny muted">已选 0 项</span><button class="btn btn--ghost btn--sm" disabled>批量操作</button></div></div>
        <div class="a-table table-wrap"><table class="table"><thead><tr><th style="width:24px"><input type="checkbox" aria-label="全选"></th><th>编号</th><th>标题</th><th>分区</th><th>作者</th><th class="num">评分</th><th>状态</th><th>更新</th><th class="actions">操作</th></tr></thead><tbody id="article-rows">${rows.map((a) => {
          const st = SN.statusOf(a.up, a.down);
          return `<tr><td><input type="checkbox" aria-label="选择"></td><td class="mono" style="font-size:9px;white-space:nowrap">${SN.esc(a.no)}</td><td><span class="strong">${SN.esc(a.title)}</span><span class="sub">${SN.esc(a.author.name)} · ${a.views} 阅读</span></td><td>${SN.zoneTag(a.zone)}</td><td>${SN.esc(a.author.name)}</td><td class="num">${st.score.toFixed(1)}</td><td>${statusBadge(a.status)}</td><td class="mono" style="font-size:9px;color:var(--ink-4)">${SN.date(a.date)}</td><td class="actions"><button class="btn btn--quiet btn--sm" data-view-article="${a.id}">查看</button><button class="btn btn--quiet btn--sm" data-more>⋯</button></td></tr>`;
        }).join('')}</tbody></table></div>
        <div class="a-pagination"><span>共 ${d.articles.length} 条 · 每页 12 条</span><div class="pages"><button class="page-btn" disabled>‹</button><button class="page-btn is-current">1</button><button class="page-btn">2</button><button class="page-btn">›</button></div></div>
      </section>`;
  }

  function renderUsers() {
    const rows = admin.usersAdmin;
    return `${pageHead(`<button class="btn btn--ghost btn--sm" data-export>${SN.icon('download')}导出</button><button class="btn btn--sm" data-invite>${SN.icon('plus')}邀请管理员</button>`)}
      <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:12px">
        ${kpi('注册用户', '12,846', '<b>+8.6%</b> 本月', 'users')}
        ${kpi('作者', '2,317', '<b>+4.2%</b> 本月', 'edit')}
        ${kpi('身份总数', '3,684', '<b>+6.1%</b> 本月', 'layers')}
        ${kpi('限流 / 封禁', '23', '<b class="danger">+3</b> 本周', 'shield')}
      </div>
      <section class="a-card">
        <div class="a-tabs"><button class="a-tab is-active">全部用户 <span class="n">12,846</span></button><button class="a-tab">作者 <span class="n">2,317</span></button><button class="a-tab">管理员 <span class="n">14</span></button><button class="a-tab">限流 / 封禁 <span class="n">23</span></button></div>
        <div class="a-table-toolbar"><div class="left"><label class="a-search">${SN.icon('search')}<input placeholder="搜索昵称、用户名或邮箱…"></label><select class="a-select"><option>全部角色</option><option>管理员</option><option>编辑</option><option>作者</option><option>读者</option></select></div><div class="right"><span class="tiny muted">按最近活跃排序</span></div></div>
        <div class="a-table table-wrap"><table class="table"><thead><tr><th>用户</th><th>用户名</th><th>角色</th><th class="num">身份</th><th class="num">作品</th><th>状态</th><th>加入</th><th>最近活跃</th><th class="actions">操作</th></tr></thead><tbody>${rows.map((u) => `<tr><td><div class="row" style="gap:8px">${SN.avatar(u.name, 'c1', 'sm')}<span class="strong">${SN.esc(u.name)}</span></div></td><td class="mono" style="font-size:9px">@${SN.esc(u.handle)}</td><td>${SN.esc(u.role)}</td><td class="num">${u.identities}</td><td class="num">${u.works}</td><td>${u.status === '正常' ? '<span class="status status--ok">正常</span>' : '<span class="status status--warn">限流</span>'}</td><td class="mono" style="font-size:9px;color:var(--ink-4)">${u.joined}</td><td class="mono" style="font-size:9px;color:var(--ink-4)">${u.last}</td><td class="actions"><button class="btn btn--quiet btn--sm" data-user="${u.id}">详情</button><button class="btn btn--quiet btn--sm" data-mute>限流</button></td></tr>`).join('')}</tbody></table></div>
        <div class="a-pagination"><span>共 12,846 位用户 · 每页 20 条</span><div class="pages"><button class="page-btn" disabled>‹</button><button class="page-btn is-current">1</button><button class="page-btn">2</button><button class="page-btn">3</button><button class="page-btn">›</button></div></div>
      </section>`;
  }

  function renderCommunity() {
    const reports = admin.reports;
    return `${pageHead(`<button class="btn btn--ghost btn--sm" data-export>${SN.icon('download')}导出工单</button>`)}
      <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:12px">
        ${kpi('待处理举报', '7', '<b class="danger">2</b> 高优先级', 'flag')}
        ${kpi('待复核申诉', '4', '<b>+1</b> 今日新增', 'audit')}
        ${kpi('本周处理', '38', '<b>92%</b> 24h 内', 'check')}
        ${kpi('平均处理时长', '6.2h', '<b>-1.4h</b> 较上周', 'clock')}
      </div>
      <section class="a-card">
        <div class="a-tabs"><button class="a-tab is-active">举报工单 <span class="n">7</span></button><button class="a-tab">申诉复核 <span class="n">4</span></button><button class="a-tab">已处理 <span class="n">128</span></button></div>
        <div class="a-toolbar"><label class="a-search">${SN.icon('search')}<input placeholder="搜索工单号、目标或举报人…"></label><select class="a-select"><option>全部类型</option><option>违规内容</option><option>分区不符</option><option>转载未声明</option><option>评分异常</option></select><select class="a-select"><option>全部优先级</option><option>高</option><option>中</option><option>低</option></select><span class="grow"></span><span class="tiny muted">按优先级与时间</span></div>
        <div class="a-table table-wrap"><table class="table"><thead><tr><th>工单号</th><th>目标</th><th>类型</th><th>举报人</th><th>理由</th><th>优先级</th><th>状态</th><th>时间</th><th class="actions">操作</th></tr></thead><tbody>${reports.map((r) => `<tr><td class="mono" style="font-size:9px">${r.id}</td><td><span class="strong">${SN.esc(r.target)}</span></td><td>${SN.esc(r.type)}</td><td>${SN.esc(r.reporter)}</td><td style="max-width:280px"><span class="sub" style="margin:0;color:var(--ink-3);font-size:9.5px;white-space:normal;line-height:1.5">${SN.esc(r.reason)}</span></td><td>${r.priority === '高' ? '<span class="badge">高</span>' : r.priority === '中' ? '<span class="badge badge--gold">中</span>' : '<span class="badge badge--ink">低</span>'}</td><td>${r.status === '待处理' ? '<span class="status status--warn">待处理</span>' : r.status === '处理中' ? '<span class="status">处理中</span>' : '<span class="status status--ok">已处理</span>'}</td><td class="mono" style="font-size:9px;color:var(--ink-4)">${r.time}</td><td class="actions"><button class="btn btn--quiet btn--sm" data-report="${r.id}">处理</button></td></tr>`).join('')}</tbody></table></div>
        <div class="a-pagination"><span>共 7 条待处理</span><div class="pages"><button class="page-btn" disabled>‹</button><button class="page-btn is-current">1</button><button class="page-btn">›</button></div></div>
      </section>`;
  }

  function renderJournals() {
    return `${pageHead(`<button class="btn btn--ghost btn--sm" data-export>${SN.icon('download')}导出目录</button><button class="btn btn--sm" data-new-issue>${SN.icon('plus')}新建期目</button>`)}
      <div class="dash-grid" style="grid-template-columns:1.3fr .7fr">
        ${card('当前征稿', '2027 春季刊 · 传承与误读', `<div class="row-between"><div><h3 style="font-size:22px;margin-bottom:6px">传承与误读</h3><p class="small muted" style="max-width:52ch;line-height:1.8">${SN.esc(d.currentCall.intro)}</p><div class="row" style="margin-top:12px"><span class="status status--ok">征稿中</span><span class="tiny muted">截止 ${d.currentCall.deadline}</span><span class="tiny muted">剩余 ${d.currentCall.daysLeft} 天</span></div></div><div style="text-align:right"><div class="kpi__num" style="font-size:38px">186</div><div class="tiny muted">篇应征</div></div></div><div class="progress" style="margin-top:16px"><span style="width:62%"></span></div>`, `<a class="text-link" href="review.html">查看应征 ${SN.icon('arrow')}</a>`, false)}
        ${card('本期收录', '2026 冬季刊 · 边界与代价', `<div class="row" style="gap:14px"><div style="width:108px;flex:none">${SN.cover(d.journals[0])}</div><div><div class="status status--ok">已发布</div><p class="small muted" style="margin-top:8px;line-height:1.8">6 篇文章 · 208 页 · 编辑 ${d.journals[0].editor}</p><a class="text-link" href="../journal.html?id=${d.journals[0].id}" style="margin-top:8px">查看前台 ${SN.icon('arrow')}</a></div></div>`, '', false)}
      </div>
      <div style="height:12px"></div>
      ${card('全部期目', '按出刊时间倒序', `<div class="admin-issue-grid">${d.journals.map((j) => `<div class="admin-issue-card"><div style="width:92px;flex:none">${SN.cover(j)}</div><div><div class="row" style="gap:6px;margin-bottom:5px"><span class="badge badge--pine">已发布</span><span class="tiny muted">${SN.date(j.date)}</span></div><h3 style="font-size:15px;margin-bottom:4px">${SN.esc(j.season)}</h3><p class="tiny muted" style="line-height:1.6">${SN.esc(j.theme)} · ${j.articles.length} 篇 · ${j.pages} 页</p><div class="row" style="margin-top:10px"><button class="btn btn--quiet btn--sm" data-issue-edit>编辑</button><a class="btn btn--quiet btn--sm" href="../journal.html?id=${j.id}">预览</a></div></div></div>`).join('')}</div>`, '', true)}`;
  }

  function renderScoring() {
    return `${pageHead(`<button class="btn btn--ghost btn--sm" data-reset-formula>恢复默认</button><button class="btn btn--sm" data-save-formula>${SN.icon('check')}保存并发布</button>`)}
      <div class="score-layout">
        <div>
          ${card('评分公式', '当前生效版本 v3 · 2026-12-08', `<div class="formula-box"><div>Score = <span class="glow">K</span> × (U − D) / (U + D + <span class="glow">C</span>)</div><div class="defs">U：有效赞数　D：有效踩数<br>前台显示 1 位小数；阈值判定使用未四舍五入的原始值。<br>系统每 24 小时自动判定一次。</div></div><div style="margin-top:16px"><div class="param-row"><div class="pl">K · 刻度系数<span>控制分数的上限与离散程度</span></div><input class="input" id="param-k" value="12.5"></div><div class="param-row"><div class="pl">C · 平滑常数<span>避免新稿被少量票数放大</span></div><input class="input" id="param-c" value="15"></div><div class="param-row"><div class="pl">最小有效票数<span>低于此票数不触发状态判定</span></div><input class="input" value="5"></div></div>`, `<span class="status status--ok">已生效</span>`)}
          ${card('判定阈值', '修改后立即影响下一次自动判定', `<div class="threshold-row"><span>精品 · 显示“精品”标识</span><span class="v">S &gt; 8 且票数 ≥ 5</span></div><div class="threshold-row"><span>正常 · 正常展示</span><span class="v">−5 &lt; S &lt; 8</span></div><div class="threshold-row"><span>预警 · 通知作者，保持可见</span><span class="v">S &lt; −5 且票数 ≥ 5</span></div><div class="threshold-row"><span>锁定 · 普通用户不可见</span><span class="v">S &lt; −8 且票数 ≥ 5</span></div><div class="notice" style="margin-top:12px">阈值调整属于敏感操作，发布后会写入审计日志，并通知所有编辑。</div>`)}
        </div>
        <div>
          ${card('试算', '输入赞踩数即时预览', `<div class="form-grid"><div class="field"><label>有效赞 U</label><input class="input" id="preview-u" value="168"></div><div class="field"><label>有效踩 D</label><input class="input" id="preview-d" value="6"></div></div><div style="margin-top:14px;padding:14px;border:1px solid var(--admin-rule);background:#fbfbf8;text-align:center"><div class="tiny muted">当前得分</div><div id="preview-score" style="font-family:var(--serif);font-size:38px;line-height:1.2">10.7</div><div id="preview-status" class="badge badge--gold">精品</div></div>`, '')}
          ${card('版本记录', '所有参数修改都会留档', `<div class="version-item"><span class="v">v3</span><div><p>K 调整为 12.5，C 调整为 15</p><span>2026-12-08 12:00 · 用户10086</span></div></div><div class="version-item"><span class="v">v2</span><div><p>新增预警与锁定阈值，最小票数改为 5</p><span>2026-10-21 09:15 · 帕拉拉</span></div></div><div class="version-item"><span class="v">v1</span><div><p>评分公式首次上线</p><span>2026-06-01 10:00 · 用户10086</span></div></div>`)}
        </div>
      </div>`;
  }

  function renderMessages() {
    const m = admin.messages[selectedMessage] || admin.messages[0];
    return `${pageHead(`<button class="btn btn--sm" data-compose>${SN.icon('plus')}新建消息</button>`)}
      <div class="msg-layout">
        <section class="a-card">
          <div class="a-tabs"><button class="a-tab is-active">全部 <span class="n">${admin.messages.length}</span></button><button class="a-tab">公告</button><button class="a-tab">站内信</button><button class="a-tab">审核通知</button></div>
          <div class="msg-list">${admin.messages.map((it, i) => `<button class="msg-item${i === selectedMessage ? ' is-active' : ''}" data-message="${i}"><div class="top"><span class="type">${SN.esc(it.type)}</span><span class="time">${it.date.slice(5)}</span></div><h3>${SN.esc(it.title)}</h3><p>${SN.esc(it.body[0])}</p><div class="row" style="margin-top:5px"><span class="badge badge--ink">${SN.esc(it.status)}</span><span class="tiny muted">${SN.esc(it.reach)}</span></div></button>`).join('')}</div>
        </section>
        <section class="a-card">
          <div class="a-card__head"><div><h2>${SN.esc(m.title)}</h2><p>${SN.esc(m.type)} · ${m.date} · ${SN.esc(m.author)}</p></div><div class="actions"><button class="btn btn--ghost btn--sm" data-msg-edit>编辑</button><button class="btn btn--sm" data-msg-send>重新发送</button></div></div>
          <div class="msg-meta"><span>状态：${SN.esc(m.status)}</span><span>触达：${SN.esc(m.reach)}</span><span>作者：${SN.esc(m.author)}</span></div>
          <div class="msg-detail__body">${m.body.map((p) => `<p>${SN.esc(p)}</p>`).join('')}<div class="notice" style="margin-top:16px">此消息为设计样例，不会真实发送。</div></div>
        </section>
      </div>`;
  }

  function renderAudit() {
    return `${pageHead(`<button class="btn btn--ghost btn--sm" data-export>${SN.icon('download')}导出日志</button>`)}
      <section class="a-card">
        <div class="a-tabs"><button class="a-tab is-active">全部操作 <span class="n">8</span></button><button class="a-tab">审核</button><button class="a-tab">社区处置</button><button class="a-tab">系统</button></div>
        <div class="audit-filter"><label class="a-search">${SN.icon('search')}<input placeholder="搜索操作人、目标或详情…"></label><select class="a-select"><option>全部类型</option><option>审核通过</option><option>举报处理</option><option>异常投票</option><option>登录失败</option></select><input class="input" type="date" value="2026-12-13" style="height:30px;font-size:10px;max-width:140px"><span class="grow"></span><span class="tiny muted">共 2,841 条</span></div>
        <div class="a-table table-wrap"><table class="table"><thead><tr><th>日志号</th><th>时间</th><th>操作人</th><th>动作</th><th>目标</th><th>详情</th><th>类型</th></tr></thead><tbody>${admin.audit.map((l) => `<tr><td class="mono" style="font-size:9px">${l.id}</td><td class="mono" style="font-size:9px;color:var(--ink-4);white-space:nowrap">${l.time}</td><td>${SN.esc(l.actor)}</td><td><span class="strong">${SN.esc(l.action)}</span></td><td class="mono" style="font-size:9px">${SN.esc(l.target)}</td><td style="color:var(--ink-3);font-size:9.5px">${SN.esc(l.detail)}</td><td><span class="log-type ${l.type === 'default' ? '' : l.type}">${l.type === 'ok' ? '成功' : l.type === 'danger' ? '风险' : l.type === 'warn' ? '警告' : '记录'}</span></td></tr>`).join('')}</tbody></table></div>
        <div class="a-pagination"><span>共 2,841 条 · 每页 50 条</span><div class="pages"><button class="page-btn" disabled>‹</button><button class="page-btn is-current">1</button><button class="page-btn">2</button><button class="page-btn">3</button><button class="page-btn">›</button></div></div>
      </section>`;
  }

  function renderRoles() {
    const perms = [
      ['审核文章', true, true, false, false, false, false],
      ['终审 / 发布', true, true, false, false, false, false],
      ['下架 / 恢复文章', true, true, false, false, false, false],
      ['处理举报', true, false, true, false, false, false],
      ['处理申诉', true, false, true, false, false, false],
      ['禁言 / 封禁', true, false, true, false, false, false],
      ['管理季刊', true, false, false, true, false, false],
      ['修改评分参数', true, false, false, false, false, false],
      ['发送公告', true, true, false, false, false, false],
      ['查看审计日志', true, false, true, false, true, false]
    ];
    return `${pageHead(`<button class="btn btn--sm" data-add-role>${SN.icon('plus')}新建角色</button>`)}
      <div class="role-grid">${admin.roles.map((r) => `<div class="a-card role-card"><div class="row-between"><h3>${SN.esc(r.name)}</h3><span class="badge badge--${r.color === 'accent' ? 'gold' : r.color === 'pine' ? 'pine' : 'ink'}">${r.members} 人</span></div><p class="role-desc">${SN.esc(r.desc)}</p><div class="role-meta"><span>${r.members} 位成员</span><a class="text-link" href="#" data-role-edit>编辑权限 ${SN.icon('arrow')}</a></div></div>`).join('')}</div>
      <div style="height:12px"></div>
      ${card('权限矩阵', '勾选表示该角色默认拥有此权限', `<div class="table-wrap"><table class="table"><thead><tr><th>权限</th>${admin.roles.slice(0, 5).map((r) => `<th style="text-align:center">${SN.esc(r.name)}</th>`).join('')}</tr></thead><tbody>${perms.map((p) => `<tr><td class="strong">${p[0]}</td>${p.slice(1, 6).map((v) => `<td style="text-align:center">${v ? '<span class="status status--ok">启用</span>' : '<span class="tiny dim">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, '', true)}`;
  }

  let current = 'dashboard';
  let selectedQueue = 0;
  let selectedMessage = 0;
  const renderers = {
    dashboard: renderDashboard, review: renderReview, articles: renderArticles, users: renderUsers,
    community: renderCommunity, journals: renderJournals, scoring: renderScoring,
    messages: renderMessages, audit: renderAudit, roles: renderRoles
  };

  function renderPage() {
    document.getElementById('admin-content').innerHTML = renderers[current]();
    bindPage();
  }

  function bindPage() {
    SN.qsa('[data-queue]').forEach((b) => b.addEventListener('click', () => {
      selectedQueue = Number(b.dataset.queue);
      document.getElementById('admin-content').innerHTML = renderReview();
      bindPage();
    }));
    SN.qsa('[data-message]').forEach((b) => b.addEventListener('click', () => {
      selectedMessage = Number(b.dataset.message);
      document.getElementById('admin-content').innerHTML = renderMessages();
      bindPage();
    }));
    SN.qsa('[data-review-action]').forEach((b) => b.addEventListener('click', () => {
      const map = { pass: '已通过并发布', reject: '已拒绝并通知作者', return: '已退回修改', down: '已降区至 B 区' };
      SN.toast(map[b.dataset.reviewAction] || '操作完成');
    }));
    SN.qsa('[data-view-article]').forEach((b) => b.addEventListener('click', () => {
      const a = SN.article(b.dataset.viewArticle);
      if (a) window.open('../article.html?id=' + a.id, '_blank');
    }));
    SN.qsa('[data-user]').forEach((b) => b.addEventListener('click', () => {
      const u = admin.usersAdmin.find((x) => x.id === b.dataset.user);
      if (!u) return;
      SN.openModal(`<h2>${SN.esc(u.name)}</h2><p class="m-sub">@${SN.esc(u.handle)} · ${SN.esc(u.role)}</p><dl class="data-list"><div class="data-row"><dt>身份数</dt><dd>${u.identities}</dd></div><div class="data-row"><dt>作品数</dt><dd>${u.works}</dd></div><div class="data-row"><dt>状态</dt><dd>${u.status}</dd></div><div class="data-row"><dt>加入时间</dt><dd>${u.joined}</dd></div><div class="data-row"><dt>最近活跃</dt><dd>${u.last}</dd></div></dl><div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn btn--ghost" data-close>关闭</button><button class="btn" data-mute>限流该用户</button></div>`);
    }));
    SN.qsa('[data-report]').forEach((b) => b.addEventListener('click', () => {
      const r = admin.reports.find((x) => x.id === b.dataset.report);
      if (!r) return;
      SN.openModal(`<p class="eyebrow">REPORT ${r.id}</p><h2 style="margin-top:8px">${SN.esc(r.target)}</h2><p class="m-sub">${SN.esc(r.type)} · 举报人 ${SN.esc(r.reporter)} · ${r.time}</p><div class="notice">${SN.esc(r.reason)}</div><div class="field" style="margin-top:16px"><label>处理意见</label><textarea class="textarea" placeholder="记录处理理由，会同步给举报人与被举报人。" style="min-height:80px"></textarea></div><div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn btn--ghost" data-close>取消</button><button class="btn btn--accent" data-resolve>确认处理</button></div>`);
    }));
    if (SN._adminDocClick) document.removeEventListener('click', SN._adminDocClick);
    SN._adminDocClick = (e) => {
      if (e.target.closest('[data-resolve]')) { SN.closeModal(); SN.toast('工单已处理'); }
      if (e.target.closest('[data-mute]')) { SN.closeModal(); SN.toast('已限流该用户（演示）'); }
      if (e.target.closest('[data-refresh]')) SN.toast('队列已刷新');
      if (e.target.closest('[data-bulk]')) SN.toast('已选中 3 篇，批量通过（演示）');
      if (e.target.closest('[data-export]')) SN.toast('导出任务已创建（演示）');
      if (e.target.closest('[data-compose]')) SN.openModal(`<h2>新建消息</h2><p class="m-sub">公告会展示在站内消息中心；审核通知只发给相关作者。</p><form class="auth-form"><div class="field"><label>类型</label><select class="select"><option>公告</option><option>站内信</option><option>审核通知</option></select></div><div class="field"><label>标题</label><input class="input" placeholder="一句话说明这条消息"></div><div class="field"><label>正文</label><textarea class="textarea" placeholder="支持 Markdown"></textarea></div><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">发送</button></div></form>`);
      if (e.target.closest('[data-add-role]')) SN.openModal(`<h2>新建角色</h2><p class="m-sub">角色创建后可在权限矩阵中勾选权限。</p><form class="auth-form"><div class="field"><label>角色名称</label><input class="input" placeholder="例如：实习审核"></div><div class="field"><label>职责说明</label><textarea class="textarea" style="min-height:72px"></textarea></div><div class="row" style="justify-content:flex-end"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--accent" type="submit">创建</button></div></form>`);
      if (e.target.closest('[data-new-issue]')) SN.toast('已创建 2027 春季刊草稿（演示）');
      if (e.target.closest('[data-new-article]')) SN.toast('已打开新建文章面板（演示）');
      if (e.target.closest('[data-invite]')) SN.toast('邀请链接已复制（演示）');
      if (e.target.closest('[data-msg-send]')) SN.toast('消息已重新发送（演示）');
      if (e.target.closest('[data-msg-edit]')) SN.toast('已进入编辑模式（演示）');
      if (e.target.closest('[data-save-formula]')) SN.toast('评分参数已保存并发布，已写入审计日志');
      if (e.target.closest('[data-reset-formula]')) { const k = document.getElementById('param-k'); const c = document.getElementById('param-c'); if (k) k.value = '12.5'; if (c) c.value = '15'; SN.toast('已恢复默认参数'); }
    };
    document.addEventListener('click', SN._adminDocClick);
    const pu = document.getElementById('preview-u');
    const pd = document.getElementById('preview-d');
    if (pu && pd) {
      const sync = () => {
        const s = SN.score(pu.value, pd.value);
        const st = SN.statusOf(pu.value, pd.value);
        document.getElementById('preview-score').textContent = s.toFixed(1);
        const el = document.getElementById('preview-status');
        el.textContent = st.label;
        el.className = 'badge ' + (st.label === '精品' ? 'badge--gold' : st.label === '正常' ? 'badge--pine' : '');
      };
      pu.addEventListener('input', sync); pd.addEventListener('input', sync); sync();
    }
    const search = document.getElementById('article-search');
    if (search) search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      SN.qsa('#article-rows tr').forEach((tr) => {
        tr.style.display = !q || tr.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
    });
    const rsearch = document.getElementById('review-search');
    if (rsearch) rsearch.addEventListener('input', () => {
      const q = rsearch.value.trim().toLowerCase();
      SN.qsa('.queue-item').forEach((it) => { it.style.display = !q || it.textContent.toLowerCase().includes(q) ? '' : 'none'; });
    });
  }

  function init() {
    current = document.body.dataset.admin || 'dashboard';
    const root = document.getElementById('admin-root');
    root.innerHTML = `<div class="admin-shell">${sidebar()}<div class="admin-main">${topbar()}<div class="admin-content" id="admin-content"></div></div></div>`;
    renderPage();
    const menuBtn = SN.qs('[data-admin-menu]');
    if (menuBtn) menuBtn.addEventListener('click', () => document.getElementById('admin-side').classList.toggle('open'));
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) SN.closeModal();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
