'use strict';

const crypto = require('node:crypto');
const { db, nowIso } = require('./db');
const { AppError, parseCookies, serializeCookie, isSecure, clientIp, userAgent, hashToken } = require('./http');
const { expireSanctionsForUser } = require('./moderation');

const USER_COOKIE = 'sn_sid';
const ADMIN_COOKIE = 'sn_admin_sid';
const USER_SESSION_DAYS = Number(process.env.SN_USER_SESSION_DAYS || 30);
const ADMIN_SESSION_HOURS = Number(process.env.SN_ADMIN_SESSION_HOURS || 12);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const N = 16384, r = 8, p = 1;
  const hash = crypto.scryptSync(String(password), salt, 64, { N, r, p }).toString('hex');
  return `scrypt$${N}$${r}$${p}$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]);
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return false;
  try {
    const salt = parts[4];
    const expected = Buffer.from(parts[5], 'hex');
    const actual = crypto.scryptSync(String(password), salt, expected.length, { N, r, p });
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function issueSession(table, keyColumn, id, req) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const isAdmin = table === 'admin_sessions';
  const ttlMs = isAdmin ? ADMIN_SESSION_HOURS * 3600 * 1000 : USER_SESSION_DAYS * 86400 * 1000;
  const expires = new Date(Date.now() + ttlMs).toISOString();
  db.prepare(`INSERT INTO ${table}(token_hash, ${keyColumn}, expires_at, ip, user_agent, created_at) VALUES(?,?,?,?,?,?)`)
    .run(tokenHash, id, expires, clientIp(req), userAgent(req), nowIso());
  return { token, expires, maxAgeSec: Math.floor(ttlMs / 1000) };
}

function cookieFor(req, name, value, maxAgeSec) {
  return serializeCookie(name, value, {
    maxAge: maxAgeSec,
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecure(req),
    path: '/'
  });
}

function startUserSession(req, res, userId) {
  const s = issueSession('user_sessions', 'user_id', userId, req);
  res.setHeader('Set-Cookie', cookieFor(req, USER_COOKIE, s.token, s.maxAgeSec));
  return s;
}

function clearUserSession(req, res, token) {
  if (token) {
    try { db.prepare('DELETE FROM user_sessions WHERE token_hash=?').run(hashToken(token)); } catch {}
  }
  res.setHeader('Set-Cookie', cookieFor(req, USER_COOKIE, '', 0));
}

function startAdminSession(req, res, adminId) {
  const s = issueSession('admin_sessions', 'admin_id', adminId, req);
  res.setHeader('Set-Cookie', cookieFor(req, ADMIN_COOKIE, s.token, s.maxAgeSec));
  return s;
}

function clearAdminSession(req, res, token) {
  if (token) {
    try { db.prepare('DELETE FROM admin_sessions WHERE token_hash=?').run(hashToken(token)); } catch {}
  }
  res.setHeader('Set-Cookie', cookieFor(req, ADMIN_COOKIE, '', 0));
}

function sessionToken(req, cookieName) {
  return parseCookies(req.headers.cookie)[cookieName] || null;
}

function currentUser(req) {
  const token = sessionToken(req, USER_COOKIE);
  if (!token) return null;
  const hash = hashToken(token);
  const row = db.prepare(`SELECT s.token_hash, s.expires_at, u.*
    FROM user_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=?`).get(hash);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    try { db.prepare('DELETE FROM user_sessions WHERE token_hash=?').run(hash); } catch {}
    return null;
  }
  if (row.status === 'muted' || row.status === 'banned') {
    expireSanctionsForUser(row.id);
    const fresh = db.prepare('SELECT status, deleted_at FROM users WHERE id=?').get(row.id);
    if (fresh) row.status = fresh.status;
  }
  if (row.deleted_at || row.status === 'banned') return null;
  return row;
}

function currentAdmin(req) {
  const token = sessionToken(req, ADMIN_COOKIE);
  if (!token) return null;
  const hash = hashToken(token);
  const row = db.prepare(`SELECT s.token_hash, s.expires_at, a.*, r.name AS role_name, r.level AS role_level, r.permissions_json AS role_permissions_json
    FROM admin_sessions s JOIN admins a ON a.id=s.admin_id JOIN admin_roles r ON r.id=a.role_id
    WHERE s.token_hash=?`).get(hash);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    try { db.prepare('DELETE FROM admin_sessions WHERE token_hash=?').run(hash); } catch {}
    return null;
  }
  if (row.status !== 'active') return null;
  return row;
}

function requireUser(req) {
  const user = currentUser(req);
  if (!user) throw new AppError(401, 'unauthorized', '请先登录');
  return user;
}

function requireWriter(req) {
  const user = requireUser(req);
  if (user.status === 'muted') {
    throw new AppError(403, 'account_muted', '当前账号处于限流状态，暂时不能发布内容');
  }
  return user;
}

function requireAdmin(req) {
  const admin = currentAdmin(req);
  if (!admin) throw new AppError(401, 'admin_unauthorized', '请先登录管理员账号');
  return admin;
}

function adminPermissions(admin) {
  try {
    const p = JSON.parse(admin.role_permissions_json || '[]');
    return Array.isArray(p) ? p : [];
  } catch { return []; }
}

function requirePermission(admin, permission) {
  const permissions = adminPermissions(admin);
  if (admin.role_id === 'role_super' || permissions.includes('*') || permissions.includes(permission)) return true;
  throw new AppError(403, 'forbidden', '当前管理员没有权限执行此操作');
}

function recordUserLogin(req, { userId, account, success, reason }) {
  db.prepare(`INSERT INTO login_records(user_id, account, success, reason, ip, user_agent, created_at)
    VALUES(?,?,?,?,?,?,?)`).run(userId || null, account || null, success ? 1 : 0, reason || null, clientIp(req), userAgent(req), nowIso());
}

function recordAdminLogin(req, { adminId, username, success, reason }) {
  db.prepare(`INSERT INTO admin_login_records(admin_id, username, success, reason, ip, user_agent, created_at)
    VALUES(?,?,?,?,?,?,?)`).run(adminId || null, username || null, success ? 1 : 0, reason || null, clientIp(req), userAgent(req), nowIso());
}

function cleanupExpiredSessions() {
  const now = nowIso();
  db.prepare('DELETE FROM user_sessions WHERE expires_at < ?').run(now);
  db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').run(now);
}

module.exports = {
  USER_COOKIE, ADMIN_COOKIE,
  hashPassword, verifyPassword,
  startUserSession, clearUserSession,
  startAdminSession, clearAdminSession,
  currentUser, currentAdmin, requireUser, requireWriter, requireAdmin, expireSanctionsForUser,
  adminPermissions, requirePermission,
  recordUserLogin, recordAdminLogin,
  cleanupExpiredSessions, sessionToken, hashToken
};
