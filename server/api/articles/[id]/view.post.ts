import { defineEventHandler, getRouterParam } from 'h3'
import { dbOne, dbRun, nowIso } from '../../../utils/db'
import { currentUser } from '../../../utils/auth'
import { parseJson } from '../../../utils/http'

export default defineEventHandler(async (event) => {
  const id = String(getRouterParam(event, 'id') || '')
  const user = await currentUser(event)
  const row = await dbOne<any>('SELECT id, status, quality_state, deleted_at FROM articles WHERE id=?', [id])
  if (!row || row.deleted_at) return { ok: false }
  if (!(row.status === 'published' && row.quality_state !== 'locked')) return { ok: false }
  await dbRun('UPDATE articles SET views=views+1 WHERE id=?', [id])
  if (user) {
    const privacy = parseJson<any>(user.privacy_json, {})
    if (privacy.record_history !== false) {
      await dbRun(`INSERT INTO read_history(user_id, article_id, last_viewed_at, view_count) VALUES(?,?,?,1)
        ON DUPLICATE KEY UPDATE last_viewed_at=VALUES(last_viewed_at), view_count=view_count+1`, [user.id, id, nowIso()])
    }
  }
  return { ok: true }
})
