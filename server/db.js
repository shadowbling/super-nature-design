'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const SERVER_DIR = __dirname;
// In the repo the API lives in <project>/server; when deployed as a standalone backend project
// the files sit directly in the project root. Put runtime data next to the project in both layouts.
const ROOT_DIR = path.basename(SERVER_DIR) === 'server' ? path.resolve(SERVER_DIR, '..') : SERVER_DIR;
const DB_PATH = process.env.SN_DB_PATH || path.join(ROOT_DIR, 'var', 'supernature.db');
const SCHEMA_PATH = path.join(SERVER_DIR, 'schema.sql');

let sqlite;
try {
  sqlite = require('node:sqlite');
} catch (error) {
  throw new Error('当前 Node 不支持 node:sqlite。请使用 Node.js 22.5+，或使用 --experimental-sqlite 启动。原始错误：' + error.message);
}
const { DatabaseSync } = sqlite;

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));

// Additive schema changes for databases created before the column existed.
function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
ensureColumn('articles', 'manual_quality_state', 'TEXT');
ensureColumn('article_references', 'target_version_no', 'INTEGER');
// Existing citations had no version recorded; lock them to the target's latest
// available revision when this migration first runs.
db.exec(`UPDATE article_references
  SET target_version_no = COALESCE((SELECT MAX(version_no) FROM article_revisions WHERE article_id = article_references.target_article_id), 1)
  WHERE target_version_no IS NULL AND target_article_id IS NOT NULL`);

function nowIso() { return new Date().toISOString(); }
function todayIso() { return nowIso().slice(0, 10); }

function randomId(prefix, bytes = 6) {
  return prefix + crypto.randomBytes(bytes).toString('base64url').replace(/[-_]/g, 'x');
}

function articleNumber(zone, date, existsFn) {
  const day = String(date || todayIso()).replaceAll('-', '').slice(0, 8);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 100; attempt++) {
    const bytes = crypto.randomBytes(4);
    let code = '';
    for (let i = 0; i < 4; i++) code += alphabet[bytes[i] % alphabet.length];
    const no = `SN-${zone}-${day}-${code}`;
    if (!existsFn || !existsFn(no)) return no;
  }
  throw new Error('无法生成唯一文章编号');
}

function prepare(sql) { return db.prepare(sql); }
function get(sql, ...params) { return db.prepare(sql).get(...params); }
function all(sql, ...params) { return db.prepare(sql).all(...params); }
function run(sql, ...params) { return db.prepare(sql).run(...params); }

function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    throw error;
  }
}

function setSetting(key, value) {
  const now = nowIso();
  db.prepare(`INSERT INTO settings(key,value,updated_at) VALUES(?,?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`).run(key, JSON.stringify(value), now);
}
function getSetting(key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key=?').get(key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return fallback; }
}

const SCHEMA_VERSION = 1;
const applied = db.prepare('SELECT version FROM schema_migrations WHERE version=?').get(SCHEMA_VERSION);
if (!applied) {
  db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES(?, ?)').run(SCHEMA_VERSION, nowIso());
}

module.exports = {
  db, DB_PATH, ROOT_DIR, SERVER_DIR,
  nowIso, todayIso, randomId, articleNumber,
  prepare, get, all, run, transaction,
  setSetting, getSetting
};
