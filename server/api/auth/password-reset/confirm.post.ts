import { defineEventHandler, readBody } from 'h3'
import { dbOne, dbRun, nowIso } from '../../../utils/db'
import { apiError, requireString } from '../../../utils/http'
import { hashPassword } from '../../../utils/auth'
import { checkCode, consumeCode, requireValidEmail } from '../../../utils/verification'

export default defineEventHandler(async (event) => {
  const body = await readBody<any>(event)
  const email = requireValidEmail(requireString(body?.email, '邮箱', 1, 120))
  const code = requireString(body?.code, '邮箱验证码', 1, 12)
  const next = requireString(body?.newPassword, '新密码', 8, 128)
  if (body?.confirmPassword != null && String(body.confirmPassword) !== String(body.newPassword)) {
    throw apiError(422, '两次输入的新密码不一致', 'password_mismatch')
  }
  const user = await dbOne<any>('SELECT * FROM users WHERE LOWER(email)=LOWER(?) AND deleted_at IS NULL LIMIT 1', [email])
  if (!user || !user.email_verified_at) throw apiError(422, '验证码无效或已过期，请重新获取', 'code_invalid')
  const record = await checkCode({ purpose: 'reset_password', email, code })
  if (record.user_id && record.user_id !== user.id) throw apiError(422, '验证码无效或已过期，请重新获取', 'code_invalid')
  await consumeCode(record)
  await dbRun('UPDATE users SET password_hash=?, updated_at=? WHERE id=?', [hashPassword(next), nowIso(), user.id])
  await dbRun('DELETE FROM user_sessions WHERE user_id=?', [user.id])
  return { ok: true, message: '密码已重置，请使用新密码登录。' }
})
