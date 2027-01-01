import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { deleteCookie, getCookie, getHeader, setCookie, type H3Event } from 'h3'
import { dbOne, dbRun, nowIso, randomId } from './db'
import { apiError, clientIp, parseJson, userAgent } from './http'
import { ADMIN_COOKIE, USER_COOKIE } from './config'
import { fmtDate, fmtDateTime } from './format'

export type UserRow = Record<string, any> & { id: string; nickname: string; handle: string }
export type AdminRow = Record<string, any> & { id: string; role_id: string; role_name?: string; role_level?: number; role_permissions_json?: string }

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const N = 16384, r = 8, p = 1
  const hash = scryptSync(String(password), salt, 64, { N, r, p }).toString('hex')
  return `scrypt$${N}$${r}$${p}$${salt}$${hash}`
}

export function verifyPassword(password: string, stored: any) {
  if (!stored || typeof stored !== 'string') return false
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3])
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return false
  try {
    const salt = parts[4]
    const expected = Buffer.from(parts[5], 'hex')
    const actual = scryptSync(String(password), salt, expected.length, { N, r, p })
    return expected.length === actual.length && timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

export function hashToken(token: string) {
  return createHash('sha256').update(String(token)).digest('hex')
}

function isSecureRequest(event: H3Event) {
  const flag = String(process.env.SN_COOKIE_SECURE || '').toLowerCase()
  if (flag === 'true') return true
  if (flag === 'false') return false
  return String(getHeader(event, 'x-forwarded-proto') || '').split(',')[0].trim() === 'https'
}

function setSessionCookie(event: H3Event, name: string, token: string, maxAge: number) {
  setCookie(event, name, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(event),
    path: '/',
    maxAge
  })
}

export async function startUserSession(event: H3Event, userId: string) {
  const token = randomBytes(32).toString('hex')
  const maxAge = 30 * 86400
  const expires = new Date(Date.now() + maxAge * 1000).toISOString()
  await dbRun('INSERT INTO user_sessions(token_hash, user_id, expires_at, ip, user_agent, created_at) VALUES(?,?,?,?,?,?)', [
    hashToken(token), userId, expires, clientIp(event), userAgent(event), nowIso()
  ])
  setSessionCookie(event, USER_COOKIE, token, maxAge)
  return { token, expires }
}

export async function startAdminSession(event: H3Event, adminId: string) {
  const token = randomBytes(32).toString('hex')
  const maxAge = 12 * 3600
  const expires = new Date(Date.now() + maxAge * 1000).toISOString()
  await dbRun('INSERT INTO admin_sessions(token_hash, admin_id, expires_at, ip, user_agent, created_at) VALUES(?,?,?,?,?,?)', [
    hashToken(token), adminId, expires, clientIp(event), userAgent(event), nowIso()
  ])
  setSessionCookie(event, ADMIN_COOKIE, token, maxAge)
  return { token, expires }
}

export async function clearUserSession(event: H3Event) {
  const token = getCookie(event, USER_COOKIE)
  if (token) await dbRun('DELETE FROM user_sessions WHERE token_hash=?', [hashToken(token)])
  deleteCookie(event, USER_COOKIE, { path: '/' })
}

export async function clearAdminSession(event: H3Event) {
  const token = getCookie(event, ADMIN_COOKIE)
  if (token) await dbRun('DELETE FROM admin_sessions WHERE token_hash=?', [hashToken(token)])
  deleteCookie(event, ADMIN_COOKIE, { path: '/' })
}

export async function currentUser(event: H3Event): Promise<UserRow | null> {
  const token = getCookie(event, USER_COOKIE)
  if (!token) return null
  const row = await dbOne<UserRow>(`SELECT u.*, s.expires_at AS session_expires_at FROM user_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? LIMIT 1`, [hashToken(token)])
  if (!row) return null
  if (new Date(row.session_expires_at).getTime() <= Date.now()) {
    await dbRun('DELETE FROM user_sessions WHERE token_hash=?', [hashToken(token)])
    return null
  }
  if (row.deleted_at || row.status === 'banned' || row.status === 'deleted') return null
  return row
}

export async function requireUser(event: H3Event): Promise<UserRow> {
  const user = await currentUser(event)
  if (!user) throw apiError(401, '请先登录', 'unauthorized')
  return user
}

