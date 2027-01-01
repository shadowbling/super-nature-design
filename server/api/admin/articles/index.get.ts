import { defineEventHandler, getQuery } from 'h3'
import { requireAdmin } from '../../../utils/auth'
import { adminArticles } from '../../../utils/admin'

export default defineEventHandler(async (event) => {
  await requireAdmin(event, 'content.read', 'content.write', 'review.read', 'review.write')
  const q = getQuery(event)
  return await adminArticles({ q: String(q.q || ''), status: String(q.status || 'all'), zone: String(q.zone || 'all'), page: Number(q.page) || 1, limit: Number(q.limit) || 20 })
})
