import { defineEventHandler } from 'h3'
import { dbQuery } from '../../utils/db'
import { fmtDate } from '../../utils/format'

export default defineEventHandler(async () => {
  const rows = await dbQuery<any>(`SELECT j.*, i.name AS editor_name,
      (SELECT COUNT(*) FROM journal_articles ja JOIN articles a ON a.id=ja.article_id WHERE ja.journal_id=j.id AND a.deleted_at IS NULL AND a.status='published' AND a.quality_state<>'locked') AS article_count
    FROM journals j LEFT JOIN identities i ON i.id=j.editor_identity_id WHERE j.deleted_at IS NULL
    ORDER BY FIELD(j.status,'cfp','published','archived','editing') , j.sort_order DESC, COALESCE(j.published_at,j.created_at) DESC`)
  return {
    items: rows.map((j) => ({
      id: j.id, issue: j.issue_no, season: j.season, theme: j.theme, en: j.en || '', status: j.status,
      date: fmtDate(j.published_at || j.created_at), pages: Number(j.pages) || 0, editor: j.editor_name || '',
      intro: j.intro || '', editorNote: j.editor_note || '', cfpText: j.cfp_text || '',
      deadline: fmtDate(j.submission_deadline), expectedPublishAt: fmtDate(j.expected_publish_at),
      colors: JSON.parse(j.cover_colors_json || '["#274136","#101a14"]'), articleCount: Number(j.article_count) || 0
    }))
  }
})
