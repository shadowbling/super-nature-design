import { defineEventHandler, getRouterParam } from 'h3'
import { currentUser } from '../../../utils/auth'
import { articleDetail } from '../../../utils/articles'

export default defineEventHandler(async (event) => {
  const id = String(getRouterParam(event, 'id') || '')
  const viewer = await currentUser(event)
  const { article } = await articleDetail(id, viewer)
  return { comments: article.commentThreads || [] }
})
