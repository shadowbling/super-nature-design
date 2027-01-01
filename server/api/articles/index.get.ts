import { defineEventHandler, getQuery } from 'h3'
import { currentUser } from '../../utils/auth'
import { listPublicArticles, parseArticleFilters } from '../../utils/articles'
import { dbRun, nowIso } from '../../utils/db'

export default defineEventHandler(async (event) => {
  const viewer = await currentUser(event)
  const query = getQuery(event)
  const filters = parseArticleFilters(query)
  const result = await listPublicArticles(filters, viewer)
  if (filters.q) {
    await dbRun('INSERT INTO search_logs(user_id, keyword, filters_json, created_at) VALUES(?,?,?,?)', [
      viewer?.id || null, filters.q.slice(0, 100), JSON.stringify(query), nowIso()
    ]).catch(() => {})
  }
  return result
})
