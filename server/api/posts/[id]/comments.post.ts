import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { dbOne, nowIso, randomId, tx } from '../../../utils/db'
import { apiError, requireString } from '../../../utils/http'
import { requireWriter } from '../../../utils/auth'
import { notifyUser } from '../../../utils/notifications'
import { assertCleanContent } from '../../../utils/moderation'

export default defineEventHandler(async (event) => {
  const user = await requireWriter(event)
  const id = String(getRouterParam(event, 'id') || '')
  const body = await readBody<any>(event)
  const content = requireString(body?.content ?? body?.text, '回复内容', 1, 2000)
  assertCleanContent(content, '回复内容')
  const post = await dbOne<any>("SELECT * FROM posts WHERE id=? AND deleted_at IS NULL AND status IN ('published','locked')", [id])
  if (!post) throw apiError(404, '帖子不存在', 'post_not_found')
  if (post.locked) throw apiError(422, '该帖子已锁定，暂不能回复', 'post_locked')
  let identity: any = null
  if (body?.identityId) identity = await dbOne<any>('SELECT * FROM identities WHERE id=? AND owner_id=? AND deleted_at IS NULL', [body.identityId, user.id])
  else identity = await dbOne<any>("SELECT * FROM identities WHERE owner_id=? AND kind='self' AND deleted_at IS NULL LIMIT 1", [user.id])
  if (!identity) throw apiError(422, '当前账号缺少可用身份', 'identity_missing')
  if (identity.frozen_at) throw apiError(403, '该身份已被冻结，暂不能回复', 'identity_frozen')
  let parentId: string | null = body?.parentId || null
  if (parentId) {
    const parent = await dbOne<any>("SELECT id FROM comments WHERE id=? AND scope_type='post' AND scope_id=?", [parentId, post.id])
    if (!parent) throw apiError(422, '回复的评论不存在', 'invalid_parent')
  } else parentId = null
  const now = nowIso()
  await tx(async (conn) => {
    await conn.execute(`INSERT INTO comments(id, scope_type, scope_id, parent_id, author_user_id, author_identity_id, author_name_snapshot, content,
        like_count, dislike_count, status, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,0,0,'visible',?,?)`, [
      randomId('c_', 8), 'post', post.id, parentId, user.id, identity.id, identity.name, content, now, now
    ])
    await conn.execute('UPDATE posts SET comment_count=comment_count+1, updated_at=? WHERE id=?', [now, post.id])
  })
  if (post.author_user_id && post.author_user_id !== user.id) {
    await notifyUser(post.author_user_id, { kind: '评论', title: `${identity.name} 回复了你的频道帖子`, body: content.slice(0, 160), link: `/channels/${post.id}`, fromLabel: identity.name })
  }
  return { ok: true }
})
