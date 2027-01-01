import { defineEventHandler, readBody } from 'h3'
import { dbOne, dbRun, nowIso } from '../../../utils/db'
import { apiError, requireString } from '../../../utils/http'
import { requireUser } from '../../../utils/auth'
import { checkCode, consumeCode, requireValidEmail } from '../../../utils/verification'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<any>(event)
  const target = requireValidEmail(requireString(body?.email, '邮箱', 1, 120))
  const record = await checkCode({ purpose: 'verify_email', email: target, code: requireString(body?.code, '邮箱验证码', 1, 12) })
  if (record.user_id !== user.id) throw apiError(422, '验证码无效或已过期，请重新获取', 'code_invalid')
  const exists = await dbOne<any>('SELECT id FROM users WHERE LOWER(email)=LOWER(?) AND id<>? LIMIT 1', [target, user.id])
  if (exists) throw apiError(409, '邮箱已被使用', 'field_taken')
  const now = nowIso()
  await consumeCode(record)
  await dbRun('UPDATE users SET email=?, email_verified_at=?, updated_at=? WHERE id=?', [target, now, now, user.id])
  return { ok: true, email: target, emailVerifiedAt: now }
})
