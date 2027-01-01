import { defineEventHandler, readBody } from 'h3'
import { dbOne, dbQuery, nowIso, tx } from '../../utils/db'
import { apiError, optionalString } from '../../utils/http'
import { requireAdmin } from '../../utils/auth'
import { qualityFor } from '../../utils/domain'
import { recordAudit } from '../../utils/audit'

function validNumber(value: any, label: string, min: number, max: number, integer = false) {
  const n = Number(value)
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) throw apiError(422, `${label}格式不正确`, 'validation_error')
  return n
}

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event, 'scoring.write')
  const body = await readBody<any>(event)
  const k = validNumber(body?.k, '刻度系数 K', 0.1, 1000)
  const c = validNumber(body?.c, '平滑常数 C', 0.1, 1000)
  const featured = validNumber(body?.featuredThreshold, '精品阈值', -1000, 1000)
  const warning = validNumber(body?.warningThreshold, '预警阈值', -1000, 1000)
  const lock = validNumber(body?.lockThreshold, '锁定阈值', -1000, 1000)
  const minVotes = validNumber(body?.minVotes, '最低有效票数', 0, 10000, true)
  const editWindow = validNumber(body?.editWindowHours ?? body?.editWindow, '修改窗口（小时）', 0, 100000, true)
  if (!(featured > warning && warning > lock)) throw apiError(422, '阈值必须满足：精品阈值 > 预警阈值 > 锁定阈值', 'validation_error')
  const changeNote = optionalString(body?.changeNote, '修订说明', 500)
  const changeReason = optionalString(body?.changeReason || body?.reason, '修改理由', 2000)
  const existing = await dbQuery<any>('SELECT version FROM rule_versions ORDER BY id DESC LIMIT 100')
  let version = String(body?.version || '').trim()
  if (!version) {
    const nums = existing.map((r) => Number(String(r.version).replace(/[^0-9]/g, ''))).filter(Number.isFinite)
    version = 'v' + ((nums.length ? Math.max(...nums) : 0) + 1)
  }
  if (await dbOne<any>('SELECT id FROM rule_versions WHERE version=? LIMIT 1', [version])) throw apiError(409, '规则版本号已存在', 'version_exists')
  const now = nowIso()
  const rule = {
    version, k, c, featured_threshold: featured, warning_threshold: warning, lock_threshold: lock,
    min_votes: minVotes, edit_window_hours: editWindow
  }
  const result = await tx(async (conn) => {
    const [res]: any = await conn.execute(`INSERT INTO rule_versions(version, k, c, featured_threshold, warning_threshold, lock_threshold, min_votes,
        edit_window_hours, author_votes_count, change_note, change_reason, created_by_admin_id, effective_at, created_at)
      VALUES(?,?,?,?,?,?,?,?,0,?,?,?,?,?)`, [version, k, c, featured, warning, lock, minVotes, editWindow, changeNote, changeReason, admin.id, now, now])
    const [rows]: any = await conn.query('SELECT * FROM articles WHERE deleted_at IS NULL')
    for (const row of rows) {
      const q = qualityFor(row.up_count, row.down_count, rule as any, row.featured_override, row.manual_quality_state)
      await conn.execute('UPDATE articles SET score=?, quality_state=? WHERE id=?', [q.score, row.status === 'published' ? q.state : q.state, row.id])
      if (q.state !== row.quality_state) {
        await conn.execute(`INSERT INTO quality_events(article_id, event_type, previous_state, new_state, score, votes, rule_version_id, created_at, meta_json)
          VALUES(?,?,?,?,?,?,?,?,?)`, [row.id, q.state, row.quality_state, q.state, q.score, q.votes, res.insertId, now, JSON.stringify({ trigger: 'rule_update' })])
      }
    }
    return { id: res.insertId }
  })
  await recordAudit(admin, event, {
    action: '更新评分规则', targetType: 'rule', targetId: String(result.id), targetLabel: version,
    before: null, after: rule, basis: changeReason || changeNote
  })
  return { ok: true, rule: { ...rule, id: result.id, effective_at: now, created_at: now } }
})
