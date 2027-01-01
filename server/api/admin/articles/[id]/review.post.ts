import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { dbOne, nowIso, tx } from '../../../../utils/db'
import { apiError, oneOf, optionalString } from '../../../../utils/http'
import { requireAdmin } from '../../../../utils/auth'
import { ZONE_KEYS } from '../../../../utils/config'
import { currentRule, qualityFor } from '../../../../utils/domain'
import { getArticleRow } from '../../../../utils/articles'
import { recordAudit } from '../../../../utils/audit'
import { notifyUser } from '../../../../utils/notifications'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event, 'review.write')
  const id = String(getRouterParam(event, 'id') || '')
  const body = await readBody<any>(event)
  const action = oneOf(body?.action, ['approve', 'reject'] as const, '审核动作')
  const article = await getArticleRow(id)
  if (!article) throw apiError(404, '文章不存在', 'article_not_found')
  if (article.status !== 'pending') throw apiError(422, '只有待审核稿件可以执行审核操作', 'not_pending')
  const note = optionalString(body?.note, '审核意见', 1000)
  const newZone = body?.zone ? oneOf(body.zone, ZONE_KEYS, '分区') : article.zone
  const zoneChanged = newZone !== article.zone
  const zoneReason = optionalString(body?.reason || body?.zoneReason, '分区调整说明', 500)
  if (zoneChanged && !zoneReason) throw apiError(422, '调整分区必须填写说明', 'reason_required')
  if (newZone === 'A' && article.identity_kind !== 'self') throw apiError(422, 'A 区只能由本尊身份的文章进入', 'identity_zone_mismatch')
  if (action === 'reject' && !note) throw apiError(422, '退回稿件必须填写审核意见', 'note_required')
  let fileOk: any = null
  if (action === 'approve') {
    const hasBody = article.body_json != null && article.body_json !== '' && article.body_json !== '[]'
    fileOk = article.source_file_id ? await dbOne<any>('SELECT id FROM files WHERE id=? AND deleted_at IS NULL', [article.source_file_id]) : null
    if (!hasBody && !fileOk) throw apiError(422, '稿件缺少正文文件与正文内容，不能通过发布', 'content_required')
  }
  const rule = await currentRule()
  const q = qualityFor(article.up_count, article.down_count, rule, article.featured_override, article.manual_quality_state)
  const now = nowIso()
  const nextStatus = action === 'approve' ? 'published' : 'rejected'
  const nextQuality = action === 'approve' ? q.state : article.quality_state
  await tx(async (conn) => {
    await conn.execute(`UPDATE articles SET status=?, zone=?, quality_state=?, score=?, review_note=?, last_reviewed_at=?, last_reviewed_by=?,
        updated_at=?, published_at=? WHERE id=?`, [
      nextStatus, newZone, nextQuality, q.score, note, now, admin.id, now, action === 'approve' ? now : article.published_at, article.id
    ])
    if (action === 'approve' && q.state !== article.quality_state) {
      await conn.execute(`INSERT INTO quality_events(article_id, event_type, previous_state, new_state, score, votes, rule_version_id, created_at, meta_json)
        VALUES(?,?,?,?,?,?,?,?,?)`, [article.id, q.state, article.quality_state, q.state, q.score, q.votes, rule.id || null, now, JSON.stringify({ trigger: 'review_approve', adminId: admin.id })])
    }
  })
  await recordAudit(admin, event, {
    action: action === 'approve' ? (zoneChanged ? '审核通过并调整分区' : '审核通过并发表') : '审核退回',
    targetType: 'article', targetId: article.id, targetLabel: article.title,
    before: { status: article.status, zone: article.zone, quality: article.quality_state },
    after: { status: nextStatus, zone: newZone, quality: nextQuality, note }, basis: zoneChanged ? zoneReason : note
  })
  await notifyUser(article.author_owner_id, {
    kind: '审核',
    title: action === 'approve' ? `《${article.title}》通过审核并发表` : `《${article.title}》被退回`,
    body: action === 'approve' ? '稿件已通过审核并公开展示。' : (note || '请根据审核意见修改后重新提交。'),
    link: `/manuscripts?id=${article.id}`, fromLabel: '编辑部', severity: action === 'approve' ? 'info' : 'warn'
  })
  const fresh = await getArticleRow(article.id)
  return { ok: true, article: { id: fresh.id, status: fresh.status, zone: fresh.zone, qualityState: fresh.quality_state, reviewNote: fresh.review_note } }
})
