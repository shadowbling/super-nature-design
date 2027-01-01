import { defineEventHandler, getRouterParam, getQuery, readRawBody } from 'h3'
import fs from 'node:fs'
import path from 'node:path'
import { dbOne, dbRun } from '../../../utils/db'
import { requireUser } from '../../../utils/auth'
import { apiError } from '../../../utils/http'
import { tempUploadRoot, removeUploadDir } from '../../../utils/files'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const uploadId = String(getRouterParam(event, 'id') || '')
  const index = Number.parseInt(String(getQuery(event).index ?? ''), 10)
  const session = await dbOne<any>('SELECT * FROM upload_sessions WHERE id=? AND user_id=? LIMIT 1', [uploadId, user.id])
  if (!session) throw apiError(404, '上传任务不存在', 'upload_not_found')
  if (String(session.expires_at) <= new Date().toISOString()) {
    await dbRun('DELETE FROM upload_sessions WHERE id=?', [uploadId])
    removeUploadDir(uploadId)
    throw apiError(410, '上传任务已过期，请重新选择文件', 'upload_expired')
  }
  if (!Number.isInteger(index) || index < 0 || index >= Number(session.total_chunks)) throw apiError(422, '分片编号不正确', 'invalid_chunk')
  // Pass false to receive the original bytes. h3 defaults readRawBody() to
  // UTF-8 text, which replaces invalid byte sequences in binary files and
  // makes the merged file larger than the size recorded at upload init.
  const raw = await readRawBody(event, false)
  const buffer = raw || Buffer.alloc(0)
  if (!buffer.length) throw apiError(422, '分片内容为空', 'empty_chunk')
  if (buffer.length > Number(session.chunk_size)) throw apiError(413, '分片过大', 'chunk_too_large')
  const dir = path.join(tempUploadRoot(), uploadId)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, `${index}.part`), buffer)
  const received = fs.readdirSync(dir).filter((name) => /^\d+\.part$/.test(name)).length
  await dbRun('UPDATE upload_sessions SET received_chunks=? WHERE id=?', [received, uploadId])
  return { ok: true, index, size: buffer.length, received, totalChunks: Number(session.total_chunks) }
})
