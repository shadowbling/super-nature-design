import { defineEventHandler, readBody } from 'h3'
import { dbOne, dbRun } from '../../../utils/db'
import { apiError, requireString } from '../../../utils/http'
import { requireUser, verifyPassword } from '../../../utils/auth'
import { CODE_TTL_MINUTES, RESEND_SECONDS, deliverCode, issueCode, normalizeEmail, requireValidEmail } from '../../../utils/verification'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<any>(event)
  const password = requireString(body?.password, '当前密码', 1, 128)
  if (!verifyPassword(password, user.password_hash)) throw apiError(403, '当前密码不正确', 'wrong_password')
  const email = requireValidEmail(requireString(body?.email, '邮箱', 1, 120))
  if (normalizeEmail(user.email) === email && user.email_verified_at) throw apiError(422, '该邮箱已经完成验证', 'email_already_verified')
  const exists = await dbOne<any>('SELECT id FROM users WHERE LOWER(email)=LOWER(?) AND id<>? LIMIT 1', [email, user.id])
  if (exists) throw apiError(409, '邮箱已被使用', 'field_taken')
  const issued = await issueCode(event, { purpose: 'verify_email', email, userId: user.id })
  const extra = await deliverCode(issued, '邮箱验证')
  return {
    ok: true, email: issued.email, expiresAt: issued.expiresAt,
    expiresInSeconds: CODE_TTL_MINUTES * 60, resendAfterSeconds: RESEND_SECONDS,
    message: '验证码已发送至邮箱，请查收', ...extra
  }
})