export async function requireWriter(event: H3Event): Promise<UserRow> {
  const user = await requireUser(event)
  if (user.status === 'muted') throw apiError(403, '当前账号处于限流状态，暂时不能发布内容', 'account_muted')
  return user
}

export function adminPermissions(admin: AdminRow): string[] {
  const value = parseJson<any>(admin.role_permissions_json, [])
  return Array.isArray(value) ? value.map(String) : []
}

export function adminHas(admin: AdminRow | null, ...keys: string[]) {
  if (!admin) return false
  if (admin.role_id === 'role_super') return true
  const perms = adminPermissions(admin)
  return perms.includes('*') || keys.some((key) => perms.includes(key))
}

export async function currentAdmin(event: H3Event): Promise<AdminRow | null> {
  const token = getCookie(event, ADMIN_COOKIE)
  if (!token) return null
  const row = await dbOne<AdminRow>(`SELECT a.*, s.expires_at AS session_expires_at, r.name AS role_name, r.level AS role_level, r.permissions_json AS role_permissions_json
    FROM admin_sessions s JOIN admins a ON a.id=s.admin_id JOIN admin_roles r ON r.id=a.role_id WHERE s.token_hash=? LIMIT 1`, [hashToken(token)])
  if (!row) return null
  if (new Date(row.session_expires_at).getTime() <= Date.now()) {
    await dbRun('DELETE FROM admin_sessions WHERE token_hash=?', [hashToken(token)])
    return null
  }
  if (row.status !== 'active') return null
  return row
}

export async function requireAdmin(event: H3Event, ...permissions: string[]): Promise<AdminRow> {
  const admin = await currentAdmin(event)
  if (!admin) throw apiError(401, '请先登录管理员账号', 'admin_unauthorized')
  if (permissions.length && !adminHas(admin, ...permissions)) throw apiError(403, '当前管理员没有权限执行此操作', 'forbidden')
  return admin
}

export function userDto(row: any, self = false) {
  return {
    id: row.id,
    name: row.nickname,
    handle: row.handle,
    avatar: row.avatar || String(row.nickname || '').slice(0, 1),
    color: row.color || 'c1',
    role: row.role_label || '读者',
    bio: row.bio || '',
    joined: fmtDate(row.joined_at),
    joinedAt: row.joined_at,
    status: row.status || 'active',
    ...(self ? {
      email: row.email || '',
      phone: row.phone || '',
      emailVerifiedAt: row.email_verified_at || null,
      privacy: parseJson(row.privacy_json, {}),
      preferences: parseJson(row.settings_json, {}).preferences || {}
    } : {})
  }
}

export function adminDto(row: AdminRow) {
  return {
    id: row.id,
    userId: row.user_id || null,
    username: row.username,
    name: row.display_name,
    email: row.email || '',
    roleId: row.role_id,
    role: row.role_name || '',
    level: Number(row.role_level) || 99,
    permissions: adminPermissions(row),
    status: row.status,
    lastLoginAt: row.last_login_at || null
  }
}

export async function recordUserLogin(event: H3Event, opts: { userId?: string | null; account?: string; success: boolean; reason?: string }) {
  await dbRun('INSERT INTO login_records(user_id, account, success, reason, ip, user_agent, created_at) VALUES(?,?,?,?,?,?,?)', [
    opts.userId || null, opts.account || null, opts.success ? 1 : 0, opts.reason || null, clientIp(event), userAgent(event), nowIso()
  ]).catch(() => {})
}

export async function recordAdminLogin(event: H3Event, opts: { adminId?: string | null; username?: string; success: boolean; reason?: string }) {
  await dbRun('INSERT INTO admin_login_records(admin_id, username, success, reason, ip, user_agent, created_at) VALUES(?,?,?,?,?,?,?)', [
    opts.adminId || null, opts.username || null, opts.success ? 1 : 0, opts.reason || null, clientIp(event), userAgent(event), nowIso()
  ]).catch(() => {})
}

export function sessionId(prefix: string) {
  return randomId(prefix, 8)
}

export function formatUserTime(value: string | null | undefined) {
  return value ? fmtDateTime(value) : ''
}
