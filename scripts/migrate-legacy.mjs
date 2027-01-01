#!/usr/bin/env node
/**
 * Copy the legacy SQLite database into a fresh MySQL database and copy source files.
 * Usage: node scripts/migrate-legacy.mjs --sqlite <path> [--old-uploads <path>] [--reset]
 * The target schema is server/database/schema.sql. Existing target tables are refused
 * unless --reset is passed (for local development only).
 */
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import mysql from 'mysql2/promise'
import { loadDotEnv, mysqlConfig, uploadRoot, schemaPath } from './db-common.mjs'

loadDotEnv()
const args = process.argv.slice(2)
function arg(name) {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : null
}
const sqlitePath = arg('sqlite')
const oldUploads = arg('old-uploads')
const reset = args.includes('--reset')
if (!sqlitePath || !fs.existsSync(sqlitePath)) {
  console.error('Missing --sqlite <path>')
  process.exit(1)
}

const sqlite = new DatabaseSync(sqlitePath, { readOnly: true })
const conn = await mysql.createConnection({ ...mysqlConfig(), multipleStatements: true })

const [existing] = await conn.query("SELECT table_name AS n FROM information_schema.tables WHERE table_schema = DATABASE()")
if (existing.length && !reset) {
  console.error('Target database is not empty. Refusing to overwrite. Use --reset only for local development.')
  await conn.end(); sqlite.close(); process.exit(2)
}
if (reset) {
  console.log('Resetting target database tables...')
  await conn.query('SET FOREIGN_KEY_CHECKS = 0')
  for (const row of existing) await conn.query('DROP TABLE IF EXISTS ??', [row.n])
  await conn.query('SET FOREIGN_KEY_CHECKS = 1')
}
console.log('Applying MySQL schema...')
await conn.query(fs.readFileSync(schemaPath(), 'utf8'))

const [targetTables] = await conn.query("SELECT table_name AS n FROM information_schema.tables WHERE table_schema = DATABASE()")
const targetSet = new Set(targetTables.map(r => r.n))
const sqliteTables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()
const skip = new Set(['upload_sessions'])
let migrated = 0
const summary = []
await conn.query('SET FOREIGN_KEY_CHECKS = 0')
for (const { name } of sqliteTables) {
  if (!targetSet.has(name) || skip.has(name)) continue
  const cols = sqlite.prepare(`PRAGMA table_info("${name.replaceAll('"', '""')}")`).all().map(c => c.name)
  const rows = sqlite.prepare(`SELECT ${cols.map(c => `"${c.replaceAll('"', '""')}"`).join(',')} FROM "${name.replaceAll('"', '""')}"`).all()
  if (rows.length) {
    const placeholders = '(' + cols.map(() => '?').join(',') + ')'
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100)
      const sql = `INSERT INTO \`${name}\` (${cols.map(c => '`' + c.replaceAll('`', '``') + '`').join(',')}) VALUES ${chunk.map(() => placeholders).join(',')}`
      const values = chunk.flatMap(row => cols.map(c => row[c] === undefined ? null : row[c]))
      await conn.query(sql, values)
    }
  }
  summary.push({ table: name, source: rows.length })
  migrated += rows.length
}
await conn.query('SET FOREIGN_KEY_CHECKS = 1')
if (oldUploads && fs.existsSync(oldUploads)) {
  const dest = uploadRoot()
  fs.mkdirSync(dest, { recursive: true })
  fs.cpSync(oldUploads, dest, { recursive: true })
  console.log(`Copied uploads from ${oldUploads} to ${dest}`)
}
const mismatches = []
for (const table of sqliteTables) {
  if (!targetSet.has(table.name) || skip.has(table.name)) continue
  const src = sqlite.prepare(`SELECT COUNT(*) AS n FROM "${table.name.replaceAll('"', '""')}"`).get()
  const [dstRows] = await conn.query('SELECT COUNT(*) AS n FROM ??', [table.name])
  if (Number(src.n) !== Number(dstRows[0].n)) mismatches.push(`${table.name}: sqlite=${src.n} mysql=${dstRows[0].n}`)
}
await conn.end(); sqlite.close()
console.log(`Migrated ${migrated} rows across ${summary.length} tables.`)
if (mismatches.length) { console.error('Row count mismatches:', mismatches); process.exit(1) }
console.log('MIGRATION_OK')
