import { defineEventHandler, getRouterParam } from 'h3'
import { dbOne, dbRun, nowIso } from '../../utils/db'
import { apiError } from '../../utils/http'
import { requireUser } from '../../utils/auth'
import { isArticleOwner } from '../../utils/articles'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = String(getRouterParam(event, 'id') || '')
  const row = await dbOne<any>('SELECT id, status FROM articles WHERE id=? AND deleted_at IS NULL', [id])
  if (!row) throw apiError(404, '文章不存在', 'article_not_found')
  if (!(await isArticleOwner(row.id, user.id))) throw apiError(403, '只有作者可以撤回本文', 'forbidden')
  await dbRun("UPDATE articles SET status='withdrawn', updated_at=? WHERE id=?", [nowIso(), row.id])
  return { ok: true }
})
