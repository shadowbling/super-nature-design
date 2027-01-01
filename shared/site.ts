export const ZONES = [
  {
    key: 'A', name: '研究论文', en: 'RESEARCH ARTICLES', color: 'indigo',
    desc: '文学理论、叙事学与设定研究等研究性论文。需本尊身份投稿，审核标准最高。', note: '仅本尊身份'
  },
  {
    key: 'B', name: '评论与争鸣', en: 'CRITICAL ESSAYS', color: 'accent',
    desc: '观点、评论、分析与行业观察。A 区未通过者可改投 B 区，本尊或虚拟身份均可。', note: '本尊 / 虚拟身份'
  },
  {
    key: 'C', name: '设定档案', en: 'WORLDBUILDING ARCHIVE', color: 'pine',
    desc: '以 wiki、假文献或档案格式整理设定、设定集与技术树，支持联合投稿。', note: '可联合投稿'
  },
  {
    key: 'D', name: '论战与回应', en: 'DEBATE & RESPONSE', color: 'violet',
    desc: '对站内文章发起 @ 反驳或回应。反驳身份类别须与被反驳文章的作者身份类别一致。', note: '身份类别须一致'
  },
  {
    key: 'E', name: '衍生创作', en: 'DERIVATIVE WRITING', color: 'gold',
    desc: '基于站内已有设定的二次创作与情节演绎。引用必须标注，不得干涉他人主时间线。', note: '引用须标注'
  }
] as const

export type ZoneKey = 'A' | 'B' | 'C' | 'D' | 'E'
export const ZONE_KEYS: ZoneKey[] = ['A', 'B', 'C', 'D', 'E']
export const ZONE_MAP = Object.fromEntries(ZONES.map((z) => [z.key, z])) as Record<string, (typeof ZONES)[number]>

export function zoneOf(key: any) {
  return ZONE_MAP[String(key)] || ZONE_MAP.C
}

export const SITE = {
  name: 'Super Nature',
  tagline: '虚构设定文献库',
  description: '把虚构世界，写成可被引用的文献。',
  fictitiousNotice: '本站所有文章、期刊、身份与事件均为虚构设定与创作示例，不构成真实出版物或学术记录。'
}

export const STATUS_LABELS: Record<string, string> = {
  pending: '待审核', rejected: '已退回', withdrawn: '已撤回', hidden: '已隐藏', deleted: '已删除', draft: '草稿',
  published: '已发布'
}
