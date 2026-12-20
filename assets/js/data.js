/* ============================================================
   Super Nature — mock dataset
   All content is fictional, for design review only.
   ============================================================ */
(function () {
  const zones = [
    {
      key: 'A', name: '严肃文献', en: 'SERIOUS STUDIES', color: 'indigo',
      desc: '解构的、正经思路的文学理论、叙事学与设定研究。要求以本尊身份投稿，编辑审核最严。',
      count: 3184, week: 46, note: '需本尊身份 · 双审'
    },
    {
      key: 'B', name: '指点江山', en: 'ESSAYS & ARGUMENTS', color: 'accent',
      desc: '观点、暴论、分析与行业观察。A 区未通过者可降区至此，本尊或虚拟身份均可。',
      count: 2967, week: 71, note: '本尊 / 虚拟身份'
    },
    {
      key: 'C', name: '设定分享', en: 'WORLDBUILDING', color: 'pine',
      desc: '以 wiki 或假文献格式分享自己的设定、设定集与技术树。允许联合投稿。',
      count: 4312, week: 93, note: '可联合投稿'
    },
    {
      key: 'D', name: '论战约稿', en: 'DEBATES', color: 'violet',
      desc: '对站内文章发起 @ 反驳。反驳身份须与被反驳文章的作者身份类别一致。',
      count: 1523, week: 28, note: '身份类别须一致'
    },
    {
      key: 'E', name: '轻松创作', en: 'PLAY & DERIVATION', color: 'gold',
      desc: '使用站内已有设定进行二次创作或情节演绎。引用必须标注，不得干涉他人主时间线。',
      count: 860, week: 19, note: '引用须标注'
    }
  ];

  const users = {
    u10086: { id: 'u10086', name: '用户10086', handle: 'user10086', avatar: '10', color: 'c1', role: '管理员', bio: '写设定，也写拆设定的文章。相信虚构世界同样需要预算表和参考文献。', joined: '2024-03-18', works: 42, followers: 1280, following: 86 },
    palala: { id: 'palala', name: '帕拉拉', handle: 'palala', avatar: '帕', color: 'c2', role: '编辑 / 管理员', bio: '《Super Nature》季刊编辑。关心设定如何被引用、被误读、被继续写下去。', joined: '2024-01-09', works: 27, followers: 903, following: 112 },
    heimao: { id: 'heimao', name: '黑猫不睡', handle: 'blackcat', avatar: '黑', color: 'c3', role: '作者', bio: '叙事学博士生，夜里写虚构文献。最近在研究不可靠叙述与设定档案。', joined: '2024-06-02', works: 31, followers: 642, following: 58 },
    jingling: { id: 'jingling', name: '精灵医生', handle: 'elfdoctor', avatar: '精', color: 'c4', role: '作者', bio: '写精灵、医学与魔法生物工程。偶尔用虚拟身份“某位炼金学者”发论文。', joined: '2024-08-21', works: 18, followers: 388, following: 74 },
    airen: { id: 'airen', name: '矮人铁匠', handle: 'dwarf', avatar: '矮', color: 'c5', role: '作者', bio: '地底世界武器与材料学爱好者。虚拟身份“铁砧大师”负责吵架。', joined: '2024-09-15', works: 24, followers: 517, following: 39 }
  };

  const identities = [
    { id: 'i1', name: '用户10086', kind: 'self', owner: 'u10086', role: '本尊', desc: '站点管理员，写设定评论与叙事学文章。', works: 33, since: '2024-03-18', color: 'c1' },
    { id: 'i2', name: '帕拉拉', kind: 'self', owner: 'palala', role: '本尊', desc: '季刊编辑，关注虚构文献的引用伦理。', works: 21, since: '2024-01-09', color: 'c2' },
    { id: 'i3', name: '黑猫不睡', kind: 'self', owner: 'heimao', role: '本尊', desc: '叙事学研究者，写不可靠叙述与档案诗学。', works: 24, since: '2024-06-02', color: 'c3' },
    { id: 'i4', name: '精灵医生', kind: 'self', owner: 'jingling', role: '本尊', desc: '魔法生物工程与精灵医学。', works: 12, since: '2024-08-21', color: 'c4' },
    { id: 'i5', name: '矮人铁匠', kind: 'self', owner: 'airen', role: '本尊', desc: '地底材料学与武器史。', works: 15, since: '2024-09-15', color: 'c5' },
    { id: 'i6', name: '某位古神', kind: 'virtual', owner: 'u10086', role: '虚拟身份', desc: '从有限存在的外部观察晋升行为，语气疏离。', works: 6, since: '2024-04-10', color: 'c1' },
    { id: 'i11', name: '边境测绘员', kind: 'virtual', owner: 'u10086', role: '虚拟身份', desc: '记录地图边缘的空白与错误，偶尔写点地理考据。', works: 4, since: '2025-03-02', color: 'c1' },
    { id: 'i12', name: '旧档案馆员', kind: 'virtual', owner: 'u10086', role: '虚拟身份', desc: '只关心被删掉的页码和没人借阅的卷宗。', works: 2, since: '2025-05-18', color: 'c1' },
    { id: 'i13', name: '第七位读者', kind: 'virtual', owner: 'u10086', role: '虚拟身份', desc: '一个总是迟到、但会把文章读完的读者。', works: 1, since: '2025-08-07', color: 'c1' },
    { id: 'i7', name: '某位炼金学者', kind: 'virtual', owner: 'jingling', role: '虚拟身份', desc: '用论文格式记录魔力回路与植物代谢实验。', works: 9, since: '2024-10-02', color: 'c4' },
    { id: 'i8', name: '绿叶教授', kind: 'virtual', owner: 'heimao', role: '虚拟身份', desc: '精灵学者，研究施法效率与身高相关性。', works: 8, since: '2024-11-19', color: 'c3' },
    { id: 'i9', name: '铁砧大师', kind: 'virtual', owner: 'airen', role: '虚拟身份', desc: '矮人材料学家，对精灵的测量基准持保留意见。', works: 5, since: '2025-01-06', color: 'c5' },
    { id: 'i10', name: '守夜人', kind: 'virtual', owner: 'palala', role: '虚拟身份', desc: '季刊匿名审稿人，偶尔写夜班札记。', works: 3, since: '2025-02-14', color: 'c2' }
  ];

  const articles = [
    {
      id: 'a1', no: 'SN-A-20261212-8F3K', zone: 'A',
      title: '玄幻灵力与西幻魔力概念的起源发展以及在叙事学上的应用异同',
      subtitle: '从“可消耗资源”到“可被叙述的约束”：两种魔法系统的观念史比较',
      abstract: '本文把“灵力”与“魔力”视为两套不同的叙事约束装置，而非单纯的设定名词。通过梳理二者在通俗文学中的观念来源、计量方式与代价结构，讨论它们如何影响冲突设计、人物弧光与世界观的可引用性。',
      author: { name: '用户10086', kind: 'self', id: 'u10086', avatar: '10', color: 'c1' },
      tags: ['叙事学', '魔法系统', '观念史', '设定研究'],
      up: 168, down: 6, views: 12840, comments: 42, date: '2026-12-12', featured: true, journal: '2026 冬季刊',
      status: '精品', download: false, original: true, cited: [], citedBy: ['a11', 'a13', 'SN-A-20261102-3K9D'],
      body: [
        { t: 'p', x: '在讨论“灵力”与“魔力”之前，有必要先放弃一个常见的假设：它们只是同一套魔法系统在不同语言里的两个译名。若把两者放回各自的文本传统，会发现它们所承担的功能并不相同——一个更像体力，一个更像信用。' },
        { t: 'h2', x: '一、两种资源，两种时间感' },
        { t: 'p', x: '“灵力”通常与修炼者的身体绑定，恢复依赖打坐、丹药或时间；它的叙事功能是让强者变慢。“魔力”则常被写成可储存、可借贷、可被设备转换的外部资源；它的叙事功能是让弱者也能借助工具完成一次越级。前者制造耐心的悬念，后者制造信用的风险。' },
        { t: 'p', x: '这解释了为什么在不少玄幻文本里，战斗高潮往往不是“谁更强”，而是“谁还能再撑一炷香”；而在西幻文本里，高潮更常是“谁愿意透支明天的额度”。两种时间感，分别对应两种读者对代价的想象。' },
        { t: 'quote', x: '设定不是名词表，而是让读者相信“做这件事要付出什么”的装置。' },
        { t: 'h2', x: '二、计量方式如何反过来塑造世界' },
        { t: 'p', x: '一旦文本给出明确的计量单位，世界就会开始要求预算表。宗门需要灵石账本，法师塔需要魔晶库存，军队需要补给线。计量越精确，叙事越接近管理学；计量越模糊，叙事越依赖顿悟与血脉。' },
        { t: 'p', x: '因此，把“灵力”改写成“魔力”并不会自动让世界观现代化。真正变化的是：作者是否愿意让资源稀缺、让账本出现、让角色为一次选择背上可追踪的债务。' },
        { t: 'h2', x: '三、可引用性：从设定到文献' },
        { t: 'p', x: '当一套设定被反复引用，它就不再只是作者的私产，而开始具备文献性：后来者可以标注、反驳、修订。此时最重要的不是名词是否好听，而是边界是否清楚——哪些代价不可绕过，哪些规则可以被误读，哪些历史事件已经成为共同记忆。' },
        { t: 'p', x: '本文不试图判定哪种系统更“高级”。它只提出一个编辑标准：一个好的魔法系统，应当允许后来者在它的规则内写出作者本人没有预料到的故事，同时又不至于把规则改成任意门。' }
      ],
      refs: ['托多罗夫《奇幻文学导论》', '热奈特《叙事话语》', '《Super Nature》2026 春季刊“设定与约束”专题']
    },
    {
      id: 'a2', no: 'SN-A-20261208-2Q7M', zone: 'A',
      title: '叙事约束的第三种分类：从“规则”到“代价”',
      subtitle: '为什么读者会原谅一个不严谨的魔法，却不能原谅一个没有代价的胜利',
      abstract: '现有研究多把设定约束分为“硬规则”与“软规则”。本文提出第三类：代价约束。它不规定能力上限，而规定使用能力必须支付什么，从而把世界观的严谨性问题转化为叙事伦理问题。',
      author: { name: '黑猫不睡', kind: 'self', id: 'heimao', avatar: '黑', color: 'c3' },
      tags: ['叙事学', '代价结构', '世界观'],
      up: 92, down: 4, views: 7640, comments: 23, date: '2026-12-08', journal: '2026 冬季刊',
      status: '精品', download: true, original: true, cited: ['a1'], citedBy: ['a12']
    },
    {
      id: 'a3', no: 'SN-A-20261128-7K2D', zone: 'A',
      title: '虚构文献的可引用性：一个编辑视角的边界提案',
      subtitle: '当“设定”开始被标注、反驳与修订，它需要什么样的形式规范',
      abstract: '本文从编辑实践出发，讨论虚构设定进入“文献库”后所需的引用规范：编号、版本、作者身份、引用边界与失效声明。文章认为，可引用性不是学术化的装饰，而是让后来者能够安全误读的基础设施。',
      author: { name: '帕拉拉', kind: 'self', id: 'palala', avatar: '帕', color: 'c2' },
      tags: ['编辑学', '引用规范', '文献库'],
      up: 56, down: 9, views: 4980, comments: 17, date: '2026-11-28', journal: '2026 冬季刊',
      status: '正常', download: false, original: true, cited: ['a1'], citedBy: []
    },
    {
      id: 'a4', no: 'SN-B-20261210-4T8R', zone: 'B',
      title: '论当下的异世界文章为什么是垃圾',
      subtitle: '一份不客气的读者侧写，以及我对“设定过剩”的偏见',
      abstract: '本文批评当下大量异世界作品把设定当作免罪券：名词越堆越多，代价越来越少，人物只是在作者搭好的布景里完成打卡。文章不否认类型文学的可能性，但要求作者先回答一个问题：你的世界究竟在为什么付出代价？',
      author: { name: '用户10086', kind: 'self', id: 'u10086', avatar: '10', color: 'c1' },
      tags: ['类型批评', '异世界', '暴论'],
      up: 240, down: 32, views: 23100, comments: 96, date: '2026-12-10', featured: true,
      status: '精品', download: false, original: true, cited: [], citedBy: ['a11']
    },
    {
      id: 'a5', no: 'SN-B-20261206-9H1V', zone: 'B',
      title: '论晋升：对若干有限存在跨越边界尝试之行为的观察',
      subtitle: '一位古神对凡俗者“变强”这件事的旁观笔记',
      abstract: '在有限存在的语境里，“晋升”常被描述为力量的增长；从外部观察，它更像一次边界谈判：以旧有的自我为抵押，换取对更高层规则的短暂访问权。本文不提供修炼法门，只记录失败者的共同特征。',
      author: { name: '某位古神', kind: 'virtual', id: 'i6', avatar: '古', color: 'c1' },
      tags: ['虚拟身份', '晋升', '边界'],
      up: 88, down: 11, views: 6420, comments: 19, date: '2026-12-06',
      status: '精品', download: false, original: true, cited: ['a1'], citedBy: []
    },
    {
      id: 'a6', no: 'SN-B-20261203-5N6C', zone: 'B',
      title: '阅读量的低下不能反推为文章质量总体低下',
      subtitle: '对“没人看所以写得差”这一推理链的几点异议',
      abstract: '阅读量受推荐位、标题、发布时间与圈层传播影响，不能单独作为质量判据。本文区分“作品质量”“传播效率”与“编辑判断”三个概念，并给出一个更可操作的评估组合：有效票、完读率、引用数与同行评议。',
      author: { name: '黑猫不睡', kind: 'self', id: 'heimao', avatar: '黑', color: 'c3' },
      tags: ['传播学', '评分', '编辑判断'],
      up: 61, down: 18, views: 3890, comments: 14, date: '2026-12-03',
      status: '正常', download: false, original: true, cited: ['a4'], citedBy: []
    },
    {
      id: 'a7', no: 'SN-C-20261209-3J9W', zone: 'C',
      title: '一种地底世界的武器发展历史分享',
      subtitle: '从青铜、铸铁到压力蓄能：没有森林的文明如何解决远程投射',
      abstract: '本文整理一套地底文明的武器科技树。由于缺乏木材，该文明跳过长弓，转向弩炮、气压发射与隧道战；冶金受硫化物矿脉影响，早期青铜含砷，后期发展出低温渗碳。文末附一份可被引用的年表。',
      author: { name: '矮人铁匠', kind: 'self', id: 'airen', avatar: '矮', color: 'c5' },
      tags: ['设定集', '武器史', '地底世界', '科技树'],
      up: 132, down: 8, views: 9820, comments: 31, date: '2026-12-09', featured: true,
      status: '精品', download: true, original: true, cited: [], citedBy: ['a14']
    },
    {
      id: 'a8', no: 'SN-C-20261205-6M4P', zone: 'C',
      title: '用魔力回路编辑后的桔梗生产曼德拉碱的尝试',
      subtitle: '一份来自虚拟实验室的方法学笔记，附失败批次记录',
      abstract: '本文以虚构的“魔力回路编辑”技术为背景，描述如何让桔梗根系表达曼德拉碱合成路径。实验记录包含三批失败样本：回路过载、代谢中间产物毒性、以及一次由土壤微生物导致的横向基因转移。',
      author: { name: '某位炼金学者', kind: 'virtual', id: 'i7', avatar: '炼', color: 'c4' },
      tags: ['虚拟身份', '魔法生物工程', '实验记录'],
      up: 76, down: 5, views: 5440, comments: 12, date: '2026-12-05',
      status: '精品', download: false, original: true, cited: [], citedBy: []
    },
    {
      id: 'a9', no: 'SN-C-20261201-8B2X', zone: 'C',
      title: '大地魔法施法效率与身高之间的相关性',
      subtitle: '基于精灵与矮人样本的初步统计，以及一个不太礼貌的结论',
      abstract: '本文统计了精灵与矮人施法者在不同地面材质上的魔力传导效率。结果显示，身高与效率并无线性关系，但“触地面积”与“骨骼密度”存在显著交互。文章附带测量协议与原始数据表，供后来者反驳。',
      author: { name: '绿叶教授', kind: 'virtual', id: 'i8', avatar: '绿', color: 'c3' },
      tags: ['虚拟身份', '魔法测量', '精灵', '矮人'],
      up: 104, down: 14, views: 8210, comments: 28, date: '2026-12-01',
      status: '精品', download: true, original: true, cited: ['a1'], citedBy: ['a12', 'a13']
    },
    {
      id: 'a10', no: 'SN-C-20261126-1C5L', zone: 'C',
      title: '现代魔力生物工程发展现状（节选）',
      subtitle: '从魔兽育种到回路编辑：一个产业的五次转折',
      abstract: '本文为一份虚构产业报告的节选，梳理魔力生物工程从育种、器官培养、回路编辑到代谢重编程的五个阶段。报告认为，行业真正的瓶颈不是技术，而是伦理审查与专利池。',
      author: { name: '精灵医生', kind: 'self', id: 'jingling', avatar: '精', color: 'c4' },
      tags: ['产业报告', '魔法生物', '伦理'],
      up: 38, down: 6, views: 3100, comments: 8, date: '2026-11-26',
      status: '正常', download: false, original: true, cited: [], citedBy: []
    },
    {
      id: 'a11', no: 'SN-D-20261211-2G7T', zone: 'D',
      title: '驳用户10086：阅读量的低下不能反推为文章质量总体低下',
      subtitle: '兼论“垃圾”一词在类型批评中的偷懒用法',
      abstract: '本文回应《论当下的异世界文章为什么是垃圾》。文章不否认类型写作存在大量平庸之作，但指出以“垃圾”作总体判断会遮蔽传播机制与读者分层。反驳应针对论证，而不是针对阅读量。',
      author: { name: '黑猫不睡', kind: 'self', id: 'heimao', avatar: '黑', color: 'c3' },
      tags: ['论战', '类型批评', '反驳'],
      up: 54, down: 21, views: 4120, comments: 21, date: '2026-12-11',
      status: '正常', download: false, original: true, cited: ['a4'], citedBy: []
    },
    {
      id: 'a12', no: 'SN-D-20261207-7V3H', zone: 'D',
      title: '驳绿叶教授：魔法施法效率与身高的相关性',
      subtitle: '矮人样本的触地面积被高估了',
      abstract: '本文复核《大地魔法施法效率与身高之间的相关性》的测量协议，指出其触地面积估算未考虑靴底结构与站姿差异，导致矮人样本效率被系统性低估。文章附重新测量的十二组数据。',
      author: { name: '铁砧大师', kind: 'virtual', id: 'i9', avatar: '铁', color: 'c5' },
      tags: ['论战', '虚拟身份', '测量误差'],
      up: 47, down: 12, views: 2980, comments: 16, date: '2026-12-07',
      status: '正常', download: false, original: true, cited: ['a9'], citedBy: ['a13']
    },
    {
      id: 'a13', no: 'SN-D-20261213-4R8N', zone: 'D',
      title: '应铁砧大师：论施法效率测量基准',
      subtitle: '承认误差，但不承认“身高无关”',
      abstract: '本文回应铁砧大师的复核。作者承认触地面积估算存在偏差，但指出修正后身高与效率仍呈弱相关；真正的变量可能是骨架密度与魔力回路长度之比，而非单一的身高。',
      author: { name: '绿叶教授', kind: 'virtual', id: 'i8', avatar: '绿', color: 'c3' },
      tags: ['论战', '回应', '测量基准'],
      up: 66, down: 7, views: 3540, comments: 11, date: '2026-12-13',
      status: '精品', download: false, original: true, cited: ['a12'], citedBy: []
    },
    {
      id: 'a14', no: 'SN-E-20261204-9S2F', zone: 'E',
      title: '桔梗收购战：曼德拉草养殖业大亨的七十二小时',
      subtitle: '一篇发生在“魔力回路编辑”设定中的行业小说',
      abstract: '当桔梗可以稳定生产曼德拉碱，传统曼德拉草养殖业的价格体系在三天内崩塌。本文以一位养殖业大亨的视角，记录他如何在工会、炼金行会与地下渠道之间做出选择。引用自 SN-C-20261205-6M4P。',
      author: { name: '某位炼金学者', kind: 'virtual', id: 'i7', avatar: '炼', color: 'c4' },
      tags: ['轻松创作', '行业小说', '引用'],
      up: 29, down: 3, views: 1870, comments: 7, date: '2026-12-04',
      status: '正常', download: false, original: true, cited: ['a7', 'a8'], citedBy: []
    },
    {
      id: 'a15', no: 'SN-E-20261129-6W1B', zone: 'E',
      title: '精灵与矮人的学术纠纷：一次酒馆调解记录',
      subtitle: '当两位学者都不肯先放下量杯',
      abstract: '本文以酒馆老板的视角，记录绿叶教授与铁砧大师在一次私下会面中的争吵。故事不改变任何既有设定，只补完一场学术纠纷的民间版本。',
      author: { name: '矮人铁匠', kind: 'self', id: 'airen', avatar: '矮', color: 'c5' },
      tags: ['轻松创作', '日常', '精灵', '矮人'],
      up: 21, down: 2, views: 1440, comments: 5, date: '2026-11-29',
      status: '正常', download: false, original: true, cited: ['a9', 'a12'], citedBy: []
    },
    {
      id: 'a21', no: 'SN-C-20261202-4Q7M', zone: 'C',
      title: '一张被误画了三次的地图：边境测绘笔记',
      subtitle: '当边界线开始自己移动，测绘员该相信哪一版',
      abstract: '本文整理三份互相矛盾的边境地图，讨论地底隧道网络中的“可通行边界”如何随热泉周期变化。作者作为边境测绘员，记录了自己在第三次复测时发现坐标漂移的过程。',
      author: { name: '边境测绘员', kind: 'virtual', id: 'i11', avatar: '边', color: 'c1' },
      tags: ['地理', '测绘', '设定集', '地底世界'],
      up: 42, down: 4, views: 3210, comments: 6, date: '2026-12-02',
      status: '正常', download: false, original: true, cited: ['a7'], citedBy: []
    },
    {
      id: 'a22', no: 'SN-C-20261124-2H6R', zone: 'C',
      title: '被删掉的第 37 页：一份虚构档案馆的残卷说明',
      subtitle: '档案不会说谎，但装订工可能',
      abstract: '本文以旧档案馆员的视角，说明一份虚构地方志缺失第 37 页的几种可能：虫蛀、政治删改、装订错位，以及作者本人在晚年主动抽走。文章把“缺失”本身当作可引用的档案信息。',
      author: { name: '旧档案馆员', kind: 'virtual', id: 'i12', avatar: '旧', color: 'c1' },
      tags: ['档案', '叙事学', '设定集', '不可靠叙述'],
      up: 33, down: 2, views: 2870, comments: 9, date: '2026-11-24',
      status: '正常', download: false, original: true, cited: ['a16'], citedBy: []
    },
    {
      id: 'a23', no: 'SN-B-20261120-9J4C', zone: 'B',
      title: '读者笔记：为什么我总是在第七次重读时才看懂设定',
      subtitle: '迟到的读者，也有迟到的心得',
      abstract: '本文从“第七位读者”的视角出发，讨论复杂设定集为什么常常在第二次、第三次阅读时才显出结构，以及作者是否应该把这种迟到的理解视为失败。',
      author: { name: '第七位读者', kind: 'virtual', id: 'i13', avatar: '七', color: 'c1' },
      tags: ['读者研究', '设定', '叙事学'],
      up: 27, down: 1, views: 2140, comments: 7, date: '2026-11-20',
      status: '正常', download: false, original: true, cited: ['a1', 'a2'], citedBy: []
    },
    {
      id: 'a16', no: 'SN-A-20261122-5D8Q', zone: 'A',
      title: '被隐藏的设定：论“不可靠叙述”在虚构文献中的合法性',
      subtitle: '当作者故意让档案说谎，读者还能引用它吗',
      abstract: '本文讨论虚构文献中的不可靠叙述：作者通过矛盾记录、缺失页码与伪造引文，让档案本身成为叙事装置。文章认为，这种写法并不取消可引用性，而是要求引用者同时标注“叙述可信度”。',
      author: { name: '帕拉拉', kind: 'self', id: 'palala', avatar: '帕', color: 'c2' },
      tags: ['叙事学', '不可靠叙述', '档案'],
      up: 3, down: 26, views: 620, comments: 19, date: '2026-11-22',
      status: '预警', download: false, original: true, cited: [], citedBy: []
    },
    {
      id: 'a17', no: 'SN-B-20261118-3Z6K', zone: 'B',
      title: '为什么你的世界观需要一份预算表',
      subtitle: '从军费、粮价与工资看设定的一致性',
      abstract: '本文主张，世界观的严谨性首先体现在预算表上：军队吃什么、城市靠什么运转、魔法学院的学费由谁支付。文章给出一份可复用的最小经济模型，并吐槽了若干“人人会魔法却没人种地”的设定。',
      author: { name: '用户10086', kind: 'self', id: 'u10086', avatar: '10', color: 'c1' },
      tags: ['世界观', '经济', '设定方法'],
      up: 2, down: 31, views: 780, comments: 12, date: '2026-11-18',
      status: '预警', download: false, original: true, cited: [], citedBy: []
    },
    {
      id: 'a18', no: 'SN-C-20261112-8Y4C', zone: 'C',
      title: '地底历法考：没有太阳的文明如何标记时间',
      subtitle: '一份被同行认为“过度推测”的设定草案',
      abstract: '本文提出一套地底文明历法：以热泉周期、菌毯生长与隧道气流变化作为时间基准。由于缺乏可靠观测记录，文章中的大部分结论属于推测，作者欢迎后来者用更严谨的数据推翻。',
      author: { name: '矮人铁匠', kind: 'self', id: 'airen', avatar: '矮', color: 'c5' },
      tags: ['设定集', '历法', '地底世界'],
      up: 1, down: 42, views: 410, comments: 27, date: '2026-11-12',
      status: '锁定', download: false, original: true, cited: [], citedBy: []
    },
    {
      id: 'a19', no: 'SN-B-20261213-7P2L', zone: 'B', reviewState: '待审核',
      title: '“设定集”正在杀死设定：对当前投稿生态的一个悲观观察',
      subtitle: '当所有人都开始写百科，故事去了哪里',
      abstract: '本文认为，设定集的繁荣可能掩盖了叙事的萎缩：作者越来越擅长搭建数据库，却越来越不擅长让人物在数据库中做出选择。文章呼吁编辑在审核时区分“可引用的设定”与“可阅读的故事”。',
      author: { name: '黑猫不睡', kind: 'self', id: 'heimao', avatar: '黑', color: 'c3' },
      tags: ['行业观察', '设定集', '叙事'],
      up: 0, down: 0, views: 0, comments: 0, date: '2026-12-13',
      status: '待审核', download: false, original: true, cited: [], citedBy: []
    },
    {
      id: 'a20', no: 'SN-C-20261213-1N9S', zone: 'C', reviewState: '待审核',
      title: '潮汐图书馆：一座建在鲸背上的移动档案馆',
      subtitle: '建筑设定、航线与藏书分类法',
      abstract: '本文分享一套“鲸背图书馆”设定：以鲸群的迁徙路线作为馆藏分类依据，不同的潮汐层对应不同的借阅权限。文章包含建筑剖面、航线图与一份虚构的借阅规则。',
      author: { name: '帕拉拉', kind: 'self', id: 'palala', avatar: '帕', color: 'c2' },
      tags: ['设定集', '建筑', '图书馆'],
      up: 0, down: 0, views: 0, comments: 0, date: '2026-12-13',
      status: '待审核', download: false, original: true, cited: [], citedBy: []
    }
  ];

  const journals = [
    {
      id: 'j12', issue: '总第 12 期', season: '2026 冬季刊', theme: '边界与代价',
      en: 'BOUNDARIES & PRICES', date: '2026-12-01', pages: 208, editor: '帕拉拉',
      intro: '本期讨论设定中的边界：什么可以越过，越过之后由谁支付代价。收录六篇文章、两组对谈，以及一份关于“可引用性”的编辑手记。',
      colors: ['#274136', '#101a14'], articles: ['a1', 'a2', 'a3', 'a7', 'a9', 'a13']
    },
    {
      id: 'j11', issue: '总第 11 期', season: '2026 秋季刊', theme: '非人视角',
      en: 'NON-HUMAN PERSPECTIVES', date: '2026-09-01', pages: 192, editor: '帕拉拉',
      intro: '当叙述者不再是人类，设定会变成什么样？本期从古神、炼金学者与地底工匠的视角，重新审视“力量”“效率”与“历史”。',
      colors: ['#3d2b46', '#171021'], articles: ['a5', 'a8', 'a10', 'a15']
    },
    {
      id: 'j10', issue: '总第 10 期', season: '2026 夏季刊', theme: '技术的褶皱',
      en: 'THE FOLDS OF TECHNOLOGY', date: '2026-06-01', pages: 176, editor: '用户10086',
      intro: '技术并不总是向前。本期关注那些被设定遗忘的维修、报废与误用，以及它们如何反过来改变世界。',
      colors: ['#574424', '#1d1710'], articles: ['a4', 'a6', 'a14', 'a17']
    }
  ];

  const currentCall = {
    issue: '总第 13 期', season: '2027 春季刊', theme: '传承与误读',
    deadline: '2027-01-20', daysLeft: 38, status: '征稿中',
    submitted: 186, editor: '帕拉拉', en: 'CALL FOR PAPERS',
    colors: ['#3b3420', '#141008'],
    intro: '我们寻找那些被后来者读错、传错、却因此长出新枝的设定。可以是一篇正式论文，也可以是一份带着批注的旧档案。'
  };

  const posts = [
    {
      id: 'p1', title: '一些使用了文字蒙太奇技法的文章分享',
      author: { name: '黑猫不睡', avatar: '黑', color: 'c3' },
      date: '2026-12-13 09:42', views: 862, likes: 47, comments: 18,
      excerpt: '最近在读几篇把档案、书信和注释拼在一起的文章，叙事不是线性的，但读起来很像在翻一个真实的资料夹。先抛几篇，欢迎补充。',
      content: [
        '最近在读几篇把档案、书信和注释拼在一起的文章，叙事不是线性的，但读起来很像在翻一个真实的资料夹。',
        '我自己的判断标准是：这些碎片之间必须存在“可被读者自行缝合”的缝，而不是作者把答案藏在最后一段。',
        '先抛几篇：SN-A-20261212-8F3K 的注释部分、SN-C-20261205-6M4P 的失败批次记录，还有一篇我暂时找不到编号的旧文。欢迎补充。'
      ],
      linked: 'a1'
    },
    {
      id: 'p2', title: '怎么什么阿猫阿狗题材都可以发严肃文献了',
      author: { name: '用户10086', avatar: '10', color: 'c1' },
      date: '2026-12-12 22:18', views: 2140, likes: 96, comments: 54,
      excerpt: '不是反对通俗题材，是反对把“我喜欢”包装成“学术空白”。A 区最近有几篇投稿，摘要写得像招商 PPT，正文连基本的概念界定都没有。',
      content: [
        '不是反对通俗题材，是反对把“我喜欢”包装成“学术空白”。A 区最近有几篇投稿，摘要写得像招商 PPT，正文连基本的概念界定都没有。',
        '严肃文献的门槛不是题材，是问题意识。你写“异世界厕所的符号学”，只要真能说清楚它为什么值得研究，我也认。',
        '但“我家 OC 的魔法很帅”真的不必投 A 区，B 区或 C 区更适合。'
      ],
      linked: null
    },
    {
      id: 'p3', title: '求帮出主意：没有森林的世界长枪和弓箭如何制作',
      author: { name: '矮人铁匠', avatar: '矮', color: 'c5' },
      date: '2026-12-12 16:05', views: 640, likes: 28, comments: 21,
      excerpt: '地底世界没有成规模的森林，长弓肯定不现实。目前想到的是弩炮、气压发射和隧道里的短矛，但总觉得缺一种“单兵远程”。',
      content: [
        '地底世界没有成规模的森林，长弓肯定不现实。目前想到的是弩炮、气压发射和隧道里的短矛，但总觉得缺一种“单兵远程”。',
        '我的设定里是有菌毯和巨型苔藓的，纤维强度一般；金属加工很强，硫化物矿多。有没有人做过类似的科技树？'
      ],
      linked: 'a7'
    },
    {
      id: 'p4', title: '整理了一份设定投稿前的自查清单',
      author: { name: '帕拉拉', avatar: '帕', color: 'c2' },
      date: '2026-12-11 10:30', views: 1320, likes: 73, comments: 12,
      excerpt: '给第一次投稿的朋友：编号、摘要、引用、身份类别、是否允许下载，这五项先检查一遍，能省掉一半退稿。',
      content: [
        '给第一次投稿的朋友：编号、摘要、引用、身份类别、是否允许下载，这五项先检查一遍，能省掉一半退稿。',
        '尤其是 A 区：必须本尊身份；如果你用的是虚拟身份，系统会在提交时直接拦下，不用等编辑退。',
        '另外，引用站内文章一定要填对编号。编号错了，阅读页的 @ 关系就是断的。'
      ],
      linked: null
    },
    {
      id: 'p5', title: '有没有人考据过“魔力回路”这个词最早出自哪里',
      author: { name: '某位炼金学者', avatar: '炼', color: 'c4' },
      date: '2026-12-10 19:47', views: 480, likes: 19, comments: 9,
      excerpt: '我翻了几本旧设定集，最早似乎是一个 2018 年的短篇，但那个版本里回路还是“血管”的比喻，不是后来的工程术语。',
      content: [
        '我翻了几本旧设定集，最早似乎是一个 2018 年的短篇，但那个版本里回路还是“血管”的比喻，不是后来的工程术语。',
        '如果要做词源考据，可能需要把“回路”“脉络”“导管”三个词分开处理。有人有线索吗？'
      ],
      linked: 'a8'
    },
    {
      id: 'p6', title: '频道里能不能开一个“失败设定”专区',
      author: { name: '绿叶教授', avatar: '绿', color: 'c3' },
      date: '2026-12-09 08:12', views: 390, likes: 22, comments: 7,
      excerpt: '比起成功案例，我更想看那些被作者放弃的设定：为什么放弃、卡在哪里、后来有没有被别的文章救活。',
      content: [
        '比起成功案例，我更想看那些被作者放弃的设定：为什么放弃、卡在哪里、后来有没有被别的文章救活。',
        '失败设定往往比成功设定更能说明一个世界的边界。'
      ],
      linked: null
    }
  ];

  const channelReplies = [
    { postId: 'p1', unread: 1, replies: [
      { name: '用户10086', color: 'c1', time: '1 小时前', text: '蒙太奇的关键不是碎，而是碎片之间必须有可以被读者自行缝合的缝。否则就只是作者在故弄玄虚。', likes: 9 },
      { name: '帕拉拉', color: 'c2', time: '2 小时前', text: 'SN-A-20261212-8F3K 的注释部分确实很像档案。不过那篇的正文还是太“论文”了，蒙太奇感主要来自引文。', likes: 5 },
      { name: '黑猫不睡', color: 'c3', time: '1 小时前', text: '同意，正文和注释是两种声音。下次想试试让注释反过来推翻正文。', likes: 2 }
    ] },
    { postId: 'p3', unread: 0, replies: [
      { name: '用户10086', color: 'c1', time: '昨天', text: '没有森林的话，气压弩和短矛其实已经能覆盖大部分单兵场景；缺的是可靠的点火装置。', likes: 6 },
      { name: '矮人铁匠', color: 'c5', time: '昨天', text: '硫化物矿多，点火反而是强项，问题在密封和连续供气。', likes: 4 }
    ] },
    { postId: 'p4', unread: 0, replies: [
      { name: '黑猫不睡', color: 'c3', time: '2 天前', text: '自查清单很有用，建议再加一条：确认你的引用编号没有指向已删除的文章。', likes: 7 }
    ] }
  ];

  const notifications = [
    { id: 'n1', kind: '审核', title: '你的文章《潮汐图书馆》已进入 C 区审核队列', body: '预计 24 小时内完成初审。审核期间可在“我的投稿”中查看状态。', date: '2026-12-13 10:22', unread: true, from: '编辑部' },
    { id: 'n2', kind: '评论', title: '黑猫不睡回复了你的评论', body: '“同意，尤其是关于‘可被读者自行缝合’的那部分。”', date: '2026-12-13 09:58', unread: true, from: '黑猫不睡' },
    { id: 'n3', kind: '论战', title: '绿叶教授应战：论施法效率测量基准', body: '你的文章 SN-D-20261207-7V3H 收到一篇回应，已建立论战关系。', date: '2026-12-13 08:40', unread: true, from: '系统' },
    { id: 'n4', kind: '季刊', title: '《2026 冬季刊》已收录你的文章', body: '《玄幻灵力与西幻魔力概念的起源发展以及在叙事学上的应用异同》已收录于总第 12 期。', date: '2026-12-12 18:05', unread: false, from: '季刊编辑部' },
    { id: 'n5', kind: '预警', title: '你的文章收到评分预警', body: '《被隐藏的设定》当前评分为 -6.5，有效票数 29。稿件保持可见，建议根据评论修改。', date: '2026-12-11 21:30', unread: false, from: '系统' },
    { id: 'n6', kind: '系统', title: '关于评分公式试行的说明', body: '新版评分公式 K*(U-D)/(U+D+C) 已上线，K=12.5，C=15。详细说明见“关于”页。', date: '2026-12-08 12:00', unread: false, from: '站务组' },
    { id: 'n7', kind: '审核', title: '你的举报已受理', body: '举报工单 #R-20261207-03 已处理，被举报内容已折叠。', date: '2026-12-07 15:12', unread: false, from: '站务组' }
  ];

  const people = [
    { id: 'paper', name: '纸页之外', handle: 'beyondpage', avatar: '纸', color: 'c6', role: '读者', bio: '只读不写的设定爱好者，最近在补地底世界专题。', works: 0, followers: 42, following: 128 },
    { id: 'night', name: '夜航员', handle: 'nightferry', avatar: '夜', color: 'c7', role: '作者', bio: '写夜间航线与潮汐历法，偶尔投稿频道。', works: 8, followers: 310, following: 47 },
    { id: 'salt', name: '盐井', handle: 'saltwell', avatar: '盐', color: 'c8', role: '作者', bio: '材料学爱好者，坚信所有设定都要先通过预算表。', works: 5, followers: 190, following: 63 },
    { id: 'reader7', name: '第七位读者', handle: 'reader7', avatar: '七', color: 'c9', role: '读者', bio: '总是迟到，但会把文章读完。', works: 1, followers: 88, following: 31 },
    { id: 'moss', name: '苔藓工坊', handle: 'mossworks', avatar: '苔', color: 'c6', role: '作者', bio: '菌毯建筑与地下生态的长期观察者。', works: 6, followers: 164, following: 52 },
    { id: 'qiao', name: '桥下', handle: 'underbridge', avatar: '桥', color: 'c7', role: '读者', bio: '路过，读到好句子会留一句评论。', works: 0, followers: 23, following: 96 }
  ];

  const conversations = [
    { id: 'c1', userId: 'palala', unread: 2, time: '10:42', messages: [
      { from: 'them', text: '你看到《潮汐图书馆》的修改稿了吗？我想把第三段的借阅规则再收紧一点。', time: '10:37' },
      { from: 'me', text: '看到了。规则那里可以加一句“逾期者不得进入潮汐层”，但先别动主时间线。', time: '10:39' },
      { from: 'them', text: '好，我今晚改。另外季刊目录还差一篇 A 区文章，你有空看看？', time: '10:42' }
    ] },
    { id: 'c2', userId: 'heimao', unread: 1, time: '09:58', messages: [
      { from: 'them', text: '那篇“不可靠叙述”的稿子，我按你的意见补了注释。', time: '09:50' },
      { from: 'me', text: '好，我下午看。别把档案写得太老实。', time: '09:55' },
      { from: 'them', text: '遵命，已经让第 37 页失踪了。', time: '09:58' }
    ] },
    { id: 'c3', userId: 'jingling', unread: 0, time: '昨天', messages: [
      { from: 'them', text: '曼德拉碱那一批失败样本，我把记录整理成了附录。', time: '昨天 21:10' },
      { from: 'me', text: '收到，数据表很漂亮。下次别再用土壤微生物背锅了。', time: '昨天 21:16' }
    ] },
    { id: 'c4', userId: 'airen', unread: 0, time: '12-12', messages: [
      { from: 'them', text: '地底历法那篇被锁了，我打算补观测记录再申诉。', time: '12-12 18:20' },
      { from: 'me', text: '先补数据，申诉理由写“愿意修订”，别硬顶。', time: '12-12 18:26' }
    ] },
    { id: 'c5', userId: 'night', unread: 0, time: '12-11', messages: [
      { from: 'them', text: '想请教一下，潮汐层和热泉周期的时间换算，有没有现成编号？', time: '12-11 15:02' },
      { from: 'me', text: '可以看 SN-C-20261112-8Y4C，但那篇目前状态一般，引用时标注一下。', time: '12-11 15:10' }
    ] }
  ];

  const admin = {
    admins: [
      { id: 'u10086', name: '用户10086', role: '超级管理员', level: 1, status: '正常', email: 'user10086@example.com', since: '2024-03-18', lastLogin: '2026-12-17 15:42', password: '123456' },
      { id: 'palala', name: '帕拉拉', role: '内容编辑', level: 2, status: '正常', email: 'palala@example.com', since: '2024-04-02', lastLogin: '2026-12-17 14:18', password: '123456' },
      { id: 'heimao', name: '黑猫不睡', role: '内容编辑', level: 2, status: '正常', email: 'blackcat@example.com', since: '2024-07-11', lastLogin: '2026-12-16 22:40', password: '123456' },
      { id: 'jingling', name: '精灵医生', role: '社区管理员', level: 3, status: '正常', email: 'elfdoctor@example.com', since: '2024-09-08', lastLogin: '2026-12-16 18:02', password: '123456' },
      { id: 'qiao', name: '桥下', role: '季刊编辑', level: 4, status: '正常', email: 'qiao@example.com', since: '2024-11-03', lastLogin: '2026-12-14 20:16', password: '123456' },
      { id: 'moss', name: '苔藓工坊', role: '数据观察员', level: 5, status: '正常', email: 'moss@example.com', since: '2025-02-12', lastLogin: '2026-12-13 11:08', password: '123456' },
      { id: 'airen', name: '矮人铁匠', role: '实习审核', level: 6, status: '限流', email: 'dwarf@example.com', since: '2025-01-19', lastLogin: '2026-12-15 09:12', password: '123456' },
      { id: 'system', name: '系统', role: '审核模块', level: 0, status: '运行中', special: true, email: 'system@supernature.internal', since: '2024-01-01', lastLogin: '—' }
    ],
    loginRecords: [
      { adminId: 'u10086', name: '用户10086', time: '2026-12-17 15:42', ip: '183.192.26.18', device: 'Chrome · Windows', result: '成功' },
      { adminId: 'palala', name: '帕拉拉', time: '2026-12-17 14:18', ip: '116.228.44.7', device: 'Chrome · macOS', result: '成功' },
      { adminId: 'heimao', name: '黑猫不睡', time: '2026-12-16 22:40', ip: '101.80.132.9', device: 'Safari · iPadOS', result: '成功' },
      { adminId: 'jingling', name: '精灵医生', time: '2026-12-16 18:02', ip: '180.168.72.31', device: 'Chrome · Android', result: '成功' },
      { adminId: 'airen', name: '矮人铁匠', time: '2026-12-15 09:12', ip: '58.247.18.66', device: 'Edge · Windows', result: '成功' }
    ],
    systemInfo: {
      uptime: '17 天 06 小时',
      version: 'v3.4.1',
      status: '运行正常',
      lastUpdate: '2026-12-15 22:10',
      nextJob: '下一次自动评分判定：2026-12-18 09:00',
      modules: '审核队列 / 审计日志 / 评分判定 / 消息触达 / 季刊收稿'
    },
    systemUpdates: [
      { time: '2026-12-15 22:10', text: '评分判定阈值支持后台修改（精品 / 预警 / 锁定）' },
      { time: '2026-12-12 18:30', text: '新增发稿预警通知与 72 小时修改窗口' },
      { time: '2026-12-08 12:00', text: '评分公式更新至 v3（K=12.5，C=15）' },
      { time: '2026-12-01 09:00', text: '季刊收稿与常规审核解耦上线' }
    ],
    metrics: {
      pending: 18, today: 42, reports: 7, active: 1268,
      pendingDelta: '+4', todayDelta: '+12%', reportsDelta: '-2', activeDelta: '+8.6%'
    },
    queue: [
      { id: 'q1', no: 'SN-B-20261213-7P2L', title: '“设定集”正在杀死设定：对当前投稿生态的一个悲观观察', zone: 'B', author: '黑猫不睡', kind: '本尊', time: '10 分钟前', words: 4820, tags: ['行业观察', '设定集'] },
      { id: 'q2', no: 'SN-C-20261213-1N9S', title: '潮汐图书馆：一座建在鲸背上的移动档案馆', zone: 'C', author: '帕拉拉', kind: '本尊', time: '28 分钟前', words: 6130, tags: ['设定集', '建筑'] },
      { id: 'q3', no: 'SN-A-20261213-4M8V', title: '虚构地理的尺度问题：从“三天走完大陆”说起', zone: 'A', author: '用户10086', kind: '本尊', time: '46 分钟前', words: 8920, tags: ['地理', '叙事尺度'] },
      { id: 'q4', no: 'SN-D-20261213-6K2R', title: '应某位古神：晋升不是边界谈判，是统计偏差', zone: 'D', author: '某位古神', kind: '虚拟', time: '1 小时前', words: 3410, tags: ['论战', '晋升'] },
      { id: 'q5', no: 'SN-C-20261213-9T5W', title: '菌毯城市：一种没有砖石的地下聚居形态', zone: 'C', author: '矮人铁匠', kind: '本尊', time: '2 小时前', words: 5270, tags: ['建筑', '地底世界'] },
      { id: 'q6', no: 'SN-E-20261213-2H7J', title: '当炼金术士开始做期货：一篇行业喜剧', zone: 'E', author: '某位炼金学者', kind: '虚拟', time: '3 小时前', words: 2860, tags: ['轻松创作', '行业'] },
      { id: 'q7', no: 'SN-B-20261213-8C4Q', title: '读者不是不喜欢复杂设定，是不喜欢没有回报的复杂', zone: 'B', author: '绿叶教授', kind: '虚拟', time: '4 小时前', words: 3980, tags: ['读者研究', '设定'] },
      { id: 'q8', no: 'SN-A-20261213-5V1N', title: '“文献感”从何而来：虚构文本的版式与可信度', zone: 'A', author: '帕拉拉', kind: '本尊', time: '5 小时前', words: 7440, tags: ['编辑学', '版式'] }
    ],
    reports: [
      { id: 'R-20261213-07', target: '《地底历法考》', type: '分区不符', reporter: '绿叶教授', reason: '内容更接近设定分享，不应放在 C 区“设定分享”之外的推荐位。', time: '12-13 10:12', status: '待处理', priority: '中' },
      { id: 'R-20261213-06', target: '评论 #C-8821', type: '人身攻击', reporter: '黑猫不睡', reason: '评论直接攻击作者身份，而非文章内容。', time: '12-13 09:40', status: '待处理', priority: '高' },
      { id: 'R-20261213-05', target: '《为什么你的世界观需要一份预算表》', type: '转载未声明', reporter: '帕拉拉', reason: '正文与某外部博客高度相似，未标注原文链接。', time: '12-13 08:55', status: '处理中', priority: '高' },
      { id: 'R-20261212-12', target: '《潮汐图书馆》', type: '违规内容', reporter: '用户10086', reason: '配图疑似包含未授权地图素材。', time: '12-12 22:10', status: '待处理', priority: '中' },
      { id: 'R-20261212-09', target: '帖子 #P-2041', type: '广告引流', reporter: '精灵医生', reason: '频道帖子附带外部付费群链接。', time: '12-12 19:32', status: '已处理', priority: '低' },
      { id: 'R-20261212-04', target: '《被隐藏的设定》', type: '评分异常', reporter: '系统', reason: '短时间内收到 12 个新注册账号的集中点踩。', time: '12-12 16:08', status: '待处理', priority: '高' }
    ],
    appeals: [
      { id: 'AP-20261213-02', user: '矮人铁匠', target: '《地底历法考》', reason: '认为“过度推测”不应直接锁定，愿意补充观测数据。', time: '12-13 09:12', status: '待复核' },
      { id: 'AP-20261212-08', user: '某位炼金学者', target: '评论 #C-8790', reason: '被折叠的评论只是讽刺，不构成人身攻击。', time: '12-12 20:44', status: '待复核' },
      { id: 'AP-20261212-05', user: '绿叶教授', target: '账号限流', reason: '近期多次被举报，但举报均来自同一 IP 段。', time: '12-12 14:20', status: '处理中' },
      { id: 'AP-20261211-11', user: '黑猫不睡', target: '《被隐藏的设定》评分', reason: '请求核查异常点踩，并保留文章可见。', time: '12-11 22:05', status: '已通过' }
    ],
    usersAdmin: [
      { id: 'u10086', name: '用户10086', handle: 'user10086', role: '管理员', identities: 2, works: 33, status: '正常', joined: '2024-03-18', last: '2026-12-13 10:20' },
      { id: 'palala', name: '帕拉拉', handle: 'palala', role: '编辑 / 管理员', identities: 2, works: 21, status: '正常', joined: '2024-01-09', last: '2026-12-13 10:18' },
      { id: 'heimao', name: '黑猫不睡', handle: 'blackcat', role: '作者', identities: 2, works: 24, status: '正常', joined: '2024-06-02', last: '2026-12-13 09:58' },
      { id: 'jingling', name: '精灵医生', handle: 'elfdoctor', role: '作者', identities: 2, works: 12, status: '正常', joined: '2024-08-21', last: '2026-12-12 21:10' },
      { id: 'airen', name: '矮人铁匠', handle: 'dwarf', role: '作者', identities: 2, works: 15, status: '限流', joined: '2024-09-15', last: '2026-12-13 09:12' },
      { id: 'new01', name: '纸页之外', handle: 'beyondpage', role: '读者', identities: 1, works: 0, status: '正常', joined: '2026-12-10', last: '2026-12-13 08:30' }
    ],
    audit: [
      { id: 'L-88231', time: '12-13 10:24', actor: '帕拉拉', action: '审核通过', target: 'SN-A-20261213-5V1N', detail: 'A 区初审通过，转入终审', type: 'ok' },
      { id: 'L-88230', time: '12-13 10:18', actor: '系统', action: '自动阈值触发', target: 'SN-A-20261122-5D8Q', detail: '评分 -6.5，有效票 29，生成预警记录', type: 'warn' },
      { id: 'L-88229', time: '12-13 10:12', actor: '用户10086', action: '处理举报', target: 'R-20261213-07', detail: '举报成立，内容降权，保留可见', type: 'ok' },
      { id: 'L-88228', time: '12-13 09:58', actor: '黑猫不睡', action: '发表评论', target: 'SN-A-20261212-8F3K', detail: '评论 #C-8830', type: 'default' },
      { id: 'L-88227', time: '12-13 09:40', actor: '系统', action: '异常投票拦截', target: 'SN-A-20261122-5D8Q', detail: '12 个新账号集中点踩，已冻结计票', type: 'danger' },
      { id: 'L-88226', time: '12-13 09:12', actor: '矮人铁匠', action: '提交申诉', target: 'AP-20261213-02', detail: '对《地底历法考》锁定提出复核', type: 'warn' },
      { id: 'L-88225', time: '12-13 08:55', actor: '帕拉拉', action: '举报转办', target: 'R-20261213-05', detail: '转载未声明，转内容组', type: 'default' },
      { id: 'L-88224', time: '12-13 08:30', actor: '系统', action: '登录失败', target: 'new01', detail: '连续 3 次密码错误，触发验证码', type: 'danger' }
    ],
    messages: [
      { id: 'm1', type: '公告', title: '关于 2027 春季刊“传承与误读”的征稿说明', status: '已发布', date: '2026-12-13 09:00', reach: '12,846 人', author: '帕拉拉', body: ['本期季刊以“传承与误读”为主题，欢迎围绕设定被误读、被改写、被重新解释的过程投稿。', '征稿截止时间为 2027-01-20。所有投稿先进入常规审核，通过后再进入季刊评审，两者相互独立。'] },
      { id: 'm2', type: '站内信', title: '评分公式试行说明（2026-12 版）', status: '已发送', date: '2026-12-08 12:00', reach: '全部作者', author: '站务组', body: ['新版评分公式为 Score = K × (U - D) / (U + D + C)，其中 K=12.5，C=15。', '前台显示一位小数，判定阈值时使用未四舍五入的原始数值。'] },
      { id: 'm3', type: '审核通知', title: '你的文章已进入 A 区终审', status: '已发送', date: '2026-12-12 18:05', reach: '用户10086', author: '系统', body: ['《玄幻灵力与西幻魔力概念的起源发展以及在叙事学上的应用异同》已完成初审，进入终审。'] },
      { id: 'm4', type: '公告', title: '关于频道新增“失败设定”标签的投票', status: '草稿', date: '2026-12-11 15:20', reach: '—', author: '用户10086', body: ['是否在频道新增“失败设定”标签？投票期为 7 天。'] }
    ],
    roles: [
      { name: '超级管理员', desc: '拥有全部权限，可管理管理员账号与系统参数。', members: 1, color: 'accent' },
      { name: '内容编辑', desc: '负责文章审核、季刊评审、内容降权与恢复。', members: 2, color: 'pine' },
      { name: '社区管理员', desc: '处理举报、申诉、评论与频道内容。', members: 1, color: 'indigo' },
      { name: '季刊编辑', desc: '管理季刊期目、征稿与收录，不处理常规审核。', members: 1, color: 'gold' },
      { name: '数据观察员', desc: '只读访问统计、审计日志与评分记录。', members: 1, color: 'violet' },
      { name: '实习审核', desc: '仅可查看队列并提交初审意见，不能终审。', members: 1, color: 'ink' }
    ]
  };

  window.SN = window.SN || {};
  window.SN.data = { zones, users, identities, articles, journals, currentCall, posts, channelReplies, notifications, admin, people, conversations };
})();
