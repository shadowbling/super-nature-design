import { defineEventHandler, readBody } from 'h3'
import { dbRun, nowIso } from '../../utils/db'
import { apiError, requireString } from '../../utils/http'
import { clearUserSession, hashPassword, requireUser, verifyPassword } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<any>(event)
  const current = requireString(body?.currentPassword, '当前密码', 1, 128)
  const next = requireString(body?.newPassword, '新密码', 8, 128)
  if (body?.confirmPassword != null && String(body.confirmPassword) !== String(body.newPassword)) {
    throw apiError(422, '两次输入的新密码不一致', 'password_mismatch')
  }
  if (!verifyPassword(current, user.password_hash)) throw apiError(403, '当前密码不正确', 'wrong_password')
  if (current === next) throw apiError(422, '新密码不能与当前密码相同', 'same_password')
  await dbRun('UPDATE users SET password_hash=?, updated_at=? WHERE id=?', [hashPassword(next), nowIso(), user.id])
  await dbRun('DELETE FROM user_sessions WHERE user_id=?', [user.id])
  await clearUserSession(event)
  return { ok: true, message: '密码已修改，请重新登录。' }
})
