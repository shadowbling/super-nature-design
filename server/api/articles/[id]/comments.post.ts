import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { dbOne, nowIso, randomId, tx } from '../../../utils/db'
import { apiError, requireString } from '../../../utils/http'
import { requireWriter } from '../../../utils/auth'
import { articleDetail } from '../../../utils/articles'
import { notifyUser } from '../../../utils/notifications'
import { assertCleanContent } from '../../../utils/moderation'

export default defineEventHandler(async (event) => {
  const user = await requireWriter(event)
  const id = String(getRouterParam(event, 'id') || '')
  const body = await readBody<any>(event)
  const content = requireString(body?.content ?? body?.text, '评论内容', 1, 2000)
  assertCleanContent(content, '评论内容')
  const article = await dbOne<any>('SELECT a.*, i.owner_id AS author_owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=? AND a.deleted_at IS NULL', [id])
  if (!article) throw apiError(404, '文章不存在', 'article_not_found')
  const isOwner = article.author_owner_id === user.id
  if (article.status !== 'published' && !isOwner) throw apiError(422, '文章尚未发布，暂不能评论', 'not_published')
  let identity: any
  if (body?.identityId) {
    identity = await dbOne<any>('SELECT * FROM identities WHERE id=? AND owner_id=? AND deleted_at IS NULL', [body.identityId, user.id])
    if (!identity) throw apiError(422, '评论身份不存在', 'invalid_identity')
  } else {
    identity = await dbOne<any>("SELECT * FROM identities WHERE owner_id=? AND kind='self' AND deleted_at IS NULL LIMIT 1", [user.id])
  }
  if (!identity) throw apiError(422, '当前账号缺少可用身份', 'identity_missing')
  if (identity.frozen_at) throw apiError(403, '该身份已被冻结，暂不能评论', 'identity_frozen')
  let parentId: string | null = body?.parentId || null
  if (parentId) {
    const parent = await dbOne<any>('SELECT id FROM comments WHERE id=? AND scope_type=\'article\' AND scope_id=?', [parentId, article.id])
    if (!parent) throw apiError(422, '回复的评论不存在', 'invalid_parent')
  } else parentId = null
  const now = nowIso()
  const commentId = randomId('c_', 8)
  await tx(async (conn) => {
    await conn.execute(`INSERT INTO comments(id, scope_type, scope_id, parent_id, author_user_id, author_identity_id, author_name_snapshot, content,
        like_count, dislike_count, status, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,0,0,'visible',?,?)`, [
      commentId, 'article', article.id, parentId, user.id, identity.id, identity.name, content, now, now
    ])
    await conn.execute('UPDATE articles SET comment_count=comment_count+1, updated_at=? WHERE id=?', [now, article.id])
  })
  if (article.author_owner_id && article.author_owner_id !== user.id) {
    await notifyUser(article.author_owner_id, {
      kind: '评论', title: `${identity.name} 评论了你的文章`, body: content.slice(0, 160),
      link: `/articles/${article.id}`, fromLabel: identity.name
    })
  }
  const { article: fresh } = await articleDetail(article.id, user)
  return { comments: fresh.commentThreads || [], article: fresh }
})
