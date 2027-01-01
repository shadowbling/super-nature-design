import { defineEventHandler, readBody } from 'h3'
import { dbOne, dbRun, nowIso, randomId } from '../../utils/db'
import { requireUser } from '../../utils/auth'
import { apiError, optionalString, requireString } from '../../utils/http'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<any>(event)
  const name = requireString(body?.name, '身份名称', 2, 24)
  const bio = optionalString(body?.bio, '身份简介', 500)
  const existing = await dbOne<any>('SELECT id FROM identities WHERE owner_id=? AND name=? AND deleted_at IS NULL LIMIT 1', [user.id, name])
  if (existing) throw apiError(409, '你已经拥有同名的身份', 'identity_exists')
  const id = randomId('i_', 6)
  const now = nowIso()
  const colors = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']
  await dbRun(`INSERT INTO identities(id, owner_id, name, kind, bio, avatar, color, role_label, works_base, joined_at, created_at, updated_at)
    VALUES(?,?,?,?,?,?,?,?,0,?,?,?)`, [id, user.id, name, 'virtual', bio, name.slice(0, 1), colors[Math.floor(Math.random() * colors.length)], '虚拟身份', now, now, now])
  return { identity: { id, name, kind: 'virtual', role: '虚拟身份', desc: bio, avatar: name.slice(0, 1), color: colors[0], works: 0, since: now.slice(0, 10) } }
})
