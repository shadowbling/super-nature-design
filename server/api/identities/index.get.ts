import { defineEventHandler } from 'h3'
import { dbQuery } from '../../utils/db'
import { requireUser } from '../../utils/auth'
import { fmtDate } from '../../utils/format'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const rows = await dbQuery<any>(`SELECT i.*,
      (SELECT COUNT(*) FROM article_authors aa JOIN articles a ON a.id=aa.article_id WHERE aa.identity_id=i.id AND aa.status='accepted' AND a.deleted_at IS NULL AND a.status='published' AND a.quality_state<>'locked') AS works
    FROM identities i WHERE i.owner_id=? AND i.deleted_at IS NULL ORDER BY CASE i.kind WHEN 'self' THEN 0 ELSE 1 END, i.joined_at ASC`, [user.id])
  return {
    items: rows.map((i) => ({
      id: i.id, name: i.name, kind: i.kind, role: i.kind === 'self' ? '本尊' : '虚拟身份', desc: i.bio || '',
      works: Number(i.works) || 0, since: fmtDate(i.joined_at), joinedAt: i.joined_at, color: i.color || 'c1',
      avatar: i.avatar || i.name.slice(0, 1), frozenAt: i.frozen_at || null
    }))
  }
})
