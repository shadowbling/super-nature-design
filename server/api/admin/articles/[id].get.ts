import { defineEventHandler, getRouterParam } from 'h3'
import { requireAdmin } from '../../../utils/auth'
import { apiError } from '../../../utils/http'
import { adminArticleDetail } from '../../../utils/admin'

export default defineEventHandler(async (event) => {
  await requireAdmin(event, 'content.read', 'content.write', 'review.read', 'review.write', 'community.read', 'community.write')
  const id = String(getRouterParam(event, 'id') || '')
  const article = await adminArticleDetail(id)
  if (!article) throw apiError(404, '文章不存在', 'article_not_found')
  return { article }
})
