'use strict';

const crypto = require('node:crypto');
const { db, nowIso, randomId } = require('../db');
const {
  AppError, requireString, optionalString, sendJson, readJsonBody, clientIp
} = require('../http');
const {
  hashPassword, verifyPassword, startUserSession, clearUserSession,
  startAdminSession, clearAdminSession, recordUserLogin, recordAdminLogin,
  currentUser, currentAdmin, adminPermissions, sessionToken, USER_COOKIE, ADMIN_COOKIE, hashToken, expireSanctionsForUser
} = require('../auth');
const { buildSnapshot, parseJson } = require('../domain');

function uniqueUserField(field, value, exceptId) {
  if (!value) return;
  const row = db.prepare(`SELECT id FROM users WHERE lower(${field})=lower(?) AND id<>?`).get(value, exceptId || '');
  if (row) throw new AppError(409, 'field_taken', field === 'nickname' ? '昵称已被使用' : field === 'email' ? '邮箱已被使用' : '手机号已被使用');
}

function adminJson(admin) {
  return {
    id: admin.id, userId: admin.user_id, username: admin.username, name: admin.display_name,
    email: admin.email, roleId: admin.role_id, role: admin.role_name, level: admin.role_level,
    permissions: adminPermissions(admin), status: admin.status, lastLoginAt: admin.last_login_at
  };
}

