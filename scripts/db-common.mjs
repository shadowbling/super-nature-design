import fs from 'node:fs'
import path from 'node:path'

export function loadDotEnv(file = '.env') {
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const at = trimmed.indexOf('=')
    if (at < 1) continue
    const key = trimmed.slice(0, at).trim()
    let value = trimmed.slice(at + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
    if (process.env[key] === undefined) process.env[key] = value
  }
}

export function mysqlConfig(overrides = {}) {
  return {
    host: process.env.SN_MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.SN_MYSQL_PORT || 3307),
    user: process.env.SN_MYSQL_USER || 'sn_dev',
    password: process.env.SN_MYSQL_PASSWORD || '',
    database: process.env.SN_MYSQL_DATABASE || 'supernature',
    charset: 'utf8mb4',
    dateStrings: true,
    allowPublicKeyRetrieval: true,
    ...overrides
  }
}

export function uploadRoot() {
  return process.env.SN_UPLOAD_DIR || path.resolve('.data', 'uploads')
}

export function schemaPath() {
  return path.resolve('server/database/schema.sql')
}
