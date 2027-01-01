import { defineEventHandler } from 'h3'
import { dbQuery } from '../../utils/db'
import { requireUser } from '../../utils/auth'
import { ARTICLE_SELECT, PUBLIC_ARTICLE_WHERE, decorateArticles } from '../../utils/articles'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const favs = await dbQuery<any>('SELECT article_id, created_at FROM favorites WHERE user_id=? ORDER BY created_at DESC', [user.id])
  if (!favs.length) return { items: [] }
  const rows = await dbQuery<any>(`${ARTICLE_SELECT} WHERE ${PUBLIC_ARTICLE_WHERE} AND a.id IN (?)`, [favs.map((f) => f.article_id)])
  const items = await decorateArticles(rows, user, { includeBody: false })
  const byId = new Map(items.map((item) => [item.id, item]))
  const result = favs.map((f) => { const item = byId.get(f.article_id); return item ? { ...item, favoritedAt: f.created_at } : null }).filter(Boolean)
  return { items: result }
})
