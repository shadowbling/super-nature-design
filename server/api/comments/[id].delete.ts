import { defineEventHandler, getRouterParam } from 'h3'
import { dbOne, dbQuery, nowIso, tx } from '../../utils/db'
import { adminHas, currentAdmin, currentUser } from '../../utils/auth'
import { apiError } from '../../utils/http'
import { recordAudit } from '../../utils/audit'

export default defineEventHandler(async (event) => {
  const id = String(getRouterParam(event, 'id') || '')
  const user = await currentUser(event)
  const admin = await currentAdmin(event)
  if (!user && !admin) throw apiError(401, '请先登录', 'unauthorized')
  const comment = await dbOne<any>("SELECT * FROM comments WHERE id=? AND deleted_at IS NULL AND status<>'deleted'", [id])
  if (!comment) throw apiError(404, '评论不存在或已删除', 'comment_not_found')

  let isOwner = !!user && String(comment.author_user_id || '') === user.id
  if (!isOwner && user && comment.author_identity_id) {
    const identity = await dbOne<any>('SELECT owner_id FROM identities WHERE id=?', [comment.author_identity_id])
    isOwner = identity?.owner_id === user.id
  }
  const canModerate = !!admin && adminHas(admin, 'content.write', 'community.write', 'review.write')
  if (!isOwner && !canModerate) throw apiError(403, '只能删除自己的评论', 'forbidden')

  // Deleting a comment also removes its replies so no orphaned threads remain.
  const ids = [comment.id]
  let frontier = [comment.id]
  for (let depth = 0; depth < 10 && frontier.length; depth++) {
    const placeholders = frontier.map(() => '?').join(',')
    const rows = await dbQuery<any>(`SELECT id FROM comments WHERE parent_id IN (${placeholders}) AND deleted_at IS NULL AND status<>'deleted'`, frontier)
    if (!rows.length) break
    frontier = rows.map((row) => row.id)
    ids.push(...frontier)
  }
  const now = nowIso()
  const deleted = await tx(async (conn) => {
    const placeholders = ids.map(() => '?').join(',')
    const [result]: any = await conn.execute(
      `UPDATE comments SET status='deleted', deleted_at=?, updated_at=? WHERE id IN (${placeholders}) AND deleted_at IS NULL AND status<>'deleted'`,
      [now, now, ...ids]
    )
    const affected = Number(result.affectedRows) || 0
    if (affected && comment.scope_type === 'article') {
      await conn.execute('UPDATE articles SET comment_count=GREATEST(comment_count-?,0), updated_at=? WHERE id=?', [affected, now, comment.scope_id])
    } else if (affected && comment.scope_type === 'post') {
      await conn.execute('UPDATE posts SET comment_count=GREATEST(comment_count-?,0), updated_at=? WHERE id=?', [affected, now, comment.scope_id])
    }
    return affected
  })
  if (admin) {
    await recordAudit(admin, event, {
      action: isOwner ? '作者删除评论' : '管理员删除评论',
      targetType: 'comment', targetId: comment.id,
      targetLabel: String(comment.content || '').slice(0, 120),
      before: { status: comment.status, scopeType: comment.scope_type, scopeId: comment.scope_id, deletedCount: ids.length },
      after: { status: 'deleted' },
      basis: isOwner ? '作者自行删除' : '管理员处理评论'
    })
  }
  return { ok: true, deleted, scopeType: comment.scope_type, scopeId: comment.scope_id }
})
