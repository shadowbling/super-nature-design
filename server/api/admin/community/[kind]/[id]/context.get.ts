import { defineEventHandler, getRouterParam } from 'h3'
import { dbOne, dbQuery } from '../../../../../utils/db'
import { requireAdmin } from '../../../../../utils/auth'
import { apiError, parseJson } from '../../../../../utils/http'

export default defineEventHandler(async (event) => {
  await requireAdmin(event, 'community.read', 'community.write')
  const kind = String(getRouterParam(event, 'kind') || '')
  const id = String(getRouterParam(event, 'id') || '')
  if (!['report', 'appeal'].includes(kind)) throw apiError(404, '工单类型不存在', 'not_found')
  const record: any = kind === 'report'
    ? await dbOne<any>(`SELECT r.*, u.nickname AS reporter_name FROM reports r LEFT JOIN users u ON u.id=r.reporter_user_id WHERE r.id=?`, [id])
    : await dbOne<any>(`SELECT a.*, u.nickname AS user_name FROM appeals a LEFT JOIN users u ON u.id=a.user_id WHERE a.id=?`, [id])
  if (!record) throw apiError(404, kind === 'report' ? '举报不存在' : '申诉不存在', 'not_found')
  const targetType = record.target_type
  const targetId = record.target_id
  let target: any = { type: targetType, id: targetId, exists: false, title: record.target_label_snapshot || '', content: '' }
  try {
    if (targetType === 'article') {
      const row = await dbOne<any>(`SELECT a.id, a.article_no, a.title, a.abstract, a.body_text, a.status, a.quality_state, a.created_at, i.name AS author, u.nickname AS owner_name
        FROM articles a JOIN identities i ON i.id=a.author_identity_id JOIN users u ON u.id=i.owner_id WHERE a.id=?`, [targetId])
      if (row) target = { type: targetType, id: targetId, exists: true, title: row.title, no: row.article_no, content: row.abstract, bodyPreview: String(row.body_text || '').slice(0, 5000), status: row.status, qualityState: row.quality_state, author: row.author || row.owner_name || '', createdAt: row.created_at }
    } else if (targetType === 'comment') {
      const row = await dbOne<any>(`SELECT c.id, c.content, c.status, c.created_at, i.name AS author_name, u.nickname AS owner_name
        FROM comments c LEFT JOIN identities i ON i.id=c.author_identity_id LEFT JOIN users u ON u.id=c.author_user_id WHERE c.id=?`, [targetId])
      if (row) target = { type: targetType, id: targetId, exists: true, title: '评论', content: row.content, status: row.status, author: row.author_name || row.owner_name || '', createdAt: row.created_at }
    } else if (targetType === 'post') {
      const row = await dbOne<any>(`SELECT p.id, p.title, p.excerpt, p.body_json, p.status, p.created_at, u.nickname AS author
        FROM posts p LEFT JOIN users u ON u.id=p.author_user_id WHERE p.id=?`, [targetId])
      if (row) target = { type: targetType, id: targetId, exists: true, title: row.title, content: row.excerpt || '', bodyPreview: JSON.stringify(parseJson(row.body_json, [])).slice(0, 5000), status: row.status, author: row.author || '', createdAt: row.created_at }
    } else if (targetType === 'user') {
      const row = await dbOne<any>('SELECT id, nickname, handle, bio, status, role_label, joined_at FROM users WHERE id=?', [targetId])
      if (row) target = { type: targetType, id: targetId, exists: true, title: row.nickname, content: row.bio || '', handle: row.handle, status: row.status, role: row.role_label, createdAt: row.joined_at }
    } else if (targetType === 'identity') {
      const row = await dbOne<any>('SELECT i.id, i.name, i.kind, i.bio, i.owner_id, i.created_at, u.nickname AS owner_name FROM identities i LEFT JOIN users u ON u.id=i.owner_id WHERE i.id=?', [targetId])
      if (row) target = { type: targetType, id: targetId, exists: true, title: row.name, content: row.bio || '', kind: row.kind, author: row.owner_name || '', createdAt: row.created_at }
    } else if (targetType === 'journal') {
      const row = await dbOne<any>('SELECT id, issue_no, season, theme, intro, status, created_at FROM journals WHERE id=?', [targetId])
      if (row) target = { type: targetType, id: targetId, exists: true, title: `${row.issue_no} · ${row.season}`, content: row.intro || '', status: row.status, createdAt: row.created_at }
    } else if (targetType === 'message') {
      const row = await dbOne<any>('SELECT id, body, status, created_at FROM messages WHERE id=?', [targetId])
      if (row) target = { type: targetType, id: targetId, exists: true, title: '私信消息', content: row.body || '', status: row.status, createdAt: row.created_at }
    }
  } catch (error: any) {
    console.error('community context target lookup failed', error?.message)
  }
  let sanctions: any[] = []
  if (kind === 'appeal') {
    sanctions = record.sanction_id ? await dbQuery<any>('SELECT id, type, scope, reason, status, start_at, end_at, permanent, created_at FROM sanctions WHERE id=?', [record.sanction_id]) : []
  }
  return {
    kind, record: { ...record, snapshot: parseJson(record.snapshot_json, {}) }, target, sanctions
  }
})
