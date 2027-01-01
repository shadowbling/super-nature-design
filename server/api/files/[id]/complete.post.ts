import { defineEventHandler, getRouterParam } from 'h3'
import fs from 'node:fs'
import path from 'node:path'
import { dbOne, dbRun, nowIso, randomId } from '../../../utils/db'
import { requireUser } from '../../../utils/auth'
import { apiError } from '../../../utils/http'
import { extractText, fileExtension, removeUploadDir, storeUploadedBuffer, tempUploadRoot, uploadRoot } from '../../../utils/files'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const uploadId = String(getRouterParam(event, 'id') || '')
  const session = await dbOne<any>('SELECT * FROM upload_sessions WHERE id=? AND user_id=? LIMIT 1', [uploadId, user.id])
  if (!session) throw apiError(404, '上传任务不存在', 'upload_not_found')
  if (String(session.expires_at) <= new Date().toISOString()) {
    await dbRun('DELETE FROM upload_sessions WHERE id=?', [uploadId])
    removeUploadDir(uploadId)
    throw apiError(410, '上传任务已过期，请重新选择文件', 'upload_expired')
  }
  const dir = path.join(tempUploadRoot(), uploadId)
  const chunks: Buffer[] = []
  let total = 0
  for (let i = 0; i < Number(session.total_chunks); i++) {
    const part = path.join(dir, `${i}.part`)
    if (!fs.existsSync(part)) throw apiError(422, `文件分片不完整（缺少第 ${i + 1} 片），请重试上传`, 'upload_incomplete')
    const buf = fs.readFileSync(part)
    total += buf.length
    chunks.push(buf)
  }
  if (total !== Number(session.size)) throw apiError(422, '文件大小不一致，请重新上传', 'upload_incomplete')
  const buffer = Buffer.concat(chunks)
  const id = randomId('f_', 8)
  const now = nowIso()
  const ext = fileExtension(session.original_name, session.mime)
  const stored = storeUploadedBuffer({ ext, buffer, id, now })
  const text = extractText(session.original_name, session.mime, buffer)
  await dbRun(`INSERT INTO files(id, owner_user_id, article_id, original_name, stored_name, mime, size, kind, stored_path, text_content, created_at)
    VALUES(?,?,NULL,?,?,?,?,?,?,?,?)`, [
    id, user.id, session.original_name, stored.storedName, session.mime, buffer.length, 'source', stored.storedPath, text || null, now
  ])
  await dbRun('DELETE FROM upload_sessions WHERE id=?', [uploadId])
  removeUploadDir(uploadId)
  return { file: { id, name: session.original_name, mime: session.mime, size: buffer.length, kind: 'source', createdAt: now, text } }
})
