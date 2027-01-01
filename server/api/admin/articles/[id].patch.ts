import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { dbOne, dbQuery, nowIso, tx } from '../../../utils/db'
import { apiError, bool, normalizeBody, normalizeTags, oneOf, optionalString, optionalUrl, parseJson, requireString } from '../../../utils/http'
import { requireAdmin } from '../../../utils/auth'
import { ZONE_KEYS } from '../../../utils/config'
import { currentRule, qualityFor } from '../../../utils/domain'
import { attachTags, getArticleRow, getTagsForArticle, insertRevision } from '../../../utils/articles'
import { recordAudit } from '../../../utils/audit'
import { notifyUser } from '../../../utils/notifications'
import { adminArticleDetail } from '../../../utils/admin'

const STATUSES = ['draft', 'pending', 'published', 'hidden', 'rejected', 'withdrawn'] as const

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event, 'content.write')
  const id = String(getRouterParam(event, 'id') || '')
  const row = await getArticleRow(id)
  if (!row) throw apiError(404, '文章不存在', 'article_not_found')
  const body = await readBody<any>(event)
  const title = body?.title != null ? requireString(body.title, '标题', 4, 120) : row.title
  const subtitle = body?.subtitle != null ? optionalString(body.subtitle, '副标题', 200) : row.subtitle
  const abstract = body?.abstract != null ? requireString(body.abstract, '摘要', 8, 600) : row.abstract
  const tags = body?.tags != null ? normalizeTags(body.tags) : await getTagsForArticle(row.id)
  const nextZone = body?.zone != null ? oneOf(body.zone, ZONE_KEYS, '分区') : row.zone
  if (nextZone === 'A' && row.identity_kind !== 'self') throw apiError(422, 'A 区只能由本尊身份的文章进入', 'identity_zone_mismatch')
  const zoneChanged = nextZone !== row.zone
  const nextStatus = body?.status != null ? oneOf(body.status, STATUSES, '文章状态') : row.status
  const statusChanged = nextStatus !== row.status
  const nextManual = body?.manualQualityState !== undefined ? (body.manualQualityState == null || body.manualQualityState === '' || body.manualQualityState === 'auto' ? null : oneOf(body.manualQualityState, ['featured', 'normal', 'warning', 'locked'] as const, '质量状态')) : (row.manual_quality_state || null)
  const manualChanged = (nextManual || null) !== (row.manual_quality_state || null)
  const reason = optionalString(body?.reason || body?.note, '操作说明', 1000)
  if ((zoneChanged || statusChanged || manualChanged) && !reason) throw apiError(422, '调整分区、状态或人工质量状态必须填写操作说明', 'reason_required')
  const bodyInput = body?.body ?? body?.bodyText
  const parsed = bodyInput != null ? normalizeBody(bodyInput) : { body: parseJson<any>(row.body_json, []) || [], text: row.body_text || '' }
  const sourceUrl = body?.sourceUrl !== undefined ? optionalUrl(body.sourceUrl, '原文链接') : row.source_url
  const nextPinned = body?.pinned !== undefined ? bool(body.pinned, false) : !!row.pinned
  const nextDownload = body?.downloadAllowed !== undefined ? bool(body.downloadAllowed, false) : !!row.download_allowed
  const nextAllowDebate = body?.allowDebate !== undefined ? bool(body.allowDebate, false) : !!row.allow_debate
  const hasFile = !!row.source_file_id && Number(row.source_file_ok) > 0
  if (['published', 'pending'].includes(nextStatus) && !(Array.isArray(parsed.body) && parsed.body.length) && !hasFile) {
    throw apiError(422, '文章必须保留正文文件或正文内容，不能发布或进入审核队列', 'content_required')
  }
  const contentTouched = ['title', 'subtitle', 'abstract', 'body', 'bodyText', 'tags', 'sourceUrl'].some((key) => body?.[key] !== undefined)
  const rule = await currentRule()
  let nextQuality = row.quality_state
  if (nextManual) nextQuality = nextManual
  else if (manualChanged) nextQuality = qualityFor(row.up_count, row.down_count, rule, row.featured_override, null).state
  const now = nowIso()
  const bodyJson = Array.isArray(parsed.body) && parsed.body.length ? JSON.stringify(parsed.body) : null
  const text = parsed.text || ''
  const changeNote = optionalString(body?.changeNote, '修订说明', 500) || '管理员编辑'
  let version = 0
  await tx(async (conn) => {
    if (contentTouched) {
      const [vRows]: any = await conn.query('SELECT COALESCE(MAX(version_no),0) AS v FROM article_revisions WHERE article_id=?', [row.id])
      version = (Number(vRows?.[0]?.v) || 0) + 1
      await insertRevision(conn, {
        articleId: row.id, version, title, subtitle, abstract, body: parsed.body, referencesText: parseJson(row.references_text_json, []),
        sourceUrl, tags, changeNote, createdByUserId: admin.user_id || null, statusAtCreation: nextStatus, createdAt: now
      })
    }
    await conn.execute(`UPDATE articles SET title=?, subtitle=?, abstract=?, zone=?, body_json=?, body_text=?, word_count=?, status=?,
        quality_state=?, manual_quality_state=?, pinned=?, download_allowed=?, allow_debate=?, source_url=?, updated_at=?, published_at=? WHERE id=?`, [
      title, subtitle, abstract, nextZone, bodyJson, text, text.replace(/\s/g, '').length, nextStatus, nextQuality,
      nextManual, nextPinned ? 1 : 0, nextDownload ? 1 : 0, nextAllowDebate ? 1 : 0, sourceUrl || null, now,
      nextStatus === 'published' ? (row.published_at || now) : row.published_at, row.id
    ])
    if (body?.tags != null) await attachTags(conn, row.id, tags)
    if (nextQuality !== row.quality_state) {
      await conn.execute(`INSERT INTO quality_events(article_id, event_type, previous_state, new_state, score, votes, rule_version_id, created_at, meta_json)
        VALUES(?,?,?,?,?,?,?,?,?)`, [row.id, nextQuality, row.quality_state, nextQuality, Number(row.score) || 0, (Number(row.up_count) || 0) + (Number(row.down_count) || 0), rule.id || null, now, JSON.stringify({ trigger: 'admin_patch', adminId: admin.id })])
    }
  })
  const parts: string[] = []
  if (contentTouched) parts.push('编辑文章内容')
  if (zoneChanged) parts.push(`调整分区 ${row.zone} → ${nextZone}`)
  if (statusChanged) parts.push(`变更状态 ${row.status} → ${nextStatus}`)
  if (manualChanged) parts.push(nextManual ? `人工设置质量状态为${nextManual}` : '恢复自动质量判定')
  if (!parts.length && nextPinned !== !!row.pinned) parts.push(nextPinned ? '置顶文章' : '取消置顶')
  if (!parts.length && nextDownload !== !!row.download_allowed) parts.push(nextDownload ? '开放下载' : '关闭下载')
  if (!parts.length && nextAllowDebate !== !!row.allow_debate) parts.push(nextAllowDebate ? '允许论战' : '关闭论战')
  if (!parts.length) parts.push('保存文章设置')
  await recordAudit(admin, event, {
    action: parts.join('；'), targetType: 'article', targetId: row.id, targetLabel: title,
    before: { title: row.title, zone: row.zone, status: row.status, quality: row.quality_state, manualQuality: row.manual_quality_state || null, pinned: !!row.pinned, download: !!row.download_allowed, allowDebate: !!row.allow_debate },
    after: { title, zone: nextZone, status: nextStatus, quality: nextQuality, manualQuality: nextManual, pinned: nextPinned, download: nextDownload, allowDebate: nextAllowDebate },
    basis: reason || changeNote
  })
  await notifyUser(row.author_owner_id, {
    kind: '系统', title: `管理员更新了《${title}》`,
    body: reason || parts.join('；'), link: `/manuscripts?id=${row.id}`, fromLabel: '编辑部'
  })
  const article = await adminArticleDetail(row.id)
  return { ok: true, article, version: version || undefined }
})
