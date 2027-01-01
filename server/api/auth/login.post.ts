import { defineEventHandler, readBody } from 'h3'
import { dbOne, dbRun, nowIso } from '../../utils/db'
import { apiError, clientIp, requireString } from '../../utils/http'
import { recordUserLogin, startUserSession, userDto, verifyPassword } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const body = await readBody<any>(event)
  const account = requireString(body?.account, '账号', 1, 120)
  const password = requireString(body?.password, '密码', 1, 128)
  let user: any = null
  if (account.includes('@')) user = await dbOne<any>('SELECT * FROM users WHERE LOWER(email)=LOWER(?) AND deleted_at IS NULL LIMIT 1', [account])
  else if (/^[+0-9][0-9+\-() ]{4,}$/.test(account)) user = await dbOne<any>('SELECT * FROM users WHERE phone=? AND deleted_at IS NULL LIMIT 1', [account])
  if (!user) {
    user = await dbOne<any>('SELECT * FROM users WHERE (LOWER(nickname)=LOWER(?) OR LOWER(handle)=LOWER(?)) AND deleted_at IS NULL LIMIT 1', [account, account])
  }
  if (!user || !verifyPassword(password, user.password_hash)) {
    await recordUserLogin(event, { userId: user?.id, account, success: false, reason: '账号或密码错误' })
    throw apiError(401, '账号或密码错误', 'invalid_credentials')
  }
  if (user.status === 'banned' || user.status === 'deleted') {
    await recordUserLogin(event, { userId: user.id, account, success: false, reason: '账号不可用' })
    throw apiError(403, '账号当前不可登录', 'account_unavailable')
  }
  const now = nowIso()
  await dbRun('UPDATE users SET last_login_at=?, last_login_ip=?, updated_at=? WHERE id=?', [now, clientIp(event), now, user.id])
  await startUserSession(event, user.id)
  await recordUserLogin(event, { userId: user.id, account, success: true })
  const fresh = await dbOne<any>('SELECT * FROM users WHERE id=?', [user.id])
  return { user: userDto(fresh, true) }
})
