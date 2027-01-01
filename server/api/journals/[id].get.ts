import { defineEventHandler, getRouterParam } from 'h3'
import { dbOne, dbQuery } from '../../utils/db'
import { currentUser } from '../../utils/auth'
import { ARTICLE_SELECT, PUBLIC_ARTICLE_WHERE, decorateArticles } from '../../utils/articles'
import { apiError } from '../../utils/http'
import { fmtDate } from '../../utils/format'

export default defineEventHandler(async (event) => {
  const id = String(getRouterParam(event, 'id') || '')
  const j = await dbOne<any>(`SELECT j.*, i.name AS editor_name, (SELECT COUNT(*) FROM journal_submissions js WHERE js.journal_id=j.id) AS submissions
    FROM journals j LEFT JOIN identities i ON i.id=j.editor_identity_id WHERE j.id=? AND j.deleted_at IS NULL`, [id])
  if (!j) throw apiError(404, '季刊不存在', 'journal_not_found')
  const viewer = await currentUser(event)
  const rows = await dbQuery<any>(`${ARTICLE_SELECT} JOIN journal_articles jx ON jx.article_id=a.id
    WHERE jx.journal_id=? AND ${PUBLIC_ARTICLE_WHERE} ORDER BY jx.position ASC`, [j.id])
  const articles = await decorateArticles(rows, viewer, { includeBody: false })
  return {
    journal: {
      id: j.id, issue: j.issue_no, season: j.season, theme: j.theme, en: j.en || '', status: j.status,
      date: fmtDate(j.published_at || j.created_at), pages: Number(j.pages) || 0, editor: j.editor_name || '',
      intro: j.intro || '', editorNote: j.editor_note || '', cfpText: j.cfp_text || '',
      deadline: fmtDate(j.submission_deadline), expectedPublishAt: fmtDate(j.expected_publish_at),
      colors: JSON.parse(j.cover_colors_json || '["#274136","#101a14"]'), submissions: Number(j.submissions) || 0
    },
    articles
  }
})
