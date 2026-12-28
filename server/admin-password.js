'use strict';

// Usage: node admin-password.js <admin username> <new password>
const { db, nowIso } = require('./db');
const { hashPassword } = require('./auth');

const username = process.argv[2];
const password = process.argv[3];
if (!username || !password || password.length < 8) {
  console.error('用法：node admin-password.js <管理员账号> <至少8位的新密码>');
  process.exit(1);
}
const admin = db.prepare('SELECT id FROM admins WHERE username=?').get(username);
if (!admin) {
  console.error('找不到管理员：', username);
  process.exit(1);
}
db.prepare('UPDATE admins SET password_hash=?, updated_at=? WHERE id=?').run(hashPassword(password), nowIso(), admin.id);
console.log('管理员密码已更新：', username);
