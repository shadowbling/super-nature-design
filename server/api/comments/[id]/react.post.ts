import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { dbOne, nowIso, tx } from '../../../utils/db'
import { apiError, oneOf } from '../../../utils/http'
import { requireUser } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = String(getRouterParam(event, 'id') || '')
  const body = await readBody<any>(event)
  const type = oneOf(body?.type, ['like', 'dislike'] as const, '反应类型')
  const comment = await dbOne<any>("SELECT * FROM comments WHERE id=? AND status<>'deleted'", [id])
  if (!comment) throw apiError(404, '评论不存在', 'comment_not_found')
  const result = await tx(async (conn) => {
    const [existingRows]: any = await conn.query('SELECT * FROM comment_reactions WHERE comment_id=? AND user_id=? FOR UPDATE', [comment.id, user.id])
    const existing = existingRows?.[0] || null
    const now = nowIso()
    let likeDelta = 0, dislikeDelta = 0, me: string | null = null
    if (!existing) {
      await conn.execute('INSERT INTO comment_reactions(comment_id,user_id,type,created_at,updated_at) VALUES(?,?,?,?,?)', [comment.id, user.id, type, now, now])
      me = type
    } else if (existing.type === type) {
      await conn.execute('DELETE FROM comment_reactions WHERE comment_id=? AND user_id=?', [comment.id, user.id])
    } else {
      await conn.execute('UPDATE comment_reactions SET type=?, updated_at=? WHERE comment_id=? AND user_id=?', [type, now, comment.id, user.id])
      me = type
    }
    if (existing?.type === 'like') likeDelta--
    if (existing?.type === 'dislike') dislikeDelta--
    if (me === 'like') likeDelta++
    if (me === 'dislike') dislikeDelta++
    const likes = Math.max(0, Number(comment.like_count) + likeDelta)
    const dislikes = Math.max(0, Number(comment.dislike_count) + dislikeDelta)
    await conn.execute('UPDATE comments SET like_count=?, dislike_count=?, updated_at=? WHERE id=?', [likes, dislikes, now, comment.id])
    return { liked: me === 'like', disliked: me === 'dislike', likes, dislikes }
  })
  return result
})
