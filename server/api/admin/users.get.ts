import { defineEventHandler, getQuery } from 'h3'
import { dbOne, dbQuery } from '../../utils/db'
import { requireAdmin } from '../../utils/auth'
import { fmtDate } from '../../utils/format'

export default defineEventHandler(async (event) => {
  await requireAdmin(event, 'users.read')
  const q = getQuery(event)
  const search = String(q.q || '').trim()
  const page = Math.max(1, Number(q.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(q.limit) || 25))
  const where = ['u.deleted_at IS NULL']
  const params: any[] = []
  if (search) {
    where.push('(u.nickname LIKE ? OR u.handle LIKE ? OR u.email LIKE ?)')
    const like = `%${search}%`; params.push(like, like, like)
  }
  const totalRow = await dbOne<any>(`SELECT COUNT(*) AS total FROM users u WHERE ${where.join(' AND ')}`, params)
  const rows = await dbQuery<any>(`SELECT u.id, u.handle, u.nickname, u.email, u.status, u.role_label, u.joined_at, u.last_login_at,
      (SELECT COUNT(*) FROM admins a WHERE a.user_id=u.id) AS admin_count,
      (SELECT COUNT(*) FROM identities i WHERE i.owner_id=u.id AND i.deleted_at IS NULL) AS identity_count
    FROM users u WHERE ${where.join(' AND ')} ORDER BY u.joined_at DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`, params)
  return {
    items: rows.map((row) => ({
      id: row.id, handle: row.handle, name: row.nickname, email: row.email || '', status: row.status, role: row.role_label || '读者',
      joined: fmtDate(row.joined_at), joinedAt: row.joined_at, lastLoginAt: row.last_login_at || null,
      admin: Number(row.admin_count) > 0, identities: Number(row.identity_count) || 0
    })),
    total: Number(totalRow?.total) || 0, page, pages: Math.max(1, Math.ceil((Number(totalRow?.total) || 0) / limit)), limit
  }
})
