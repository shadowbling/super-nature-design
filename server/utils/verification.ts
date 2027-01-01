import { randomInt } from 'node:crypto'
import { dbOne, dbQuery, dbRun, nowIso } from './db'
import { apiError, clientIp } from './http'
import { hashPassword, verifyPassword } from './auth'
import { isEmailConfigured, readEmailConfig, sendTemplateEmail } from './email'
import type { H3Event } from 'h3'

export const CODE_TTL_MINUTES = 10
export const RESEND_SECONDS = 60
export const MAX_ATTEMPTS = 5
const IP_HOURLY_LIMIT = 30
const PURPOSES = new Set(['register', 'verify_email', 'reset_password'])

export function normalizeEmail(value: any) {
  return String(value ?? '').trim().toLowerCase()
}

export function isValidEmail(value: any) {
  const v = normalizeEmail(value)
  return v.length >= 3 && v.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
}

export function requireValidEmail(value: any) {
  const email = normalizeEmail(value)
  if (!isValidEmail(email)) throw apiError(422, '邮箱格式不正确', 'invalid_email')
  return email
}

export async function issueCode(event: H3Event, opts: { purpose: string; email: any; userId?: string | null; payload?: any }) {
  if (!PURPOSES.has(opts.purpose)) throw new Error('invalid verification purpose')
  const target = requireValidEmail(opts.email)
  const nowMs = Date.now()
  const now = nowIso()
  const latest = await dbOne<any>('SELECT created_at FROM email_verification_codes WHERE purpose=? AND email=? ORDER BY id DESC LIMIT 1', [opts.purpose, target])
  if (latest) {
    const waitMs = RESEND_SECONDS * 1000 - (nowMs - Date.parse(latest.created_at))
    if (waitMs > 0) throw apiError(429, `验证码发送过于频繁，请 ${Math.ceil(waitMs / 1000)} 秒后再试`, 'code_too_soon')
  }
  const ip = clientIp(event)
  if (ip) {
    const since = new Date(nowMs - 3600 * 1000).toISOString()
    const row = await dbOne<any>('SELECT COUNT(*) AS n FROM email_verification_codes WHERE ip=? AND created_at>?', [ip, since])
    if (Number(row?.n || 0) >= IP_HOURLY_LIMIT) throw apiError(429, '请求过于频繁，请稍后再试', 'code_rate_limited')
  }
  const code = String(randomInt(0, 1000000)).padStart(6, '0')
  const expiresAt = new Date(nowMs + CODE_TTL_MINUTES * 60 * 1000).toISOString()
  await dbRun("UPDATE email_verification_codes SET invalidated_at=?, payload_json='{}' WHERE purpose=? AND email=? AND consumed_at IS NULL AND invalidated_at IS NULL", [now, opts.purpose, target])
  const result = await dbRun(`INSERT INTO email_verification_codes(purpose, email, user_id, code_hash, payload_json, attempts, ip, created_at, expires_at)
    VALUES(?,?,?,?,?,0,?,?,?)`, [opts.purpose, target, opts.userId || null, hashPassword(code), JSON.stringify(opts.payload || {}), ip || null, now, expiresAt])
  return { id: result.insertId, code, email: target, expiresAt, ttlMinutes: CODE_TTL_MINUTES, resendAfterSeconds: RESEND_SECONDS }
}

export async function deliverCode(issued: { id: number; code: string; email: string }, purposeLabel: string) {
  const isDev = process.env.NODE_ENV !== 'production'
  const config = readEmailConfig()
  if (!config || !config.templates?.verification) {
    if (isDev) {
      console.log(`[DEV EMAIL CODE] ${issued.email} ${purposeLabel}: ${issued.code}`)
      return { devCode: issued.code }
    }
    throw apiError(503, '邮件验证码模板尚未配置', 'email_template_not_configured')
  }
  try {
    await sendTemplateEmail({
      to: issued.email,
      subject: `Super Nature ${purposeLabel}验证码`,
      templateId: Number(config.templates.verification),
      templateData: { code: issued.code, purpose: purposeLabel, minutes: String(CODE_TTL_MINUTES) }
    })
    return {}
  } catch (error: any) {
    await dbRun("UPDATE email_verification_codes SET invalidated_at=?, payload_json='{}' WHERE id=? AND invalidated_at IS NULL", [nowIso(), issued.id]).catch(() => {})
    if (String(error?.message || '') === 'email_not_configured' || String(error?.message || '') === 'email_template_not_configured') {
      throw apiError(503, '邮件验证码模板尚未配置', 'email_template_not_configured')
    }
    throw apiError(503, '验证码发送失败，请稍后重试', 'email_send_failed')
  }
}

export async function checkCode(opts: { purpose: string; email: any; code: any }) {
  const target = normalizeEmail(opts.email)
  const now = nowIso()
  const row = await dbOne<any>(`SELECT * FROM email_verification_codes WHERE purpose=? AND email=? AND consumed_at IS NULL AND invalidated_at IS NULL ORDER BY id DESC LIMIT 1`, [opts.purpose, target])
  if (!row) throw apiError(422, '验证码无效或已过期，请重新获取', 'code_invalid')
  if (String(row.expires_at) <= now) {
    await dbRun("UPDATE email_verification_codes SET invalidated_at=?, payload_json='{}' WHERE id=? AND invalidated_at IS NULL", [now, row.id])
    throw apiError(422, '验证码已过期，请重新获取', 'code_expired')
  }
  if (Number(row.attempts) >= MAX_ATTEMPTS) throw apiError(429, '验证码错误次数过多，请重新获取', 'code_attempts_exceeded')
  const input = String(opts.code ?? '').trim()
  if (!/^[0-9]{6}$/.test(input) || !verifyPassword(input, row.code_hash)) {
    const attempts = Number(row.attempts) + 1
    if (attempts >= MAX_ATTEMPTS) {
      await dbRun("UPDATE email_verification_codes SET attempts=?, invalidated_at=?, payload_json='{}' WHERE id=?", [attempts, now, row.id])
      throw apiError(429, '验证码错误次数过多，请重新获取', 'code_attempts_exceeded')
    }
    await dbRun('UPDATE email_verification_codes SET attempts=? WHERE id=?', [attempts, row.id])
    throw apiError(422, '验证码不正确', 'code_invalid')
  }
  return row
}

export async function consumeCode(row: any) {
  const result = await dbRun("UPDATE email_verification_codes SET consumed_at=?, payload_json='{}' WHERE id=? AND consumed_at IS NULL AND invalidated_at IS NULL", [nowIso(), row.id])
  if (!result.affectedRows) throw apiError(422, '验证码已失效，请重新获取', 'code_invalid')
}
