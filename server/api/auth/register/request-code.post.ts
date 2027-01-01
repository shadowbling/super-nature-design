import { defineEventHandler, readBody } from 'h3'
import { dbOne } from '../../../utils/db'
import { hashPassword } from '../../../utils/auth'
import { apiError, optionalString, requireString } from '../../../utils/http'
import { CODE_TTL_MINUTES, RESEND_SECONDS, deliverCode, issueCode, requireValidEmail } from '../../../utils/verification'

export default defineEventHandler(async (event) => {
  const body = await readBody<any>(event)
  const nickname = requireString(body?.nickname, '昵称', 2, 24)
  const password = requireString(body?.password, '密码', 6, 128)
  if (body?.passwordConfirm != null && String(body.passwordConfirm) !== String(body.password)) {
    throw apiError(422, '两次输入的密码不一致', 'password_mismatch')
  }
  const email = requireValidEmail(requireString(body?.email, '邮箱', 1, 120))
  const phone = optionalString(body?.phone, '手机号', 32) || null
  if (phone && !/^[0-9+\-() ]{5,32}$/.test(phone)) throw apiError(422, '手机号格式不正确', 'invalid_phone')
  const [nick, mail, tel] = await Promise.all([
    dbOne<any>('SELECT id FROM users WHERE LOWER(nickname)=LOWER(?) LIMIT 1', [nickname]),
    dbOne<any>('SELECT id FROM users WHERE LOWER(email)=LOWER(?) LIMIT 1', [email]),
    phone ? dbOne<any>('SELECT id FROM users WHERE phone=? LIMIT 1', [phone]) : Promise.resolve(null)
  ])
  if (nick) throw apiError(409, '昵称已被使用', 'field_taken')
  if (mail) throw apiError(409, '邮箱已被使用', 'field_taken')
  if (tel) throw apiError(409, '手机号已被使用', 'field_taken')
  const issued = await issueCode(event, { purpose: 'register', email, payload: { nickname, passwordHash: hashPassword(password), phone } })
  const extra = await deliverCode(issued, '注册账号')
  return {
    ok: true, email: issued.email, expiresAt: issued.expiresAt,
    expiresInSeconds: CODE_TTL_MINUTES * 60, resendAfterSeconds: RESEND_SECONDS,
    message: '验证码已发送至邮箱，请查收', ...extra
  }
})
