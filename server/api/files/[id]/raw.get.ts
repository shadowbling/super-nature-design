import { defineEventHandler, getRouterParam, getQuery, setHeader, sendStream } from 'h3'
import fs from 'node:fs'
import path from 'node:path'
import { dbOne } from '../../../utils/db'
import { adminHas, currentAdmin, currentUser } from '../../../utils/auth'
import { apiError } from '../../../utils/http'
import { uploadRoot } from '../../../utils/files'

export default defineEventHandler(async (event) => {
  const id = String(getRouterParam(event, 'id') || '')
  const file = await dbOne<any>('SELECT * FROM files WHERE id=? AND deleted_at IS NULL', [id])
  if (!file) throw apiError(404, '文件不存在', 'file_not_found')
  const viewer = await currentUser(event)
  const admin = await currentAdmin(event)
  const linked = await dbOne<any>(`SELECT a.*, i.owner_id AS owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id
    WHERE a.source_file_id=? AND a.deleted_at IS NULL LIMIT 1`, [file.id])
  const isOwner = !!viewer && (file.owner_user_id === viewer.id || linked?.owner_id === viewer.id)
  const isPublished = !!linked && linked.status === 'published' && linked.quality_state !== 'locked'
  const downloadable = !!linked && !!linked.download_allowed && isPublished
  const previewable = !!linked && isPublished && (file.mime === 'application/pdf' || String(file.mime || '').startsWith('image/'))
  const adminCanRead = !!admin && adminHas(admin, 'content.read', 'content.write', 'review.read', 'review.write', 'community.read', 'community.write')
  if (!isOwner && !downloadable && !previewable && !adminCanRead) throw apiError(403, '没有权限读取该文件', 'file_forbidden')
  const absolute = path.resolve(uploadRoot(), String(file.stored_path || ''))
  const root = uploadRoot()
  if (!absolute.startsWith(root + path.sep)) throw apiError(403, '文件路径不合法', 'file_forbidden')
  let stat: fs.Stats
  try { stat = fs.statSync(absolute) } catch { throw apiError(404, '文件已不存在', 'file_not_found') }
  const disposition = String(getQuery(event).download || '') === '1' ? 'attachment' : 'inline'
  setHeader(event, 'Content-Type', file.mime || 'application/octet-stream')
  setHeader(event, 'Content-Length', stat.size)
  setHeader(event, 'Content-Disposition', `${disposition}; filename*=UTF-8''${encodeURIComponent(file.original_name || file.stored_name)}`)
  setHeader(event, 'Cache-Control', 'private, max-age=3600')
  return sendStream(event, fs.createReadStream(absolute))
})
