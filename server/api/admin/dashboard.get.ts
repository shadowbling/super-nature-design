import { defineEventHandler } from 'h3'
import { dbOne, dbQuery } from '../../utils/db'
import { requireAdmin } from '../../utils/auth'
import { auditDto, pendingReviewItems } from '../../utils/admin'
import { currentRule } from '../../utils/domain'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const queue = await pendingReviewItems()
  const [published, users, reports, appeals, journals] = await Promise.all([
    dbOne<any>("SELECT COUNT(*) AS n FROM articles WHERE deleted_at IS NULL AND status='published'"),
    dbOne<any>('SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL'),
    dbOne<any>("SELECT COUNT(*) AS n FROM reports WHERE status IN ('open','assigned')"),
    dbOne<any>("SELECT COUNT(*) AS n FROM appeals WHERE status IN ('open','reviewing')"),
    dbOne<any>('SELECT COUNT(*) AS n FROM journals WHERE deleted_at IS NULL')
  ])
  const recent = await dbQuery<any>('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 10')
  return {
    kpis: {
      queue: queue.length,
      overdue: queue.filter((x) => x.overdue).length,
      published: Number(published?.n) || 0,
      users: Number(users?.n) || 0,
      reports: Number(reports?.n) || 0,
      appeals: Number(appeals?.n) || 0,
      journals: Number(journals?.n) || 0
    },
    queue: queue.slice(0, 8),
    recentAudit: recent.map(auditDto),
    rule: await currentRule()
  }
})
