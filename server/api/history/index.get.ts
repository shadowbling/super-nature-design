import { defineEventHandler } from 'h3'
import { dbQuery } from '../../utils/db'
import { requireUser } from '../../utils/auth'
import { ARTICLE_SELECT, PUBLIC_ARTICLE_WHERE, decorateArticles } from '../../utils/articles'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const history = await dbQuery<any>(`SELECT h.article_id, h.last_viewed_at, h.view_count FROM read_history h
    JOIN articles a ON a.id=h.article_id WHERE h.user_id=? AND ${PUBLIC_ARTICLE_WHERE.replaceAll('a.', 'a.')} ORDER BY h.last_viewed_at DESC LIMIT 100`, [user.id])
  if (!history.length) return { items: [] }
  const rows = await dbQuery<any>(`${ARTICLE_SELECT} WHERE ${PUBLIC_ARTICLE_WHERE} AND a.id IN (?)`, [history.map((h) => h.article_id)])
  const items = await decorateArticles(rows, user, { includeBody: false })
  const byId = new Map(items.map((item) => [item.id, item]))
  return {
    items: history.map((h) => {
      const item = byId.get(h.article_id)
      return item ? { ...item, lastViewedAt: h.last_viewed_at, viewCount: Number(h.view_count) || 0 } : null
    }).filter(Boolean)
  }
})
