import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

export const MAX_FILE_BYTES = 25 * 1024 * 1024
export const CHUNK_SIZE = 4 * 1024 * 1024
export const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.jpg', '.jpeg', '.png', '.txt', '.md']

export function uploadRoot() {
  return path.resolve(process.env.SN_UPLOAD_DIR || '.data/uploads')
}

export function tempUploadRoot() {
  return path.join(uploadRoot(), '.tmp')
}

export function safeUploadName(input: any) {
  return String(input || 'file').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 180) || 'file'
}

export function fileExtension(name: string, mime = '') {
  const ext = path.extname(name).toLowerCase()
  if (ext) return ext
  if (mime === 'application/pdf') return '.pdf'
  if (mime.startsWith('image/')) return '.jpg'
  return '.bin'
}

export function validateUpload(name: string, size: number, mime = '') {
  const ext = fileExtension(name, mime)
  if (!ALLOWED_EXTENSIONS.includes(ext)) throw new Error('仅支持 PDF、DOCX、JPG、PNG、TXT、MD 文件')
  if (!Number.isFinite(size) || size <= 0) throw new Error('文件为空')
  if (size > MAX_FILE_BYTES) throw new Error('单个文件不能超过 25MB')
  return ext
}

function decodeXml(s: string) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
}

/** Minimal DOCX reader (word/document.xml) using zip central directory + raw DEFLATE. */
export function extractDocxText(buffer: Buffer) {
  try {
    let eocd = -1
    for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
      if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
    }
    if (eocd < 0) return ''
    const entryCount = buffer.readUInt16LE(eocd + 10)
    let offset = buffer.readUInt32LE(eocd + 16)
    for (let n = 0; n < entryCount; n++) {
      if (buffer.readUInt32LE(offset) !== 0x02014b50) break
      const method = buffer.readUInt16LE(offset + 10)
      const compSize = buffer.readUInt32LE(offset + 20)
      const nameLen = buffer.readUInt16LE(offset + 28)
      const extraLen = buffer.readUInt16LE(offset + 30)
      const commentLen = buffer.readUInt16LE(offset + 32)
      const localOffset = buffer.readUInt32LE(offset + 42)
      const name = buffer.subarray(offset + 46, offset + 46 + nameLen).toString('utf8')
      if (name === 'word/document.xml') {
        const localNameLen = buffer.readUInt16LE(localOffset + 26)
        const localExtraLen = buffer.readUInt16LE(localOffset + 28)
        const dataStart = localOffset + 30 + localNameLen + localExtraLen
        const compressed = buffer.subarray(dataStart, dataStart + compSize)
        const xml = (method === 0 ? compressed : zlib.inflateRawSync(compressed)).toString('utf8')
        const paragraphs: string[] = []
        for (const p of xml.split(/<\/w:p>/)) {
          const texts = [...p.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => decodeXml(m[1].replace(/<[^>]+>/g, '')))
          const line = texts.join('').trim()
          if (line) paragraphs.push(line)
        }
        return paragraphs.join('\n\n').slice(0, 500000)
      }
      offset += 46 + nameLen + extraLen + commentLen
    }
  } catch (error: any) {
    console.error('DOCX extract failed', error?.message)
  }
  return ''
}

export function extractText(name: string, mime: string, buffer: Buffer) {
  const ext = path.extname(name).toLowerCase()
  if (ext === '.docx' || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return extractDocxText(buffer)
  if (ext === '.txt' || ext === '.md' || mime === 'text/plain' || mime === 'text/markdown') return buffer.toString('utf8').slice(0, 500000)
  return ''
}

export function storeUploadedBuffer({ ext, buffer, id, now }: { ext: string; buffer: Buffer; id: string; now: string }) {
  const root = uploadRoot()
  const y = now.slice(0, 4)
  const m = now.slice(5, 7)
  const dir = path.join(root, y, m)
  fs.mkdirSync(dir, { recursive: true })
  const storedName = id + ext
  const storedPath = path.join(y, m, storedName).replaceAll('\\', '/')
  fs.writeFileSync(path.join(root, storedPath), buffer)
  return { storedName, storedPath }
}

export function removeUploadDir(uploadId: string) {
  const dir = path.join(tempUploadRoot(), uploadId)
  try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
}
