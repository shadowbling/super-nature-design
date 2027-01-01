import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { dbOne, nowIso, tx } from '../../../../utils/db'
import { apiError, oneOf, optionalString } from '../../../../utils/http'
import { requireAdmin } from '../../../../utils/auth'
import { recordAudit } from '../../../../utils/audit'
import { notifyUser } from '../../../../utils/notifications'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event, 'community.write')
  const id = String(getRouterParam(event, 'id') || '')
  const body = await readBody<any>(event)
  const action = oneOf(body?.action, ['accept', 'dismiss'] as const, '申诉处置动作')
  const note = optionalString(body?.note, '处理说明', 1000)
  const appeal = await dbOne<any>('SELECT * FROM appeals WHERE id=?', [id])
  if (!appeal) throw apiError(404, '申诉不存在', 'not_found')
  const now = nowIso()
  await tx(async (conn) => {
    await conn.execute('UPDATE appeals SET status=?, resolution=?, handled_by_admin_id=?, updated_at=?, resolved_at=? WHERE id=?', [
      action === 'accept' ? 'accepted' : 'dismissed', note, admin.id, now, now, id
    ])
    if (action === 'accept' && appeal.sanction_id) {
      await conn.execute("UPDATE sanctions SET status='revoked', revoked_at=?, revoked_by_admin_id=?, updated_at=? WHERE id=? AND status='active'", [now, admin.id, now, appeal.sanction_id])
    }
  })
  await recordAudit(admin, event, {
    action: action === 'accept' ? '受理申诉并撤销原处罚' : '驳回申诉', targetType: appeal.target_type || 'appeal', targetId: appeal.target_id || id, targetLabel: appeal.target_label_snapshot || appeal.id,
    before: { status: appeal.status }, after: { status: action === 'accept' ? 'accepted' : 'dismissed', note }, basis: note
  })
  if (appeal.user_id) {
    await notifyUser(appeal.user_id, {
      kind: '社区', title: action === 'accept' ? '你的申诉已受理' : '你的申诉已被驳回',
      body: note || (action === 'accept' ? '经复核，原处罚已撤销。' : '经复核，原处理决定维持。'), link: null, fromLabel: '社区管理'
    })
  }
  return { ok: true }
})
