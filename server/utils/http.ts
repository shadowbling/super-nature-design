import { createError, getHeader, getRequestIP, type H3Event } from 'h3'

export type BodyBlock = {
  t: 'p' | 'h2' | 'quote' | 'fig' | 'image' | 'pdf'
  x?: string
  fileId?: string
}

export function apiError(statusCode: number, message: string, code = 'request_error') {
  return createError({
    statusCode,
    statusMessage: message,
    message,
    data: { code, message }
  })
}

export function parseJson<T>(value: any, fallback: T): T {
  if (value == null) return fallback
  if (typeof value === 'object') return value as T
  try { return JSON.parse(String(value)) as T } catch { return fallback }
}

export function requireString(value: any, label: string, min = 1, max = 500) {
  if (typeof value !== 'string') throw apiError(422, `请填写${label}`, 'validation_error')
  const text = value.trim()
  if (text.length < min) throw apiError(422, `${label}至少需要 ${min} 个字`, 'validation_error')
  if (text.length > max) throw apiError(422, `${label}不能超过 ${max} 个字`, 'validation_error')
  return text
}

export function optionalString(value: any, label: string, max = 500) {
  if (value == null) return ''
  if (typeof value !== 'string') throw apiError(422, `${label}格式不正确`, 'validation_error')
  const text = value.trim()
  if (text.length > max) throw apiError(422, `${label}不能超过 ${max} 个字`, 'validation_error')
  return text
}

export function optionalUrl(value: any, label = '链接') {
  if (value == null || String(value).trim() === '') return null
  let text = String(value).trim()
  if (text.length > 1000) throw apiError(422, `${label}过长`, 'validation_error')
  if (!/^https?:\/\//i.test(text)) text = 'https://' + text
  try {
    const url = new URL(text)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('protocol')
    return url.toString()
  } catch {
    throw apiError(422, `${label}格式不正确`, 'validation_error')
  }
}

export function toInt(value: any, fallback: number, min = 1, max = 100000) {
  const n = Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export function bool(value: any, fallback = false) {
  if (value == null) return fallback
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  return ['1', 'true', 'on', 'yes'].includes(String(value).toLowerCase())
}

export function oneOf<T extends string>(value: any, allowed: readonly T[], label: string): T {
  const text = String(value ?? '')
  if (!allowed.includes(text as T)) throw apiError(422, `${label}不正确`, 'validation_error')
  return text as T
}

export function normalizeTags(input: any): string[] {
  let tags: any[] = []
  if (Array.isArray(input)) tags = input
  else if (typeof input === 'string') tags = input.split(/[,，]/)
  else if (input == null) tags = []
  else throw apiError(422, '关键词格式不正确', 'validation_error')
  const out: string[] = []
  for (const raw of tags) {
    const name = String(raw ?? '').trim().replace(/\s+/g, ' ')
    if (!name) continue
    if (name.length > 20) throw apiError(422, '单个关键词不能超过 20 个字符', 'validation_error')
    if (!out.includes(name)) out.push(name)
    if (out.length > 6) throw apiError(422, '最多填写 6 个关键词', 'validation_error')
  }
  if (!out.length) throw apiError(422, '至少填写 1 个关键词', 'validation_error')
  return out
}

export function normalizeBody(input: any): { body: BodyBlock[] | null; text: string } {
  if (input == null) return { body: null, text: '' }
  if (typeof input === 'string') {
    const text = input.trim()
    if (!text) return { body: null, text: '' }
    const blocks: BodyBlock[] = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => {
      if (p.startsWith('## ')) return { t: 'h2', x: p.slice(3).trim() }
      if (p.startsWith('> ')) return { t: 'quote', x: p.slice(2).trim() }
      return { t: 'p', x: p }
    })
    return { body: blocks, text: blocks.map((b) => b.x || '').join('\n') }
  }
  if (!Array.isArray(input)) throw apiError(422, '正文格式不正确', 'validation_error')
  const blocks: BodyBlock[] = []
  for (const raw of input.slice(0, 2000)) {
    if (!raw || typeof raw !== 'object') continue
    const t = ['p', 'h2', 'quote', 'fig', 'image', 'pdf'].includes(raw.t) ? raw.t : 'p'
    if (t === 'image' || t === 'pdf') {
      if (raw.fileId) blocks.push({ t, fileId: String(raw.fileId) })
      continue
    }
    if (typeof raw.x !== 'string') continue
    const x = raw.x.trim()
    if (!x) continue
    blocks.push({ t, x })
  }
  return {
    body: blocks.length ? blocks : null,
    text: blocks.filter((b) => b.x).map((b) => b.x).join('\n')
  }
}

export function clientIp(event: H3Event) {
  const forwarded = getHeader(event, 'x-forwarded-for')
  if (forwarded) return String(forwarded).split(',')[0].trim()
  try { return getRequestIP(event) || '127.0.0.1' } catch { return '127.0.0.1' }
}

export function userAgent(event: H3Event) {
  return String(getHeader(event, 'user-agent') || '').slice(0, 500)
}

export function assertSameOrigin(event: H3Event) {
  const method = String(event.node.req.method || 'GET').toUpperCase()
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return
  const origin = getHeader(event, 'origin')
  if (!origin) return
  const host = getHeader(event, 'x-forwarded-host') || getHeader(event, 'host') || ''
  try {
    if (new URL(origin).host === host) return
  } catch {}
  throw apiError(403, '请求来源不被允许', 'origin_not_allowed')
}
