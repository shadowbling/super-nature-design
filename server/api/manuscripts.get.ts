import { defineEventHandler } from 'h3'
import { dbQuery } from '../utils/db'
import { requireUser } from '../utils/auth'
import { ARTICLE_SELECT, decorateArticles } from '../utils/articles'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const rows = await dbQuery<any>(`${ARTICLE_SELECT}
    WHERE a.deleted_at IS NULL AND (i.owner_id=? OR EXISTS(
      SELECT 1 FROM article_authors aa JOIN identities ai ON ai.id=aa.identity_id
      WHERE aa.article_id=a.id AND aa.status='accepted' AND ai.owner_id=?
    ))
    ORDER BY COALESCE(a.updated_at, a.created_at) DESC`, [user.id, user.id])
  const items = await decorateArticles(rows, user, { includeBody: false })
  return { items }
})
