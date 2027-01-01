import { defineEventHandler } from 'h3'
import { dbQuery } from '../../utils/db'
import { requireUser } from '../../utils/auth'
import { unreadCount } from '../../utils/notifications'
import { fmtDateTime } from '../../utils/format'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const rows = await dbQuery<any>('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 200', [user.id])
  return {
    items: rows.map((n) => ({
      id: n.id, kind: n.kind, title: n.title, body: n.body || '', date: fmtDateTime(n.created_at), createdAt: n.created_at,
      unread: !n.read_at, link: n.link || null, from: n.from_label || '', severity: n.severity || 'info'
    })),
    unreadCount: await unreadCount(user.id)
  }
})
