import { defineEventHandler } from 'h3'
import { dbRun } from '../../utils/db'
import { requireUser } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const result = await dbRun('DELETE FROM read_history WHERE user_id=?', [user.id])
  return { ok: true, removed: result.affectedRows || 0 }
})
