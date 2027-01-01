import { apiError } from './http'

/**
 * Baseline content filter for article comments and channel replies.
 * Add site-specific words without rebuilding by setting SN_MODERATION_EXTRA_WORDS
 * (comma-separated) in the environment.
 *
 * Matching is deliberately conservative: Chinese terms are compared after
 * removing whitespace, punctuation and zero-width characters; English terms
 * require word boundaries. We only list explicit insults and sexual content,
 * not ordinary single characters such as "操" or "干".
 */
const CN_TERMS = [
  '操你', '操蛋', '草泥马', '草你妈', '你妈的', '他妈的', '她妈的', '妈的', '卧槽',
  '傻逼', '傻比', '傻b', '煞笔', '沙比', '二逼', '装逼', '智障', '脑残', '弱智',
  '贱人', '贱货', '婊子', '表子', '狗日的', '狗娘养的', '王八蛋', '混蛋', '畜生',
  '杂种', '野种', '去死吧', '滚蛋', '狗东西', '龟儿子',
  '嫖娼', '卖淫', '妓女', '鸡婆', '约炮', '约啪', '一夜情', '裸聊', '裸照', '黄片',
  '黄网', '色情', '淫秽', '淫荡', '骚货', '发骚', '发浪', '浪货', '成人视频', '成人网站',
  '性交', '口交', '肛交', '阴茎', '阴道', '射精', '自慰', '做爱', '鸡巴', '屌毛',
  '精液', '援交', '楼凤', '包夜', '外围女', '肉棒', '骚逼'
]
const EN_TERMS = [
  'fuck', 'fucking', 'fucker', 'shit', 'bitch', 'asshole', 'porn', 'pussy', 'dick',
  'cock', 'cunt', 'whore', 'slut', 'nigger', 'nigga', 'rape', 'incest', 'blowjob',
  'handjob', 'milf'
]

function normalize(value: string) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
}
function compact(value: string) {
  return normalize(value).replace(/[^\p{L}\p{N}]+/gu, '')
}
function extraTerms() {
  return String(process.env.SN_MODERATION_EXTRA_WORDS || '')
    .split(/[,，\n]/)
    .map((item) => compact(item))
    .filter((item) => item.length >= 2)
}

export function containsSensitiveContent(value: string) {
  const raw = normalize(value)
  if (!raw) return false
  const squeezed = compact(value)
  const cn = [...CN_TERMS, ...extraTerms()]
  if (cn.some((term) => squeezed.includes(compact(term)))) return true
  return EN_TERMS.some((term) => new RegExp(`(^|[^a-z])${term}([^a-z]|$)`, 'i').test(raw))
}

export function assertCleanContent(value: string, label = '内容') {
  if (containsSensitiveContent(value)) {
    throw apiError(422, `${label}包含不适宜发布的词语，请修改后再提交`, 'sensitive_content')
  }
  return value
}
