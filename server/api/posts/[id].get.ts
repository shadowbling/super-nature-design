import { defineEventHandler, getRouterParam } from 'h3'
import { dbQuery, dbOne } from '../../utils/db'
import { currentUser } from '../../utils/auth'
import { apiError, parseJson } from '../../utils/http'
import { fmtDateTime, relativeTime } from '../../utils/format'

export default defineEventHandler(async (event) => {
  const id = String(getRouterParam(event, 'id') || '')
  const p = await dbOne<any>(`SELECT p.*, i.name AS identity_name, i.kind AS identity_kind, i.avatar AS identity_avatar, i.color AS identity_color,
      i.owner_id AS identity_owner, u.nickname AS user_nickname, u.avatar AS user_avatar, u.color AS user_color
    FROM posts p LEFT JOIN identities i ON i.id=p.author_identity_id LEFT JOIN users u ON u.id=p.author_user_id
    WHERE p.id=? AND p.deleted_at IS NULL AND p.status IN ('published','locked') LIMIT 1`, [id])
  if (!p) throw apiError(404, '帖子不存在', 'post_not_found')
  const viewer = await currentUser(event)
  const ownedIdentityIds = viewer ? new Set((await dbQuery<any>('SELECT id FROM identities WHERE owner_id=?', [viewer.id])).map((i) => i.id)) : new Set<string>()
  const commentRows = await dbQuery<any>(`SELECT c.*, i.name AS identity_name, i.avatar AS identity_avatar, i.color AS identity_color, u.nickname AS user_nickname
    FROM comments c LEFT JOIN identities i ON i.id=c.author_identity_id LEFT JOIN users u ON u.id=c.author_user_id
    WHERE c.scope_type='post' AND c.scope_id=? AND c.status IN ('visible','folded') ORDER BY c.created_at ASC`, [p.id])
  const mapComment = (c: any, replies: any[] = []) => ({
    id: c.id, name: c.identity_name || c.author_name_snapshot || c.user_nickname || '佚名',
    avatar: c.identity_avatar || c.user_nickname?.slice(0, 1) || '访', color: c.identity_color || 'c1',
    time: relativeTime(c.created_at), text: c.content, content: c.content,
    likes: Number(c.like_count) || 0, dislikes: Number(c.dislike_count) || 0,
    canDelete: !!viewer && (c.author_user_id === viewer.id || ownedIdentityIds.has(c.author_identity_id)), replies
  })
  const byParent = new Map<string, any[]>()
  for (const c of commentRows) {
    const key = c.parent_id || ''
    if (!byParent.has(key)) byParent.set(key, [])
    byParent.get(key)!.push(c)
  }
  const comments = (byParent.get('') || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map((c) => mapComment(c, (byParent.get(c.id) || []).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).map((r) => mapComment(r))))
  const name = p.identity_name || p.user_nickname || '佚名'
  return {
    post: {
      id: p.id, title: p.title, excerpt: p.excerpt || '', content: parseJson(p.body_json, []),
      author: { id: p.identity_kind === 'self' ? p.identity_owner : p.author_identity_id, name, kind: p.identity_kind === 'self' ? 'self' : 'virtual', avatar: p.identity_avatar || p.user_avatar || name.slice(0, 1), color: p.identity_color || p.user_color || 'c1' },
      date: fmtDateTime(p.created_at), views: Number(p.view_count) || 0, likes: Number(p.like_count) || 0, comments: Number(p.comment_count) || 0,
      pinned: !!p.pinned, locked: !!p.locked, linked: p.linked_article_id || null
    },
    comments, viewer: !!viewer
  }
})
