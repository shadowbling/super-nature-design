import { defineEventHandler, readBody } from 'h3'
import { dbOne, dbRun, nowIso } from '../../../utils/db'
import { apiError, clientIp, requireString } from '../../../utils/http'
import { adminDto, recordAdminLogin, startAdminSession, verifyPassword } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  const body = await readBody<any>(event)
  const username = requireString(body?.username || body?.account, '管理员账号', 1, 120)
  const password = requireString(body?.password, '密码', 1, 128)
  const admin = await dbOne<any>(`SELECT a.*, r.name AS role_name, r.level AS role_level, r.permissions_json AS role_permissions_json
    FROM admins a JOIN admin_roles r ON r.id=a.role_id
    WHERE (LOWER(a.username)=LOWER(?) OR LOWER(a.email)=LOWER(?)) AND a.status='active' LIMIT 1`, [username, username])
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    await recordAdminLogin(event, { adminId: admin?.id, username, success: false, reason: '账号或密码错误' })
    throw apiError(401, '管理员账号或密码错误', 'invalid_admin_credentials')
  }
  const now = nowIso()
  await dbRun('UPDATE admins SET last_login_at=?, last_login_ip=? WHERE id=?', [now, clientIp(event), admin.id])
  await startAdminSession(event, admin.id)
  await recordAdminLogin(event, { adminId: admin.id, username, success: true })
  const fresh = await dbOne<any>(`SELECT a.*, r.name AS role_name, r.level AS role_level, r.permissions_json AS role_permissions_json
    FROM admins a JOIN admin_roles r ON r.id=a.role_id WHERE a.id=?`, [admin.id])
  return { admin: adminDto(fresh) }
})
