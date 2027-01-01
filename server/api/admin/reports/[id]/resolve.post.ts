import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { dbOne, nowIso, tx } from '../../../../utils/db'
import { apiError, bool, oneOf, optionalString } from '../../../../utils/http'
import { requireAdmin } from '../../../../utils/auth'
import { recordAudit } from '../../../../utils/audit'
import { notifyUser } from '../../../../utils/notifications'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event, 'community.write')
  const id = String(getRouterParam(event, 'id') || '')
  const body = await readBody<any>(event)
  const action = oneOf(body?.action, ['resolve', 'dismiss'] as const, '处置动作')
  const note = optionalString(body?.note, '处理说明', 1000)
  const hideTarget = bool(body?.hideTarget, false)
  const report = await dbOne<any>('SELECT * FROM reports WHERE id=?', [id])
  if (!report) throw apiError(404, '举报不存在', 'not_found')
  const now = nowIso()
  await tx(async (conn) => {
    if (hideTarget) {
      if (report.target_type === 'article') await conn.execute("UPDATE articles SET status='hidden', updated_at=? WHERE id=?", [now, report.target_id])
      else if (report.target_type === 'comment') await conn.execute("UPDATE comments SET status='deleted', updated_at=? WHERE id=?", [now, report.target_id])
      else if (report.target_type === 'post') await conn.execute("UPDATE posts SET status='hidden', updated_at=? WHERE id=?", [now, report.target_id])
      else if (report.target_type === 'message') await conn.execute("UPDATE messages SET status='deleted', deleted_at=? WHERE id=?", [now, report.target_id])
    }
    await conn.execute('UPDATE reports SET status=?, resolution=?, handled_by_admin_id=?, updated_at=?, resolved_at=? WHERE id=?', [
      action === 'dismiss' ? 'dismissed' : 'resolved', note, admin.id, now, now, id
    ])
  })
  await recordAudit(admin, event, {
    action: action === 'dismiss' ? '忽略并关闭举报' : (hideTarget ? '处理举报并隐藏内容' : '处理举报并关闭工单'),
    targetType: report.target_type, targetId: report.target_id, targetLabel: report.target_label_snapshot || report.reason_code,
    before: { status: report.status, resolution: report.resolution || '' }, after: { status: action === 'dismiss' ? 'dismissed' : 'resolved', note, hideTarget },
    basis: note
  })
  if (report.reporter_user_id) {
    await notifyUser(report.reporter_user_id, {
      kind: '社区', title: `举报 ${report.id} 已处理`, body: action === 'dismiss' ? '经核查，该举报被忽略并关闭。' : '经核查，该举报已处理。',
      link: null, fromLabel: '社区管理'
    })
  }
  return { ok: true }
})
