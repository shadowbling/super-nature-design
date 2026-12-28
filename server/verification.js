'use strict';

const crypto = require('node:crypto');
const { db, nowIso } = require('./db');
const { AppError } = require('./http');
const { hashPassword, verifyPassword } = require('./auth');
const email = require('./email');

const CODE_TTL_MINUTES = 10;
const RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const IP_HOURLY_LIMIT = 30;
const PURPOSES = new Set(['register', 'verify_email', 'reset_password']);

function normalizeEmail(value) {
  return String(value == null ? '' : value).trim().toLowerCase();
}

function isValidEmail(value) {
  const v = normalizeEmail(value);
  return v.length >= 3 && v.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

function requireValidEmail(value) {
  const normalized = normalizeEmail(value);
  if (!isValidEmail(normalized)) throw new AppError(422, 'invalid_email', '邮箱格式不正确');
  return normalized;
}

function issueCode({ purpose, email: rawEmail, userId = null, payload = {}, ip = null }) {
  if (!PURPOSES.has(purpose)) throw new Error('invalid verification purpose');
  const target = requireValidEmail(rawEmail);
  const nowMs = Date.now();
  const now = nowIso();
  const latest = db.prepare('SELECT created_at FROM email_verification_codes WHERE purpose=? AND email=? ORDER BY id DESC LIMIT 1').get(purpose, target);
  if (latest) {
    const waitMs = RESEND_SECONDS * 1000 - (nowMs - Date.parse(latest.created_at));
    if (waitMs > 0) {
      throw new AppError(429, 'code_too_soon', `验证码发送过于频繁，请 ${Math.ceil(waitMs / 1000)} 秒后再试`, { retryAfter: Math.ceil(waitMs / 1000) });
    }
  }
  if (ip) {
    const since = new Date(nowMs - 3600 * 1000).toISOString();
    const count = db.prepare('SELECT COUNT(*) AS n FROM email_verification_codes WHERE ip=? AND created_at>?').get(ip, since).n;
    if (count >= IP_HOURLY_LIMIT) throw new AppError(429, 'code_rate_limited', '请求过于频繁，请稍后再试');
  }
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const codeHash = hashPassword(code);
  const expiresAt = new Date(nowMs + CODE_TTL_MINUTES * 60 * 1000).toISOString();
  db.prepare("UPDATE email_verification_codes SET invalidated_at=?, payload_json='{}' WHERE purpose=? AND email=? AND consumed_at IS NULL AND invalidated_at IS NULL").run(now, purpose, target);
  const info = db.prepare(`INSERT INTO email_verification_codes(purpose, email, user_id, code_hash, payload_json, ip, created_at, expires_at)
    VALUES(?,?,?,?,?,?,?,?)`).run(purpose, target, userId, codeHash, JSON.stringify(payload || {}), ip || null, now, expiresAt);
  return { id: Number(info.lastInsertRowid), code, email: target, expiresAt, ttlMinutes: CODE_TTL_MINUTES, resendAfterSeconds: RESEND_SECONDS };
}

function activeCode(purpose, rawEmail) {
  const target = normalizeEmail(rawEmail);
  return db.prepare(`SELECT * FROM email_verification_codes
    WHERE purpose=? AND email=? AND consumed_at IS NULL AND invalidated_at IS NULL
    ORDER BY id DESC LIMIT 1`).get(purpose, target);
}

function checkCode({ purpose, email: rawEmail, code }) {
  const target = normalizeEmail(rawEmail);
  const now = nowIso();
  const row = activeCode(purpose, target);
  if (!row) throw new AppError(422, 'code_invalid', '验证码无效或已过期，请重新获取');
  if (row.expires_at <= now) {
    db.prepare("UPDATE email_verification_codes SET invalidated_at=?, payload_json='{}' WHERE id=? AND invalidated_at IS NULL").run(now, row.id);
    throw new AppError(422, 'code_expired', '验证码已过期，请重新获取');
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    db.prepare("UPDATE email_verification_codes SET invalidated_at=?, payload_json='{}' WHERE id=? AND invalidated_at IS NULL").run(now, row.id);
    throw new AppError(429, 'code_attempts_exceeded', '验证码错误次数过多，请重新获取');
  }
  const input = String(code == null ? '' : code).trim();
  if (!/^[0-9]{6}$/.test(input) || !verifyPassword(input, row.code_hash)) {
    const attempts = row.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      db.prepare("UPDATE email_verification_codes SET attempts=?, invalidated_at=?, payload_json='{}' WHERE id=?").run(attempts, now, row.id);
      throw new AppError(429, 'code_attempts_exceeded', '验证码错误次数过多，请重新获取');
    }
    db.prepare('UPDATE email_verification_codes SET attempts=? WHERE id=?').run(attempts, row.id);
    throw new AppError(422, 'code_invalid', '验证码不正确', { attemptsLeft: MAX_ATTEMPTS - attempts });
  }
  return row;
}

function consumeCode(row) {
  const result = db.prepare("UPDATE email_verification_codes SET consumed_at=?, payload_json='{}' WHERE id=? AND consumed_at IS NULL AND invalidated_at IS NULL").run(nowIso(), row.id);
  if (!result.changes) throw new AppError(422, 'code_invalid', '验证码已失效，请重新获取');
}

function invalidateCode(id) {
  try { db.prepare("UPDATE email_verification_codes SET invalidated_at=?, payload_json='{}' WHERE id=? AND consumed_at IS NULL AND invalidated_at IS NULL").run(nowIso(), id); } catch {}
}

function cleanupExpiredCodes() {
  const old = new Date(Date.now() - 7 * 86400 * 1000).toISOString();
  db.prepare('DELETE FROM email_verification_codes WHERE created_at < ?').run(old);
}

async function sendVerificationCodeEmail({ email: rawEmail, code, purposeLabel, subject }) {
  const target = normalizeEmail(rawEmail);
  const config = email.readConfig();
  if (!config || !config.templates || !config.templates.verification) {
    throw new AppError(503, 'email_template_not_configured', '邮件验证码模板尚未配置');
  }
  return email.sendTemplateEmail({
    to: target,
    subject: subject || `Super Nature ${purposeLabel}验证码`,
    templateId: config.templates.verification,
    templateData: { code: String(code), purpose: purposeLabel, minutes: String(CODE_TTL_MINUTES) },
    triggerType: 1
  });
}

module.exports = {
  CODE_TTL_MINUTES, RESEND_SECONDS, MAX_ATTEMPTS,
  normalizeEmail, isValidEmail, requireValidEmail,
  issueCode, checkCode, consumeCode, invalidateCode, cleanupExpiredCodes,
  sendVerificationCodeEmail
};
