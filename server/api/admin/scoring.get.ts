import { defineEventHandler } from 'h3'
import { dbQuery } from '../../utils/db'
import { requireAdmin } from '../../utils/auth'
import { currentRule, scoringDto } from '../../utils/domain'
import { fmtDateTime } from '../../utils/format'

export default defineEventHandler(async (event) => {
  await requireAdmin(event, 'scoring.read')
  const rows = await dbQuery<any>(`SELECT r.*, a.display_name AS admin_name FROM rule_versions r LEFT JOIN admins a ON a.id=r.created_by_admin_id ORDER BY r.id DESC LIMIT 50`)
  const rule = await currentRule()
  return {
    current: { ...rule, scoring: scoringDto(rule) },
    history: rows.map((r) => ({
      id: r.id, version: r.version, k: Number(r.k), c: Number(r.c), featuredThreshold: Number(r.featured_threshold),
      warningThreshold: Number(r.warning_threshold), lockThreshold: Number(r.lock_threshold), minVotes: Number(r.min_votes),
      editWindowHours: Number(r.edit_window_hours), changeNote: r.change_note || '', changeReason: r.change_reason || '',
      adminName: r.admin_name || '', effectiveAt: r.effective_at, createdAt: r.created_at, time: fmtDateTime(r.created_at)
    }))
  }
})
