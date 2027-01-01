import { dbQuery, dbRun, nowIso, randomId } from './db'

export type NotifyInput = {
  kind?: string
  title: string
  body?: string
  link?: string | null
  fromLabel?: string
  severity?: string
}

export async function notifyUser(userId: string, input: NotifyInput) {
  if (!userId) return
  await dbRun(`INSERT INTO notifications(id, user_id, kind, title, body, link, from_label, severity, read_at, created_at, meta_json)
    VALUES(?,?,?,?,?,?,?,?,NULL,?,?)`, [
    randomId('n_', 8), userId, input.kind || '系统', input.title, input.body || '', input.link || null,
    input.fromLabel || '系统', input.severity || 'info', nowIso(), '{}'
  ])
}

export async function notifyUsers(userIds: string[], input: NotifyInput) {
  for (const id of [...new Set(userIds.filter(Boolean))]) {
    await notifyUser(id, input)
  }
}

export async function unreadCount(userId: string) {
  const rows = await dbQuery<{ n: number }>('SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL', [userId])
  return Number(rows[0]?.n) || 0
}
