import { defineEventHandler, getQuery } from 'h3'
import { dbOne, dbQuery } from '../../utils/db'
import { requireAdmin } from '../../utils/auth'
import { auditDto } from '../../utils/admin'

export default defineEventHandler(async (event) => {
  await requireAdmin(event, 'audit.read')
  const q = getQuery(event)
  const search = String(q.q || '').trim()
  const page = Math.max(1, Number(q.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(q.limit) || 30))
  const where = ['1=1']
  const params: any[] = []
  if (search) {
    where.push('(action LIKE ? OR target_label LIKE ? OR actor_name LIKE ?)')
    const like = `%${search}%`; params.push(like, like, like)
  }
  if (q.action) { where.push('action LIKE ?'); params.push(`%${String(q.action).trim()}%`) }
  const totalRow = await dbOne<any>(`SELECT COUNT(*) AS total FROM audit_logs WHERE ${where.join(' AND ')}`, params)
  const total = Number(totalRow?.total) || 0
  const rows = await dbQuery<any>(`SELECT * FROM audit_logs WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`, params)
  return { items: rows.map(auditDto), total, page, pages: Math.max(1, Math.ceil(total / limit)), limit }
})
