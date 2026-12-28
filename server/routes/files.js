'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { db, nowIso, randomId, ROOT_DIR } = require('../db');
const { AppError, readRawBody, sendJson, sendNoContent } = require('../http');
const { requireUser, currentUser } = require('../auth');

const UPLOAD_ROOT = process.env.SN_UPLOAD_DIR || path.join(ROOT_DIR, 'var', 'uploads');
const MAX_FILE_BYTES = 25 * 1024 * 1024;

function decodeBase64Payload(input) {
  if (typeof input !== 'string' || !input) throw new AppError(422, 'validation_error', '缺少文件数据');
  const b64 = input.includes(',') ? input.slice(input.indexOf(',') + 1) : input;
  const buf = Buffer.from(b64, 'base64');
  if (!buf.length) throw new AppError(422, 'validation_error', '文件为空');
  if (buf.length > MAX_FILE_BYTES) throw new AppError(413, 'file_too_large', '单个文件不能超过 25MB');
  return buf;
}

function decodeXml(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

// Minimal DOCX reader for word/document.xml (ZIP + DEFLATE). No external dependencies.
function extractDocxText(buffer) {
  try {
    let eocd = -1;
    for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
      if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return '';
    const entryCount = buffer.readUInt16LE(eocd + 10);
    let offset = buffer.readUInt32LE(eocd + 16);
    for (let n = 0; n < entryCount; n++) {
      if (buffer.readUInt32LE(offset) !== 0x02014b50) break;
      const method = buffer.readUInt16LE(offset + 10);
      const compSize = buffer.readUInt32LE(offset + 20);
      const nameLen = buffer.readUInt16LE(offset + 28);
      const extraLen = buffer.readUInt16LE(offset + 30);
      const commentLen = buffer.readUInt16LE(offset + 32);
      const localOffset = buffer.readUInt32LE(offset + 42);
      const name = buffer.slice(offset + 46, offset + 46 + nameLen).toString('utf8');
      if (name === 'word/document.xml') {
        const localNameLen = buffer.readUInt16LE(localOffset + 26);
        const localExtraLen = buffer.readUInt16LE(localOffset + 28);
        const dataStart = localOffset + 30 + localNameLen + localExtraLen;
        const compressed = buffer.slice(dataStart, dataStart + compSize);
        const xml = (method === 0 ? compressed : zlib.inflateRawSync(compressed)).toString('utf8');
        const paragraphs = [];
        for (const p of xml.split(/<\/w:p>/)) {
          const texts = [...p.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => decodeXml(m[1].replace(/<[^>]+>/g, '')));
          const line = texts.join('').trim();
          if (line) paragraphs.push(line);
        }
        return paragraphs.join('\n\n').slice(0, 500000);
      }
      offset += 46 + nameLen + extraLen + commentLen;
    }
  } catch (error) {
    console.error('DOCX extract failed', error.message);
  }
  return '';
}

function extractText(name, mime, buffer) {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.docx' || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return extractDocxText(buffer);
  }
  if (ext === '.txt' || ext === '.md') return buffer.toString('utf8').slice(0, 500000);
  if (mime === 'text/plain' || mime === 'text/markdown') return buffer.toString('utf8').slice(0, 500000);
  return '';
}

function fileJson(row, includeText = false) {
  return {
    id: row.id, name: row.original_name, mime: row.mime, size: row.size, kind: row.kind,
    createdAt: row.created_at,
    ...(includeText ? { text: row.text_content || '' } : {})
  };
}

function register(router) {
  router.add('POST', '/api/files', async (ctx) => {
    const user = requireUser(ctx.req);
    const raw = await readRawBody(ctx.req, 36 * 1024 * 1024);
    let body;
    try { body = JSON.parse(raw.toString('utf8') || '{}'); } catch { throw new AppError(400, 'invalid_json', '请求体不是合法的 JSON'); }
    const name = String(body.name || 'file').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 180) || 'file';
    const mime = String(body.mime || 'application/octet-stream').toLowerCase();
    const buffer = decodeBase64Payload(body.dataBase64);
    const ext = path.extname(name).toLowerCase() || (mime === 'application/pdf' ? '.pdf' : mime.startsWith('image/') ? '.jpg' : '.bin');
    if (!['.pdf','.docx','.doc','.jpg','.jpeg','.png','.txt','.md'].includes(ext)) {
      throw new AppError(422, 'unsupported_file', '仅支持 PDF、DOCX、JPG、PNG、TXT、MD 文件');
    }
    const id = randomId('f_', 8);
    const now = nowIso();
    const y = now.slice(0, 4), m = now.slice(5, 7);
    const dir = path.join(UPLOAD_ROOT, y, m);
    fs.mkdirSync(dir, { recursive: true });
    const storedName = id + ext;
    const storedPath = path.join(y, m, storedName);
    fs.writeFileSync(path.join(UPLOAD_ROOT, storedPath), buffer);
    const text = extractText(name, mime, buffer);
    db.prepare(`INSERT INTO files(id, owner_user_id, original_name, stored_name, mime, size, kind, stored_path, text_content, created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?)`).run(id, user.id, name, storedName, mime, buffer.length, 'source', storedPath, text, now);
    const row = db.prepare('SELECT * FROM files WHERE id=?').get(id);
    return sendJson(ctx.res, 201, { file: fileJson(row, true) });
  });

  router.add('GET', '/api/files/:id/raw', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const file = db.prepare('SELECT * FROM files WHERE id=? AND deleted_at IS NULL').get(ctx.params.id);
    if (!file) throw new AppError(404, 'file_not_found', '文件不存在');
    const linked = db.prepare('SELECT * FROM articles WHERE source_file_id=? AND deleted_at IS NULL').get(file.id);
    const isOwner = viewer && (file.owner_user_id === viewer.id || (linked && db.prepare(`SELECT i.owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=?`).get(linked.id)?.owner_id === viewer.id));
    const downloadable = linked && linked.download_allowed && linked.status === 'published';
    const previewable = linked && linked.status === 'published' && (file.mime === 'application/pdf' || file.mime.startsWith('image/'));
    if (!isOwner && !downloadable && !previewable) throw new AppError(403, 'file_forbidden', '没有权限读取该文件');
    const absolute = path.join(UPLOAD_ROOT, file.stored_path);
    let stat;
    try { stat = fs.statSync(absolute); } catch { throw new AppError(404, 'file_not_found', '文件已不存在'); }
    const disposition = String(ctx.query.download || '') === '1' ? 'attachment' : 'inline';
    ctx.res.writeHead(200, {
      'Content-Type': file.mime || 'application/octet-stream',
      'Content-Length': stat.size,
      'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(file.original_name || file.stored_name)}`,
      'Cache-Control': 'private, max-age=3600'
    });
    fs.createReadStream(absolute).pipe(ctx.res);
  });
}

module.exports = { register, extractText, UPLOAD_ROOT };
