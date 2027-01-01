import mysql, { type Pool, type PoolConnection, type ResultSetHeader } from 'mysql2/promise'
import { randomBytes } from 'node:crypto'

let pool: Pool | null = null

function envNumber(name: string, fallback: number) {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value > 0 ? value : fallback
}

export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.SN_MYSQL_HOST || '127.0.0.1',
      port: envNumber('SN_MYSQL_PORT', 3306),
      user: process.env.SN_MYSQL_USER || 'sn_dev',
      password: process.env.SN_MYSQL_PASSWORD || '',
      database: process.env.SN_MYSQL_DATABASE || 'supernature',
      charset: 'utf8mb4',
      waitForConnections: true,
      connectionLimit: envNumber('SN_MYSQL_POOL', 12),
      queueLimit: 0,
      dateStrings: true,
      supportBigNumbers: true,
      bigNumberStrings: false,
      // MySQL 8.4 defaults to caching_sha2_password. The database runs on
      // loopback in production; allowing the RSA key exchange avoids TLS
      // setup for the local connection. Use TLS for remote databases.
      allowPublicKeyRetrieval: true
    })
  }
  return pool
}

export async function dbQuery<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const [rows] = await getPool().query(sql, params)
  return rows as T[]
}

export async function dbOne<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const rows = await dbQuery<T>(sql, params)
  return (rows[0] as T | undefined) || null
}

export async function dbRun(sql: string, params: any[] = []): Promise<ResultSetHeader> {
  const [result] = await getPool().execute(sql, params as any)
  return result as ResultSetHeader
}

export async function tx<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await getPool().getConnection()
  try {
    await conn.beginTransaction()
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (error) {
    try { await conn.rollback() } catch {}
    throw error
  } finally {
    conn.release()
  }
}

export function nowIso() {
  return new Date().toISOString()
}

export function randomId(prefix = '', bytes = 6) {
  return prefix + randomBytes(bytes).toString('base64url').replace(/[-_]/g, 'x')
}

export function localDateString(date = new Date()) {
  return new Date(date.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10)
}

export function dbNow() {
  return nowIso()
}
