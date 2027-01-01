import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { dbOne, nowIso, tx } from '../../../../utils/db'
import { apiError, bool, oneOf, optionalString } from '../../../../utils/http'
import { requireAdmin } from '../../../../utils/auth'
import { recordAudit } from '../../../../utils/audit'
import { notifyUserTx } from '../../../../utils/notifications'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event, 'community.write')
  const id = String(getRouterParam(event, 'id') || '')
  const body = await readBody<any>(event)
  const action = oneOf(body?.action, ['resolve', 'dismiss'] as const, '处置动作')
  const note = optionalString(body?.note, '处理说明', 1000)
  const hideTarget = action === 'resolve' && bool(body?.hideTarget, false)
  const report = await dbOne<any>('SELECT * FROM reports WHERE id=?', [id])
  if (!report) throw apiError(404, '举报不存在', 'not_found')
  const now = nowIso()
  const status = action === 'dismiss' ? 'dismissed' : 'resolved'
  const resolution = note || (action === 'dismiss' ? '暂不处罚，持续监控中' : '举报已处理')
  const outcome = action === 'dismiss'
    ? '经核查，暂不对该举报涉及的内容作出处罚，编辑部将持续关注。'
    : (hideTarget ? '经核查，举报成立，相关内容已隐藏。' : '经核查，举报已处理。')
  const resultTitle = action === 'dismiss' ? '举报处理结果：暂不处罚，持续监控中' : '举报处理结果：已处理'
  const resultBody = note ? `${outcome}\n处理说明：${note}` : outcome
  await tx(async (conn) => {
    if (hideTarget) {
      if (report.target_type === 'article') await conn.execute("UPDATE articles SET status='hidden', updated_at=? WHERE id=?", [now, report.target_id])
      else if (report.target_type === 'comment') await conn.execute("UPDATE comments SET status='deleted', updated_at=? WHERE id=?", [now, report.target_id])
      else if (report.target_type === 'post') await conn.execute("UPDATE posts SET status='hidden', updated_at=? WHERE id=?", [now, report.target_id])
      else if (report.target_type === 'message') await conn.execute("UPDATE messages SET status='deleted', deleted_at=? WHERE id=?", [now, report.target_id])
    }
    await conn.execute('UPDATE reports SET status=?, resolution=?, handled_by_admin_id=?, updated_at=?, resolved_at=? WHERE id=?', [
      status, resolution, admin.id, now, now, id
    ])
    if (report.reporter_user_id) {
      await notifyUserTx(conn, report.reporter_user_id, {
        kind: '举报', title: resultTitle, body: resultBody, fromLabel: '社区管理'
      })
    }
  })
  await recordAudit(admin, event, {
    action: action === 'dismiss' ? '举报暂不处罚，持续监控中' : (hideTarget ? '处理举报并隐藏内容' : '处理举报并关闭工单'),
    targetType: report.target_type, targetId: report.target_id, targetLabel: report.target_label_snapshot || report.reason_code,
    before: { status: report.status, resolution: report.resolution || '' }, after: { status, resolution, hideTarget },
    basis: resolution
  })
  return { ok: true, status, message: action === 'dismiss' ? '已标记为暂不处罚，持续监控中，并已通知举报人' : '举报已处理，并已通知举报人' }
})
