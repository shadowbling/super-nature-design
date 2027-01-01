#!/usr/bin/env node
/**
 * Apply the MySQL schema to an empty database.
 * Usage: node scripts/db-schema.mjs
 * For migrating an existing SQLite site use scripts/migrate-legacy.mjs instead.
 */
import fs from 'node:fs'
import mysql from 'mysql2/promise'
import { loadDotEnv, mysqlConfig, schemaPath } from './db-common.mjs'

loadDotEnv()
const conn = await mysql.createConnection({ ...mysqlConfig(), multipleStatements: true })
try {
  const [existing] = await conn.query("SELECT table_name AS n FROM information_schema.tables WHERE table_schema = DATABASE()")
  if (existing.length) {
    console.error(`Target database already has ${existing.length} tables. Refusing to modify it.`)
    process.exitCode = 2
  } else {
    await conn.query(fs.readFileSync(schemaPath(), 'utf8'))
    const [tables] = await conn.query("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE()")
    console.log(`Schema applied: ${tables[0].n} tables created.`)
  }
} finally {
  await conn.end()
}
