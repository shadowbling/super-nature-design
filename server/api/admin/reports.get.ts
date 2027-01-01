import { defineEventHandler, getQuery } from 'h3'
import { dbQuery } from '../../utils/db'
import { requireAdmin } from '../../utils/auth'
import { fmtDateTime } from '../../utils/format'
import { parseJson } from '../../utils/http'

export default defineEventHandler(async (event) => {
  await requireAdmin(event, 'community.read', 'community.write')
  const q = getQuery(event)
  const status = String(q.status || 'all')
  const where = status === 'all' ? '1=1' : 'r.status IN (\'open\',\'assigned\')'
  const reports = await dbQuery<any>(`SELECT r.*, u.nickname AS reporter_name, u.handle AS reporter_handle FROM reports r LEFT JOIN users u ON u.id=r.reporter_user_id
    WHERE ${where} ORDER BY FIELD(r.status,'open','assigned','resolved','dismissed','closed'), r.created_at DESC`)
  const appeals = await dbQuery<any>(`SELECT ap.*, u.nickname AS user_name, u.handle AS user_handle, s.type AS sanction_type, s.reason AS sanction_reason, s.status AS sanction_status
    FROM appeals ap LEFT JOIN users u ON u.id=ap.user_id LEFT JOIN sanctions s ON s.id=ap.sanction_id
    WHERE ${where.replaceAll('r.status', 'ap.status')} ORDER BY FIELD(ap.status,'open','reviewing','accepted','dismissed'), ap.created_at DESC`)
  return {
    reports: reports.map((r) => ({
      id: r.id, targetType: r.target_type, targetId: r.target_id, targetLabel: r.target_label_snapshot || '',
      reporterId: r.reporter_user_id, reporter: r.reporter_name || r.reporter_label_snapshot || '读者', reporterHandle: r.reporter_handle || '',
      reasonCode: r.reason_code, reasonText: r.reason_text || '', evidenceUrl: r.evidence_url || '',
      status: r.status, priority: r.priority || '中', createdAt: r.created_at, time: fmtDateTime(r.created_at),
      resolution: r.resolution || '', snapshot: parseJson(r.snapshot_json, {})
    })),
    appeals: appeals.map((a) => ({
      id: a.id, userId: a.user_id, user: a.user_name || '用户', handle: a.user_handle || '', targetType: a.target_type, targetId: a.target_id,
      targetLabel: a.target_label_snapshot || '', reason: a.reason || '', evidenceUrl: a.evidence_url || '', status: a.status,
      sanctionId: a.sanction_id || null, sanctionType: a.sanction_type || '', sanctionReason: a.sanction_reason || '', sanctionStatus: a.sanction_status || '',
      createdAt: a.created_at, time: fmtDateTime(a.created_at), resolution: a.resolution || ''
    }))
  }
})
