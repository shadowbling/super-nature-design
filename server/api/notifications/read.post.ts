import { defineEventHandler, readBody } from 'h3'
import { dbRun, nowIso } from '../../utils/db'
import { requireUser } from '../../utils/auth'
import { unreadCount } from '../../utils/notifications'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<any>(event)
  if (body?.all === true || !body?.id) await dbRun('UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL', [nowIso(), user.id])
  else await dbRun('UPDATE notifications SET read_at=? WHERE id=? AND user_id=? AND read_at IS NULL', [nowIso(), String(body.id), user.id])
  return { ok: true, unreadCount: await unreadCount(user.id) }
})
