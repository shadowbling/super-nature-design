import { defineEventHandler, readBody } from 'h3'
import fs from 'node:fs'
import path from 'node:path'
import { dbRun, nowIso, randomId } from '../../utils/db'
import { requireUser } from '../../utils/auth'
import { apiError } from '../../utils/http'
import { CHUNK_SIZE, MAX_FILE_BYTES, validateUpload, safeUploadName, tempUploadRoot } from '../../utils/files'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<any>(event)
  const name = safeUploadName(body?.name)
  const mime = String(body?.mime || 'application/octet-stream').toLowerCase().slice(0, 191)
  const size = Number(body?.size)
  try { validateUpload(name, size, mime) } catch (error: any) {
    throw apiError(size > MAX_FILE_BYTES ? 413 : 422, error.message || '文件不符合要求', 'invalid_file')
  }
  const id = randomId('up_', 8)
  const totalChunks = Math.max(1, Math.ceil(size / CHUNK_SIZE))
  const now = nowIso()
  const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString()
  fs.mkdirSync(path.join(tempUploadRoot(), id), { recursive: true })
  await dbRun(`INSERT INTO upload_sessions(id, user_id, original_name, mime, size, chunk_size, total_chunks, received_chunks, created_at, expires_at)
    VALUES(?,?,?,?,?,?,?,0,?,?)`, [id, user.id, name, mime, size, CHUNK_SIZE, totalChunks, now, expiresAt])
  return { uploadId: id, chunkSize: CHUNK_SIZE, totalChunks, expiresAt }
})
