import { defineEventHandler, getRouterParam } from 'h3'
import { dbOne, dbRun, nowIso } from '../../../utils/db'
import { apiError } from '../../../utils/http'
import { requireUser } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = String(getRouterParam(event, 'id') || '')
  const article = await dbOne<any>('SELECT id FROM articles WHERE id=? AND deleted_at IS NULL', [id])
  if (!article) throw apiError(404, '文章不存在', 'article_not_found')
  const existing = await dbOne<any>('SELECT 1 AS ok FROM favorites WHERE user_id=? AND article_id=?', [user.id, article.id])
  if (existing) await dbRun('DELETE FROM favorites WHERE user_id=? AND article_id=?', [user.id, article.id])
  else await dbRun('INSERT INTO favorites(user_id, article_id, folder_id, created_at) VALUES(?,?,NULL,?)', [user.id, article.id, nowIso()])
  return { saved: !existing }
})
