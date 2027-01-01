import { defineEventHandler, getRouterParam } from 'h3'
import { dbOne, dbQuery } from '../../utils/db'
import { currentUser } from '../../utils/auth'
import { ARTICLE_SELECT, PUBLIC_ARTICLE_WHERE, decorateArticles } from '../../utils/articles'
import { apiError, parseJson } from '../../utils/http'
import { fmtDate } from '../../utils/format'

export default defineEventHandler(async (event) => {
  const id = String(getRouterParam(event, 'id') || '')
  const row = await dbOne<any>('SELECT * FROM users WHERE (id=? OR handle=?) AND deleted_at IS NULL LIMIT 1', [id, id])
  if (!row) throw apiError(404, '用户不存在', 'user_not_found')
  const viewer = await currentUser(event)
  const self = viewer?.id === row.id
  if (parseJson<any>(row.privacy_json, {}).hide_profile && !self) throw apiError(404, '用户不存在', 'user_not_found')
  const articleRows = await dbQuery<any>(`${ARTICLE_SELECT} WHERE ${PUBLIC_ARTICLE_WHERE} AND i.owner_id=? ORDER BY COALESCE(a.published_at,a.created_at) DESC`, [row.id])
  const articles = await decorateArticles(articleRows, viewer, { includeBody: false })
  const works = await dbOne<any>(`SELECT COUNT(DISTINCT a.id) AS n FROM articles a JOIN article_authors aa ON aa.article_id=a.id
    JOIN identities i ON i.id=aa.identity_id WHERE aa.status='accepted' AND a.deleted_at IS NULL AND a.status='published' AND a.quality_state<>'locked' AND i.owner_id=?`, [row.id])
  const followers = await dbOne<any>('SELECT COUNT(*) AS n FROM follows WHERE followee_id=?', [row.id])
  const following = await dbOne<any>('SELECT COUNT(*) AS n FROM follows WHERE follower_id=?', [row.id])
  const commentRows = await dbQuery<any>(`SELECT c.id, c.content, c.created_at, a.id AS article_id, a.title FROM comments c JOIN articles a ON a.id=c.scope_id
    WHERE c.scope_type='article' AND c.author_user_id=? AND c.status='visible' AND a.deleted_at IS NULL ORDER BY c.created_at DESC LIMIT 10`, [row.id])
  const activity: any[] = []
  for (const a of articleRows.slice(0, 12)) {
    activity.push({ time: a.created_at, type: 'submission', text: `投稿《${a.title}》`, link: `/manuscripts?id=${a.id}` })
    if (a.status === 'published' && a.published_at) activity.push({ time: a.published_at, type: 'publish', text: `《${a.title}》通过审核并发表`, link: `/articles/${a.id}` })
  }
  for (const c of commentRows) activity.push({ time: c.created_at, type: 'comment', text: `评论《${c.title}》`, textDetail: c.content.slice(0, 80), link: `/articles/${c.article_id}` })
  activity.sort((a, b) => String(b.time).localeCompare(String(a.time)))
  return {
    user: {
      id: row.id, name: row.nickname, handle: row.handle, avatar: row.avatar || String(row.nickname || '').slice(0, 1),
      color: row.color || 'c1', role: row.role_label || '读者', bio: row.bio || '', joined: fmtDate(row.joined_at),
      joinedAt: row.joined_at, status: row.status,
      ...(self ? { email: row.email || '', emailVerifiedAt: row.email_verified_at || null, privacy: parseJson(row.privacy_json, {}) } : {}),
      stats: { works: Number(works?.n) || 0, followers: Number(followers?.n) || 0, following: Number(following?.n) || 0, articles: articles.length }
    },
    articles, activity: activity.slice(0, 20), isSelf: self
  }
})
