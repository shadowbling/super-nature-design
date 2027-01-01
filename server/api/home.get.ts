import { defineEventHandler } from 'h3'
import { dbOne, dbQuery } from '../utils/db'
import { currentUser } from '../utils/auth'
import { currentRule, scoringDto } from '../utils/domain'
import { listPublicArticles, parseArticleFilters } from '../utils/articles'
import { ZONES } from '../utils/config'
import { fmtDate } from '../utils/format'

export default defineEventHandler(async (event) => {
  const viewer = await currentUser(event)
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString()
  const publicWhere = `a.deleted_at IS NULL AND a.status='published' AND a.quality_state <> 'locked'`
  const stats = await dbOne<any>(`SELECT COUNT(*) AS articles, COALESCE(SUM(a.views),0) AS total_reads FROM articles a WHERE ${publicWhere}`)
  const authors = await dbOne<any>(`SELECT COUNT(DISTINCT i.owner_id) AS n FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE ${publicWhere}`)
  const journalCount = await dbOne<any>(`SELECT COUNT(*) AS n FROM journals WHERE deleted_at IS NULL AND status IN ('published','archived')`)
  const zoneRows = await dbQuery<any>(`SELECT a.zone, COUNT(*) AS count,
      SUM(CASE WHEN COALESCE(a.published_at,a.created_at) >= ? THEN 1 ELSE 0 END) AS week
    FROM articles a WHERE ${publicWhere} GROUP BY a.zone`, [weekAgo])
  const zoneCounts = new Map(zoneRows.map((r) => [r.zone, { count: Number(r.count) || 0, week: Number(r.week) || 0 }]))
  const zones = ZONES.map((z) => ({ ...z, ...(zoneCounts.get(z.key) || { count: 0, week: 0 }) }))

  const recommended = (await listPublicArticles(parseArticleFilters({ sort: 'score', limit: 6 }), viewer)).items
  const latest = (await listPublicArticles(parseArticleFilters({ sort: 'date', limit: 5 }), viewer)).items
  const hotTags = await dbQuery<any>(`SELECT t.name, COUNT(*) AS n FROM article_tags at JOIN tags t ON t.id=at.tag_id
    JOIN articles a ON a.id=at.article_id WHERE ${publicWhere} GROUP BY t.name ORDER BY n DESC, t.name ASC LIMIT 8`)

  const journalRows = await dbQuery<any>(`SELECT j.*, i.name AS editor_name,
      (SELECT COUNT(*) FROM journal_articles ja JOIN articles a ON a.id=ja.article_id WHERE ja.journal_id=j.id AND a.deleted_at IS NULL AND a.status='published' AND a.quality_state<>'locked') AS article_count
    FROM journals j LEFT JOIN identities i ON i.id=j.editor_identity_id
    WHERE j.deleted_at IS NULL AND j.status IN ('published','archived') ORDER BY COALESCE(j.published_at,j.created_at) DESC LIMIT 6`)
  const journals = journalRows.map((j) => ({
    id: j.id, issue: j.issue_no, season: j.season, theme: j.theme, en: j.en || '', date: fmtDate(j.published_at || j.created_at),
    pages: Number(j.pages) || 0, editor: j.editor_name || '', intro: j.intro || '', colors: JSON.parse(j.cover_colors_json || '["#274136","#101a14"]'),
    articleCount: Number(j.article_count) || 0
  }))
  const cfp = await dbOne<any>(`SELECT j.*, i.name AS editor_name,
      (SELECT COUNT(*) FROM journal_submissions js WHERE js.journal_id=j.id) AS actual_submissions
    FROM journals j LEFT JOIN identities i ON i.id=j.editor_identity_id
    WHERE j.deleted_at IS NULL AND j.status='cfp' ORDER BY j.sort_order DESC, j.created_at DESC LIMIT 1`)
  let currentCall: any = null
  if (cfp) {
    const deadline = cfp.submission_deadline
    const daysLeft = deadline ? Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000) : null
    currentCall = {
      id: cfp.id, issue: cfp.issue_no, season: cfp.season, theme: cfp.theme,
      deadline: fmtDate(deadline), daysLeft, status: deadline && new Date(deadline) < new Date() ? '已结束' : '征稿中',
      submitted: Number(cfp.actual_submissions) || 0, editor: cfp.editor_name || '', en: cfp.en || 'CALL FOR PAPERS',
      colors: JSON.parse(cfp.cover_colors_json || '["#3b3420","#141008"]'), intro: cfp.intro || '', cfpText: cfp.cfp_text || ''
    }
  }
  const rule = await currentRule()
  return {
    stats: {
      articles: Number(stats?.articles) || 0,
      reads: Number(stats?.total_reads) || 0,
      authors: Number(authors?.n) || 0,
      journals: Number(journalCount?.n) || 0
    },
    zones, recommended, latest, hotTags: hotTags.map((t) => ({ name: t.name, count: Number(t.n) || 0 })),
    journals, currentCall, scoring: scoringDto(rule),
    generatedAt: new Date().toISOString()
  }
})
