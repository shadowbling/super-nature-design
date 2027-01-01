import { defineEventHandler } from 'h3'
import { dbQuery } from '../../utils/db'
import { fmtDateTime } from '../../utils/format'
import { parseJson } from '../../utils/http'

export default defineEventHandler(async () => {
  const rows = await dbQuery<any>(`SELECT p.*, i.name AS identity_name, i.kind AS identity_kind, i.avatar AS identity_avatar, i.color AS identity_color,
      i.owner_id AS identity_owner, u.nickname AS user_nickname, u.avatar AS user_avatar, u.color AS user_color
    FROM posts p LEFT JOIN identities i ON i.id=p.author_identity_id LEFT JOIN users u ON u.id=p.author_user_id
    WHERE p.deleted_at IS NULL AND p.status IN ('published','locked') ORDER BY p.pinned DESC, p.created_at DESC`)
  return {
    items: rows.map((p) => {
      const name = p.identity_name || p.user_nickname || '佚名'
      const isSelf = p.identity_kind === 'self'
      return {
        id: p.id, title: p.title, excerpt: p.excerpt || '',
        author: { id: isSelf ? p.identity_owner : p.author_identity_id, name, kind: isSelf ? 'self' : 'virtual', avatar: p.identity_avatar || p.user_avatar || name.slice(0, 1), color: p.identity_color || p.user_color || 'c1' },
        date: fmtDateTime(p.created_at), views: Number(p.view_count) || 0, likes: Number(p.like_count) || 0, comments: Number(p.comment_count) || 0,
        pinned: !!p.pinned, locked: !!p.locked, linked: p.linked_article_id || null, content: parseJson(p.body_json, [])
      }
    })
  }
})
