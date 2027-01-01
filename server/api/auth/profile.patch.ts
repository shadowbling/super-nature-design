import { defineEventHandler, readBody } from 'h3'
import { dbOne, dbRun, nowIso } from '../../utils/db'
import { apiError, optionalString, requireString } from '../../utils/http'
import { requireUser, userDto } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<any>(event)
  const nickname = body?.nickname != null ? requireString(body.nickname, '昵称', 2, 24) : user.nickname
  const bio = body?.bio != null ? optionalString(body.bio, '简介', 1000) : user.bio
  const avatar = body?.avatar != null ? optionalString(body.avatar, '头像', 8) : user.avatar
  if (nickname !== user.nickname) {
    const exists = await dbOne<any>('SELECT id FROM users WHERE LOWER(nickname)=LOWER(?) AND id<>? LIMIT 1', [nickname, user.id])
    if (exists) throw apiError(409, '昵称已被使用', 'field_taken')
  }
  await dbRun('UPDATE users SET nickname=?, bio=?, avatar=?, updated_at=? WHERE id=?', [nickname, bio, avatar || '', nowIso(), user.id])
  const fresh = await dbOne<any>('SELECT * FROM users WHERE id=?', [user.id])
  return { user: userDto(fresh, true) }
})
