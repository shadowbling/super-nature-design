import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { dbOne, nowIso, randomId, tx } from '../../../utils/db'
import { apiError, oneOf } from '../../../utils/http'
import { requireUser } from '../../../utils/auth'
import { currentRule, qualityFor } from '../../../utils/domain'
import { isArticleOwner } from '../../../utils/articles'
import { notifyUser } from '../../../utils/notifications'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = String(getRouterParam(event, 'id') || '')
  const body = await readBody<any>(event)
  const type = oneOf(body?.type, ['up', 'down'] as const, '反应类型')
  const article = await dbOne<any>('SELECT * FROM articles WHERE id=? AND deleted_at IS NULL', [id])
  if (!article) throw apiError(404, '文章不存在', 'article_not_found')
  if (article.status !== 'published') throw apiError(422, '文章尚未发布，不能评分', 'not_published')
  if (await isArticleOwner(article.id, user.id)) throw apiError(422, '不能给自己的文章点赞或点踩', 'own_article')
  const rule = await currentRule()
  const result = await tx(async (conn) => {
    const [existingRows]: any = await conn.query('SELECT * FROM article_reactions WHERE article_id=? AND user_id=? FOR UPDATE', [article.id, user.id])
    const existing = existingRows?.[0] || null
    let me: 'up' | 'down' | null = null
    const now = nowIso()
    if (!existing) {
      await conn.execute('INSERT INTO article_reactions(article_id,user_id,type,valid,created_at,updated_at) VALUES(?,?,?,1,?,?)', [article.id, user.id, type, now, now])
      me = type
    } else if (existing.type === type) {
      await conn.execute('DELETE FROM article_reactions WHERE article_id=? AND user_id=?', [article.id, user.id])
    } else {
      await conn.execute('UPDATE article_reactions SET type=?, updated_at=? WHERE article_id=? AND user_id=?', [type, now, article.id, user.id])
      me = type
    }
    let up = Number(article.up_count) || 0
    let down = Number(article.down_count) || 0
    if (existing?.type === 'up') up--
    if (existing?.type === 'down') down--
    if (me === 'up') up++
    if (me === 'down') down++
    up = Math.max(0, up); down = Math.max(0, down)
    const q = qualityFor(up, down, rule, article.featured_override, article.manual_quality_state)
    await conn.execute('UPDATE articles SET up_count=?, down_count=?, score=?, quality_state=?, updated_at=? WHERE id=?', [up, down, q.score, q.state, now, article.id])
    if (q.state !== article.quality_state) {
      await conn.execute(`INSERT INTO quality_events(article_id, event_type, previous_state, new_state, score, votes, rule_version_id, created_at, meta_json)
        VALUES(?,?,?,?,?,?,?,?,?)`, [article.id, q.state, article.quality_state, q.state, q.score, q.votes, rule.id || null, now, JSON.stringify({ trigger: 'reaction' })])
    }
    return { me, up, down, score: q.score, votes: q.votes, quality: q.state, previousQuality: article.quality_state }
  })
  if (result.quality !== result.previousQuality) {
    const author = await dbOne<any>('SELECT i.owner_id FROM identities i WHERE i.id=?', [article.author_identity_id])
    if (author?.owner_id) {
      const labels: Record<string, [string, string, string]> = {
        featured: ['高分祝贺', `《${article.title}》评分达到 ${result.score.toFixed(1)}，已进入精品候选。`, 'info'],
        warning: ['评分预警', `《${article.title}》当前评分 ${result.score.toFixed(1)}，请查看评论并考虑修改。`, 'warn'],
        locked: ['锁定通知', `《${article.title}》评分 ${result.score.toFixed(1)}，已进入锁定状态，可在修改后重新送审。`, 'warn']
      }
      if (labels[result.quality]) {
        await notifyUser(author.owner_id, {
          kind: '系统', title: labels[result.quality][0], body: labels[result.quality][1], severity: labels[result.quality][2],
          link: `/manuscripts?id=${article.id}`, fromLabel: '系统'
        })
      }
    }
  }
  return result
})
