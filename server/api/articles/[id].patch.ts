import { defineEventHandler, getRouterParam, readBody } from 'h3'
import { dbOne, dbQuery, nowIso, randomId, tx } from '../../utils/db'
import { apiError, bool, normalizeBody, normalizeTags, optionalString, optionalUrl, requireString, oneOf } from '../../utils/http'
import { requireWriter } from '../../utils/auth'
import { ZONE_KEYS } from '../../utils/config'
import { attachTags, bodyFallbackForFile, decorateArticles, getArticleRow, insertReference, insertRevision, isArticleOwner, resolveTargetArticle } from '../../utils/articles'
import { notifyUser } from '../../utils/notifications'

export default defineEventHandler(async (event) => {
  const user = await requireWriter(event)
  const id = String(getRouterParam(event, 'id') || '')
  const row = await getArticleRow(id)
  if (!row) throw apiError(404, '文章不存在', 'article_not_found')
  if (!(await isArticleOwner(row.id, user.id))) throw apiError(403, '只有作者可以修改本文', 'forbidden')
  const body = await readBody<any>(event)
  const title = body?.title != null ? requireString(body.title, '标题', 4, 120) : row.title
  const subtitle = body?.subtitle != null ? optionalString(body.subtitle, '副标题', 200) : row.subtitle
  const abstract = body?.abstract != null ? requireString(body.abstract, '摘要', 8, 600) : row.abstract
  const zone = body?.zone != null ? oneOf(body.zone, ZONE_KEYS, '分区') : row.zone
  if (zone === 'A' && row.identity_kind !== 'self') throw apiError(422, 'A 区只允许以本尊身份投稿', 'identity_zone_mismatch')
  const tags = body?.tags != null ? normalizeTags(body.tags) : await dbOneTags(row.id)
  const rawBody = body?.body != null ? normalizeBody(body.body) : { body: parseBody(row.body_json), text: row.body_text || '' }
  let fileRecord: any = null
  if (body?.fileId) {
    fileRecord = await dbOne<any>('SELECT * FROM files WHERE id=? AND owner_user_id=? AND deleted_at IS NULL', [body.fileId, user.id])
    if (!fileRecord) throw apiError(422, '正文文件不存在或不属于当前账号', 'invalid_file')
  }
  let parsedBody = rawBody
  if (fileRecord && body?.body == null) {
    if (fileRecord.text_content) parsedBody = normalizeBody(fileRecord.text_content)
    else if (String(fileRecord.mime || '').startsWith('image/') || fileRecord.mime === 'application/pdf') parsedBody = { body: bodyFallbackForFile(fileRecord), text: '' }
    else parsedBody = { body: [{ t: 'p', x: '作者已上传正文文件，当前未能自动抽取文本内容。请下载原稿或等待编辑处理。' }], text: '' }
  }
  const sourceUrl = body?.sourceUrl != null ? optionalUrl(body.sourceUrl, '原文链接') : row.source_url
  const isOriginal = body?.original != null ? bool(body.original, true) : !!row.is_original
  const downloadAllowed = body?.downloadAllowed != null ? bool(body.downloadAllowed, false) : !!row.download_allowed
  if (!isOriginal && !sourceUrl) throw apiError(422, '转载 / 翻译文章必须填写原文链接', 'source_required')
  const finalFileId = fileRecord ? fileRecord.id : (row.source_file_id || null)
  if (!parsedBody.body && !finalFileId) throw apiError(422, '文章缺少正文文件或正文内容，请补充后再提交审核', 'content_required')

  // Validate references and debate relation (optional edit from the publish page).
  const existingRefs = await dbQueryRefs(row.id)
  let citationTargets: any[] | null = null
  if (body?.citations !== undefined) {
    const input = Array.isArray(body.citations) ? body.citations.map((x: any) => String(x).trim().toUpperCase()).filter(Boolean) : []
    citationTargets = []
    for (const ref of [...new Set(input)].slice(0, 20)) {
      const target = await resolveTargetArticle(ref)
      if (!target) throw apiError(422, `引用文章不存在：${ref}`, 'citation_not_found')
      citationTargets.push(target)
    }
  }
  const existingDebate = existingRefs.find((r) => r.relation === 'debate') || null
  let debateTarget: any = null
  const debateInput = String(body?.debateTarget || '').trim()
  if (debateInput) {
    debateTarget = await resolveTargetArticle(debateInput)
    if (!debateTarget || debateTarget.status !== 'published') throw apiError(422, '论战目标文章不存在或已隐藏', 'debate_target_missing')
    if (debateTarget.author_kind !== row.identity_kind) throw apiError(422, '论战身份类别必须与被反驳文章的作者身份类别一致', 'debate_identity_mismatch')
  }
  if (zone === 'D' && !debateTarget && !existingDebate) throw apiError(422, 'D 区必须填写论战目标文章编号', 'debate_target_required')
  if (zone !== 'D' && (debateTarget || debateInput)) throw apiError(422, '论战文章请选择 D 区', 'debate_zone_required')

  const now = nowIso()
  const bodyJson = parsedBody.body ? JSON.stringify(parsedBody.body) : null
  const wordCount = (parsedBody.text || '').replace(/\s/g, '').length
  const submitJournal = bool(body?.submitJournal ?? body?.applyJournal, false)
  const changeNote = optionalString(body?.changeNote, '修改说明', 500) || '作者修改'
  let version = 0
  await tx(async (conn) => {
    const [versionRows]: any = await conn.query('SELECT COALESCE(MAX(version_no),0) AS v FROM article_revisions WHERE article_id=?', [row.id])
    version = (Number(versionRows?.[0]?.v) || 0) + 1
    await conn.execute(`UPDATE articles SET title=?, subtitle=?, abstract=?, zone=?, body_json=?, body_text=?, source_url=?, source_file_id=?,
        is_original=?, download_allowed=?, status='pending', updated_at=?, word_count=? WHERE id=?`, [
      title, subtitle, abstract, zone, bodyJson, parsedBody.text || '', sourceUrl || null, finalFileId,
      isOriginal ? 1 : 0, downloadAllowed ? 1 : 0, now, wordCount, row.id
    ])
    if (body?.tags != null) await attachTags(conn, row.id, tags)
    await conn.execute("DELETE FROM article_references WHERE article_id=? AND relation='cite'", [row.id])
    for (const target of citationTargets || existingRefs.filter((r) => r.relation === 'cite').map((r) => ({ id: r.target_article_id, article_no: r.target_article_no, title: r.target_title_snapshot }))) {
      await insertReference(conn, row.id, 'cite', target)
    }
    if (zone === 'D') {
      if (debateTarget) {
        await conn.execute("DELETE FROM article_references WHERE article_id=? AND relation='debate'", [row.id])
        await insertReference(conn, row.id, 'debate', debateTarget)
      }
    } else {
      await conn.execute("DELETE FROM article_references WHERE article_id=? AND relation='debate'", [row.id])
    }
    await insertRevision(conn, {
      articleId: row.id, version, title, subtitle, abstract, body: parsedBody.body, referencesText: parseBody(row.references_text_json) || [],
      sourceUrl, tags, changeNote, createdByUserId: user.id, statusAtCreation: 'pending', createdAt: now
    })
    if (fileRecord) await conn.execute('UPDATE files SET article_id=? WHERE id=?', [row.id, fileRecord.id])
    if (submitJournal) {
      const [cfpRows]: any = await conn.query("SELECT id FROM journals WHERE status='cfp' AND deleted_at IS NULL ORDER BY sort_order DESC, created_at DESC LIMIT 1")
      const cfp = cfpRows?.[0]
      if (cfp) await conn.execute(`INSERT IGNORE INTO journal_submissions(id, journal_id, article_id, submitted_by_user_id, note, status, created_at, updated_at)
        VALUES(?,?,?,?,?,?,?,?)`, [randomId('js_', 8), cfp.id, row.id, user.id, '', 'pending', now, now])
    }
  })
  await notifyUser(user.id, {
    kind: '审核', title: `修改稿已受理：《${title}》`,
    body: '修改后的文章已进入审核队列，审核通过后会重新公开展示。你可以在“我的稿件”查看审核意见。',
    link: `/manuscripts?id=${row.id}`, fromLabel: '编辑部'
  })
  const fresh = await getArticleRow(row.id)
  const [article] = await decorateArticles([fresh], user, { includeBody: true })
  return { article, version }
})

function parseBody(value: any) {
  if (!value) return []
  if (Array.isArray(value)) return value
  try { const parsed = JSON.parse(String(value)); return Array.isArray(parsed) ? parsed : [] } catch { return [] }
}

async function dbOneTags(articleId: string) {
  const rows = await dbQueryTags(articleId)
  return rows.map((r: any) => r.name)
}

async function dbQueryTags(articleId: string) {
  return await dbQuery<any>('SELECT t.name FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=? ORDER BY at.position', [articleId])
}

async function dbQueryRefs(articleId: string) {
  return await dbQuery<any>('SELECT * FROM article_references WHERE article_id=? ORDER BY id', [articleId])
}