function register(router) {
  router.add('POST', '/api/auth/register', async (ctx) => {
    const body = await readJsonBody(ctx.req);
    const nickname = requireString(body.nickname, '昵称', 2, 24);
    const password = requireString(body.password, '密码', 6, 128);
    if (body.passwordConfirm != null && String(body.passwordConfirm) !== String(body.password)) {
      throw new AppError(422, 'password_mismatch', '两次输入的密码不一致');
    }
    const email = optionalString(body.email, '邮箱', 120).toLowerCase() || null;
    const phone = optionalString(body.phone, '手机号', 32) || null;
    if (!email && !phone) {
      // The design allows offline-test accounts, but a real account should bind a contact.
      // Keep the contact optional until the email/SMS provider is configured.
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError(422, 'invalid_email', '邮箱格式不正确');
    if (phone && !/^[0-9+\-() ]{5,32}$/.test(phone)) throw new AppError(422, 'invalid_phone', '手机号格式不正确');
    uniqueUserField('nickname', nickname);
    if (email) uniqueUserField('email', email);
    if (phone) uniqueUserField('phone', phone);

    let id;
    do { id = randomId('u_', 6); } while (db.prepare('SELECT 1 FROM users WHERE id=?').get(id));
    let handle = nickname.toLowerCase().replace(/[^a-z0-9_]+/g, '').slice(0, 20);
    if (handle.length < 3 || db.prepare('SELECT 1 FROM users WHERE handle=?').get(handle)) {
      do { handle = 'u_' + id.slice(2, 10); } while (db.prepare('SELECT 1 FROM users WHERE handle=?').get(handle));
    }
    const now = nowIso();
    const color = ['c1','c2','c3','c4','c5','c6','c7','c8','c9'][crypto.randomInt(9)];
    db.prepare(`INSERT INTO users(id, handle, nickname, email, phone, password_hash, avatar, color, bio, role_label, status,
        privacy_json, settings_json, titles_json, followers_base, following_base, works_base, joined_at, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      id, handle, nickname, email, phone, hashPassword(password), String(nickname).slice(0, 1), color,
      '', '读者', 'active', JSON.stringify({ show_favorites: true, show_following: true, hide_profile: false }),
      '{}', '[]', 0, 0, 0, now, now, now
    );
    const selfId = randomId('i_', 6);
    db.prepare(`INSERT INTO identities(id, owner_id, name, kind, bio, avatar, color, role_label, works_base, joined_at, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      selfId, id, nickname, 'self', '', String(nickname).slice(0, 1), color, '本尊', 0, now, now, now
    );
    startUserSession(ctx.req, ctx.res, id);
    recordUserLogin(ctx.req, { userId: id, account: nickname, success: true, reason: '注册后自动登录' });
    const user = db.prepare('SELECT * FROM users WHERE id=?').get(id);
    return sendJson(ctx.res, 201, { user: buildSnapshot(user).auth.user });
  });

  router.add('POST', '/api/auth/login', async (ctx) => {
    const body = await readJsonBody(ctx.req);
    const account = requireString(body.account, '账号', 1, 120);
    const password = requireString(body.password, '密码', 1, 128);
    let user = null;
    if (account.includes('@')) user = db.prepare('SELECT * FROM users WHERE lower(email)=lower(?) AND deleted_at IS NULL').get(account);
    else if (/^[+0-9][0-9+\-() ]{4,}$/.test(account)) user = db.prepare('SELECT * FROM users WHERE phone=? AND deleted_at IS NULL').get(account);
    if (!user) user = db.prepare('SELECT * FROM users WHERE (lower(nickname)=lower(?) OR lower(handle)=lower(?)) AND deleted_at IS NULL').get(account, account);
    if (!user || !verifyPassword(password, user.password_hash)) {
      recordUserLogin(ctx.req, { userId: user?.id, account, success: false, reason: '账号或密码错误' });
      throw new AppError(401, 'invalid_credentials', '账号或密码错误');
    }
    expireSanctionsForUser(user.id);
    user = db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
    if (user.status === 'banned' || user.status === 'deleted') {
      recordUserLogin(ctx.req, { userId: user.id, account, success: false, reason: '账号不可用' });
      throw new AppError(403, 'account_unavailable', '账号当前不可登录');
    }
    const now = nowIso();
    db.prepare('UPDATE users SET last_login_at=?, last_login_ip=?, updated_at=? WHERE id=?').run(now, clientIp(ctx.req), now, user.id);
    startUserSession(ctx.req, ctx.res, user.id);
    recordUserLogin(ctx.req, { userId: user.id, account, success: true, reason: null });
    const fresh = db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
    return sendJson(ctx.res, 200, { user: buildSnapshot(fresh).auth.user });
  });

  router.add('POST', '/api/auth/logout', async (ctx) => {
    const token = sessionToken(ctx.req, USER_COOKIE);
    clearUserSession(ctx.req, ctx.res, token);
    return sendJson(ctx.res, 200, { ok: true });
  });

  router.add('GET', '/api/auth/me', async (ctx) => {
    const user = currentUser(ctx.req);
    if (!user) return sendJson(ctx.res, 200, { user: null });
    return sendJson(ctx.res, 200, { user: buildSnapshot(user).auth.user });
  });

  router.add('POST', '/api/auth/password', async (ctx) => {
    const token = sessionToken(ctx.req, USER_COOKIE);
    const user = currentUser(ctx.req);
    if (!user) throw new AppError(401, 'unauthorized', '请先登录');
    const body = await readJsonBody(ctx.req);
    const currentPassword = requireString(body.currentPassword, '当前密码', 1, 128);
    const newPassword = requireString(body.newPassword, '新密码', 8, 128);
    if (body.confirmPassword != null && String(body.confirmPassword) !== String(newPassword)) {
      throw new AppError(422, 'password_mismatch', '两次输入的新密码不一致');
    }
    if (!verifyPassword(currentPassword, user.password_hash)) {
      throw new AppError(403, 'wrong_password', '当前密码不正确');
    }
    if (currentPassword === newPassword) throw new AppError(422, 'same_password', '新密码不能与当前密码相同');
    const now = nowIso();
    db.prepare('UPDATE users SET password_hash=?, updated_at=? WHERE id=?').run(hashPassword(newPassword), now, user.id);
    const currentHash = token ? hashToken(token) : null;
    if (currentHash) db.prepare('DELETE FROM user_sessions WHERE user_id=? AND token_hash<>?').run(user.id, currentHash);
    return sendJson(ctx.res, 200, { ok: true });
  });

  router.add('POST', '/api/admin/auth/login', async (ctx) => {
    const body = await readJsonBody(ctx.req);
    const username = requireString(body.username || body.account, '管理员账号', 1, 120);
    const password = requireString(body.password, '密码', 1, 128);
    const admin = db.prepare(`SELECT a.*, r.name AS role_name, r.level AS role_level, r.permissions_json AS role_permissions_json
      FROM admins a JOIN admin_roles r ON r.id=a.role_id
      WHERE (lower(a.username)=lower(?) OR lower(a.email)=lower(?)) AND a.status='active'`).get(username, username);
    if (!admin || !verifyPassword(password, admin.password_hash)) {
      recordAdminLogin(ctx.req, { adminId: admin?.id, username, success: false, reason: '账号或密码错误' });
      throw new AppError(401, 'invalid_admin_credentials', '管理员账号或密码错误');
    }
    const now = nowIso();
    db.prepare('UPDATE admins SET last_login_at=?, last_login_ip=? WHERE id=?').run(now, clientIp(ctx.req), admin.id);
    startAdminSession(ctx.req, ctx.res, admin.id);
    recordAdminLogin(ctx.req, { adminId: admin.id, username, success: true, reason: null });
    const fresh = db.prepare(`SELECT a.*, r.name AS role_name, r.level AS role_level, r.permissions_json AS role_permissions_json
      FROM admins a JOIN admin_roles r ON r.id=a.role_id WHERE a.id=?`).get(admin.id);
    return sendJson(ctx.res, 200, { admin: adminJson(fresh) });
  });

  router.add('POST', '/api/admin/auth/logout', async (ctx) => {
    const token = sessionToken(ctx.req, ADMIN_COOKIE);
    clearAdminSession(ctx.req, ctx.res, token);
    return sendJson(ctx.res, 200, { ok: true });
  });

  router.add('GET', '/api/admin/auth/me', async (ctx) => {
    const admin = currentAdmin(ctx.req);
    if (!admin) return sendJson(ctx.res, 200, { admin: null });
    return sendJson(ctx.res, 200, { admin: adminJson(admin) });
  });
}

module.exports = { register, adminJson };
