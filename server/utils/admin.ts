import { dbQuery, dbOne } from './db'
import { ARTICLE_SELECT, bodyFallbackForFile, decorateArticles, getArticleRow } from './articles'
import { fmtDate, fmtDateTime, relativeTime } from './format'

export const ZONE_SLA_DAYS: Record<string, number> = { A: 7, B: 5, C: 3, D: 5, E: 3 }

export function reviewWait(row: any) {
  const started = row.updated_at || row.created_at
  const ms = Date.now() - new Date(started).getTime()
  const hours = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 3600000)) : 0
  const days = Math.floor(hours / 24)
  const sla = ZONE_SLA_DAYS[row.zone] || 3
  return { waitingHours: hours, waitingDays: days, slaDays: sla, overdue: hours > sla * 24 }
}

export async function pendingReviewItems() {
  const rows = await dbQuery<any>(`${ARTICLE_SELECT} WHERE a.deleted_at IS NULL AND a.status='pending' ORDER BY a.created_at ASC`)
  const items = await decorateArticles(rows, null, { includeBody: false })
  return items.map((item, index) => {
    const row = rows[index]
    return { ...item, ...reviewWait(row), createdAt: row.created_at, updatedAt: row.updated_at, submittedAt: row.created_at }
  })
}

export async function adminArticles(q: { q?: string; status?: string; zone?: string; page?: number; limit?: number }) {
  const where = ['a.deleted_at IS NULL']
  const params: any[] = []
  const query = String(q.q || '').trim()
  if (query) {
    const like = `%${query}%`
    where.push(`(a.title LIKE ? OR a.article_no LIKE ? OR i.name LIKE ? OR u.nickname LIKE ?)`)
    params.push(like, like, like, like)
  }
  if (q.status && q.status !== 'all') { where.push('a.status=?'); params.push(q.status) }
  if (q.zone && q.zone !== 'all') { where.push('a.zone=?'); params.push(q.zone) }
  const page = Math.max(1, Number(q.page) || 1)
  const limit = Math.min(50, Math.max(1, Number(q.limit) || 20))
  const totalRow = await dbOne<any>(`SELECT COUNT(*) AS total FROM articles a JOIN identities i ON i.id=a.author_identity_id JOIN users u ON u.id=i.owner_id WHERE ${where.join(' AND ')}`, params)
  const rows = await dbQuery<any>(`${ARTICLE_SELECT} WHERE ${where.join(' AND ')} ORDER BY COALESCE(a.updated_at,a.created_at) DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`, params)
  const items = await decorateArticles(rows, null, { includeBody: false })
  return { items, total: Number(totalRow?.total) || 0, page, pages: Math.max(1, Math.ceil((Number(totalRow?.total) || 0) / limit)), limit }
}

export function adminQueueDto(item: any) {
  return {
    ...item,
    submittedAt: item.createdAt,
    date: fmtDate(item.createdAt),
    waitingDays: item.waitingDays,
    slaDays: item.slaDays,
    overdue: item.overdue
  }
}

export function auditDto(row: any) {
  return {
    id: row.id,
    time: fmtDateTime(row.created_at),
    createdAt: row.created_at,
    actorId: row.actor_id,
    actorName: row.actor_name || row.actor_id || '系统',
    actorRole: row.actor_role || '',
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    targetLabel: row.target_label || '',
    basis: row.basis || '',
    ip: row.ip || '',
    before: row.before_json,
    after: row.after_json
  }
}

export function bodyToEditorText(blocks: any[]): string {
  const out: string[] = []
  for (const block of Array.isArray(blocks) ? blocks : []) {
    if (!block || typeof block !== 'object') continue
    if (block.t === 'h2') out.push('## ' + String(block.x || ''))
    else if (block.t === 'quote') out.push('> ' + String(block.x || ''))
    else if (block.t === 'p') out.push(String(block.x || ''))
    else if (block.t === 'fig' || block.t === 'image' || block.t === 'pdf') out.push('[原稿附件]')
  }
  return out.join('\n\n')
}

export async function adminArticleDetail(idOrNo: string) {
  const row = await getArticleRow(idOrNo)
  if (!row) return null
  const [item] = await decorateArticles([row], null, { includeBody: true })
  item.reviewNote = row.review_note || ''
  item.reviewedAt = row.last_reviewed_at || null
  item.lastReviewedBy = row.last_reviewed_by || null
  if (row.source_file_id) {
    const file = await dbOne<any>('SELECT id, original_name, stored_name, mime, size, stored_path, text_content, created_at FROM files WHERE id=? AND deleted_at IS NULL', [row.source_file_id])
    if (file) {
      item.sourceFile = { id: file.id, name: file.original_name, mime: file.mime, size: Number(file.size) || 0, createdAt: file.created_at }
      if (!Array.isArray(item.body) || !item.body.length) item.body = bodyFallbackForFile({ ...file })
    }
  }
  item.bodyEditorText = bodyToEditorText(item.body || [])
  item.hasBody = Array.isArray(item.body) && item.body.length > 0
  item.hasFile = !!row.source_file_id && Number(row.source_file_ok) > 0
  const revRows = await dbQuery<any>(`SELECT r.version_no, r.title, r.subtitle, r.change_note, r.created_at, r.status_at_creation, u.nickname AS editor_name
    FROM article_revisions r LEFT JOIN users u ON u.id=r.created_by_user_id WHERE r.article_id=? ORDER BY r.version_no DESC LIMIT 50`, [row.id])
  item.revisions = revRows.map((r) => ({
    version: r.version_no, title: r.title, subtitle: r.subtitle || '', changeNote: r.change_note || '',
    createdAt: r.created_at, status: r.status_at_creation || '', editor: r.editor_name || ''
  }))
  return item
}
