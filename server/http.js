'use strict';

const crypto = require('node:crypto');

class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k) continue;
    const v = part.slice(i + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

function serializeCookie(name, value, options = {}) {
  let s = `${name}=${encodeURIComponent(value)}`;
  if (options.maxAge != null) s += `; Max-Age=${Math.floor(options.maxAge)}`;
  s += `; Path=${options.path || '/'}`;
  s += `; SameSite=${options.sameSite || 'Lax'}`;
  if (options.httpOnly !== false) s += '; HttpOnly';
  if (options.secure) s += '; Secure';
  return s;
}

function isSecure(req) {
  return process.env.SN_COOKIE_SECURE === '1' ||
    String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' ||
    Boolean(req.socket && req.socket.encrypted);
}

function clientIp(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (xff) return xff;
  return (req.socket && req.socket.remoteAddress) ? String(req.socket.remoteAddress).replace(/^::ffff:/, '') : '';
}

function userAgent(req) { return String(req.headers['user-agent'] || '').slice(0, 500); }

function sendJson(res, status, payload, extraHeaders) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...(extraHeaders || {})
  });
  res.end(body);
}

function sendNoContent(res, extraHeaders) {
  res.writeHead(204, extraHeaders || {});
  res.end();
}

function sendError(res, error) {
  if (error instanceof AppError) {
    return sendJson(res, error.status, { error: { code: error.code, message: error.message, details: error.details || null } });
  }
  console.error('[API ERROR]', error);
  return sendJson(res, 500, { error: { code: 'internal_error', message: '服务器内部错误' } });
}

function readRawBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new AppError(413, 'payload_too_large', '请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return null;
  const type = String(req.headers['content-type'] || '').toLowerCase();
  if (type && !type.includes('application/json')) {
    throw new AppError(415, 'unsupported_media_type', '当前接口只接受 application/json');
  }
  const raw = await readRawBody(req);
  if (!raw.length) return {};
  let parsed;
  try { parsed = JSON.parse(raw.toString('utf8')); }
  catch { throw new AppError(400, 'invalid_json', '请求体不是合法的 JSON'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppError(400, 'invalid_json', '请求体必须是 JSON 对象');
  }
  return parsed;
}

function createRouter() {
  const routes = [];
  function add(method, pattern, handler, options = {}) {
    const names = [];
    const source = pattern.replace(/:[A-Za-z0-9_]+/g, (m) => {
      names.push(m.slice(1));
      return '([^/]+)';
    }).replace(/\//g, '\\/');
    const regex = new RegExp('^' + source + '\\/?$');
    routes.push({ method: method.toUpperCase(), pattern, regex, names, handler, options });
  }
  function match(method, pathname) {
    for (const route of routes) {
      if (route.method !== method) continue;
      const m = route.regex.exec(pathname);
      if (!m) continue;
      const params = {};
      route.names.forEach((name, i) => { try { params[name] = decodeURIComponent(m[i + 1]); } catch { params[name] = m[i + 1]; } });
      return { route, params };
    }
    return null;
  }
  function methods(pathname) {
    return routes.filter((r) => r.regex.test(pathname)).map((r) => r.method);
  }
  return { add, match, methods, routes };
}

function requireString(value, name, min = 0, max = 10000) {
  if (typeof value !== 'string') throw new AppError(422, 'validation_error', `${name} 必须是字符串`);
  const v = value.trim();
  if (v.length < min) throw new AppError(422, 'validation_error', `${name} 至少需要 ${min} 个字符`);
  if (v.length > max) throw new AppError(422, 'validation_error', `${name} 不能超过 ${max} 个字符`);
  return v;
}
function optionalString(value, name, max = 10000) {
  if (value == null) return '';
  if (typeof value !== 'string') throw new AppError(422, 'validation_error', `${name} 必须是字符串`);
  const v = value.trim();
  if (v.length > max) throw new AppError(422, 'validation_error', `${name} 不能超过 ${max} 个字符`);
  return v;
}
function optionalUrl(value, name) {
  const v = optionalString(value, name, 2000);
  if (!v) return null;
  try {
    const u = new URL(v);
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error('bad protocol');
    return u.toString();
  } catch {
    throw new AppError(422, 'validation_error', `${name} 必须是 http(s) 链接`);
  }
}
function clampInt(value, fallback, min, max) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
function assertEnum(value, allowed, name) {
  if (!allowed.includes(value)) throw new AppError(422, 'validation_error', `${name} 的值不合法`);
  return value;
}

function hashToken(token) { return crypto.createHash('sha256').update(token).digest('hex'); }

module.exports = {
  AppError, parseCookies, serializeCookie, isSecure, clientIp, userAgent,
  sendJson, sendNoContent, sendError, readJsonBody, readRawBody,
  createRouter, requireString, optionalString, optionalUrl, clampInt, assertEnum, hashToken
};
