import { defineEventHandler, readBody } from 'h3'
import { dbOne, nowIso, randomId, tx } from '../../utils/db'
import { apiError, parseJson, requireString } from '../../utils/http'
import { recordUserLogin, startUserSession, userDto } from '../../utils/auth'
import { checkCode, consumeCode, requireValidEmail } from '../../utils/verification'

export default defineEventHandler(async (event) => {
  const body = await readBody<any>(event)
  const email = requireValidEmail(requireString(body?.email, '邮箱', 1, 120))
  const code = requireString(body?.code, '邮箱验证码', 1, 12)
  const record = await checkCode({ purpose: 'register', email, code })
  const payload = parseJson<any>(record.payload_json, {})
  const nickname = requireString(payload.nickname, '昵称', 2, 24)
  const phone = payload.phone ? String(payload.phone).slice(0, 32) : null
  if (!payload.passwordHash) throw apiError(422, '注册信息已失效，请重新获取验证码', 'code_invalid')
  const exists = await dbOne<any>('SELECT id FROM users WHERE LOWER(email)=LOWER(?) OR LOWER(nickname)=LOWER(?) LIMIT 1', [email, nickname])
  if (exists) { await consumeCode(record); throw apiError(409, '昵称或邮箱已被使用', 'field_taken') }
  await consumeCode(record)
  let id = randomId('u_', 6)
  while (await dbOne<any>('SELECT 1 AS ok FROM users WHERE id=? LIMIT 1', [id])) id = randomId('u_', 6)
  let handle = nickname.toLowerCase().replace(/[^a-z0-9_]+/g, '').slice(0, 20)
  if (handle.length < 3 || await dbOne<any>('SELECT 1 AS ok FROM users WHERE handle=? LIMIT 1', [handle])) {
    do { handle = 'u_' + id.slice(2, 10) } while (await dbOne<any>('SELECT 1 AS ok FROM users WHERE handle=? LIMIT 1', [handle]))
  }
  const now = nowIso()
  const styles = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']
  const color = styles[Math.floor(Math.random() * styles.length)]
  await tx(async (conn) => {
    await conn.execute(`INSERT INTO users(id, handle, nickname, email, phone, password_hash, avatar, color, bio, role_label, status,
        email_verified_at, privacy_json, settings_json, titles_json, followers_base, following_base, works_base, joined_at, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0,0,?,?,?)`, [
      id, handle, nickname, email, phone, payload.passwordHash, nickname.slice(0, 1), color, '', '读者', 'active',
      now, JSON.stringify({ show_favorites: true, show_following: true, hide_profile: false }), '{}', '[]', now, now, now
    ])
    const selfId = randomId('i_', 6)
    await conn.execute(`INSERT INTO identities(id, owner_id, name, kind, bio, avatar, color, role_label, works_base, joined_at, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?,0,?,?,?)`, [selfId, id, nickname, 'self', '', nickname.slice(0, 1), color, '本尊', now, now, now])
  })
  await startUserSession(event, id)
  await recordUserLogin(event, { userId: id, account: nickname, success: true, reason: '注册并完成邮箱验证' })
  const user = await dbOne<any>('SELECT * FROM users WHERE id=?', [id])
  return { user: userDto(user, true) }
})
