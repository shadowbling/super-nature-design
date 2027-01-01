import { defineEventHandler, readBody } from 'h3'
import { dbOne, dbRun, nowIso, randomId, tx } from '../../utils/db'
import { apiError, bool, normalizeBody, normalizeTags, optionalString, optionalUrl, requireString, oneOf } from '../../utils/http'
import { requireWriter } from '../../utils/auth'
import { ZONE_KEYS } from '../../utils/config'
import { currentRule } from '../../utils/domain'
import { attachTags, bodyFallbackForFile, decorateArticles, getArticleRow, insertReference, insertRevision, resolveTargetArticle, uniqueArticleNumber } from '../../utils/articles'
import { notifyUser } from '../../utils/notifications'
import { fmtDate } from '../../utils/format'

export default defineEventHandler(async (event) => {
  const user = await requireWriter(event)
  const body = await readBody<any>(event)
  const title = requireString(body?.title, '标题', 4, 120)
  const subtitle = optionalString(body?.subtitle, '副标题', 200)
  const abstract = requireString(body?.abstract, '摘要', 8, 600)
  const zone = oneOf(body?.zone, ZONE_KEYS, '分区')
  const identityId = requireString(body?.identityId || body?.authorIdentityId, '投稿身份', 1, 100)
  const identity = await dbOne<any>('SELECT * FROM identities WHERE id=? AND owner_id=? AND deleted_at IS NULL', [identityId, user.id])
  if (!identity) throw apiError(422, '投稿身份不存在或不属于当前账号', 'invalid_identity')
  if (identity.frozen_at) throw apiError(403, '该身份已被冻结，暂不能投稿', 'identity_frozen')
  if (zone === 'A' && identity.kind !== 'self') throw apiError(422, 'A 区只允许以本尊身份投稿', 'identity_zone_mismatch')
  const tags = normalizeTags(body?.tags)
  const isOriginal = body?.original === undefined ? true : bool(body?.original, true)
  const sourceUrl = optionalUrl(body?.sourceUrl || body?.source_url, '原文链接')
  if (!isOriginal && !sourceUrl) throw apiError(422, '转载 / 翻译文章必须填写原文链接', 'source_required')
  const downloadAllowed = bool(body?.downloadAllowed ?? body?.download, false)
  const watermark = bool(body?.watermark, true)
  const submitJournal = bool(body?.submitJournal ?? body?.applyJournal, false)

  let fileRecord: any = null
  if (body?.fileId) {
    fileRecord = await dbOne<any>('SELECT * FROM files WHERE id=? AND owner_user_id=? AND deleted_at IS NULL', [body.fileId, user.id])
    if (!fileRecord) throw apiError(422, '正文文件不存在或不属于当前账号', 'invalid_file')
  }
  let parsedBody = body?.body != null ? normalizeBody(body.body) : { body: null, text: '' }
  if (!parsedBody.body && fileRecord) {
    if (fileRecord.text_content) parsedBody = normalizeBody(fileRecord.text_content)
    else if (String(fileRecord.mime || '').startsWith('image/') || fileRecord.mime === 'application/pdf') parsedBody = { body: bodyFallbackForFile(fileRecord), text: '' }
    else parsedBody = { body: [{ t: 'p', x: '作者已上传正文文件，当前未能自动抽取文本内容。请下载原稿或等待编辑处理。' }], text: '' }
  }
  if (!parsedBody.body && !body?.fileId) throw apiError(422, '请填写正文或上传正文文件', 'body_required')

  const citationInput = Array.isArray(body?.citations) ? body.citations.map((x: any) => String(x).trim().toUpperCase()).filter(Boolean) : []
  const citationTargets: any[] = []
  for (const ref of [...new Set(citationInput)].slice(0, 20)) {
    const target = await resolveTargetArticle(ref)
    if (!target) throw apiError(422, `引用文章不存在：${ref}`, 'citation_not_found')
    citationTargets.push(target)
  }
  let debateTarget: any = null
  const debateRef = String(body?.debateTarget || '').trim()
  if (zone === 'D') {
    if (!debateRef) throw apiError(422, 'D 区必须填写论战目标文章编号', 'debate_target_required')
    debateTarget = await resolveTargetArticle(debateRef)
    if (!debateTarget || debateTarget.status !== 'published') throw apiError(422, '论战目标文章不存在或已隐藏', 'debate_target_missing')
    if (debateTarget.author_kind !== identity.kind) throw apiError(422, '论战身份类别必须与被反驳文章的作者身份类别一致', 'debate_identity_mismatch')
  } else if (debateRef) {
    throw apiError(422, '论战文章请选择 D 区', 'debate_zone_required')
  }

  const now = nowIso()
  const articleId = randomId('a_', 8)
  const no = await uniqueArticleNumber(zone)
  const rule = await currentRule()
  const bodyJson = parsedBody.body ? JSON.stringify(parsedBody.body) : null
  const wordCount = parsedBody.text.replace(/\s/g, '').length
  await tx(async (conn) => {
    await conn.execute(`INSERT INTO articles(id, article_no, zone, title, subtitle, abstract, author_identity_id, body_json, body_text,
        references_text_json, source_url, source_file_id, watermark, download_allowed, is_original, status, quality_state,
        allow_debate, up_base, down_base, up_count, down_count, views, comment_count, score, published_at, created_at, updated_at, word_count)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
      articleId, no, zone, title, subtitle, abstract, identity.id, bodyJson, parsedBody.text, '[]', sourceUrl, fileRecord?.id || null,
      watermark ? 1 : 0, downloadAllowed ? 1 : 0, isOriginal ? 1 : 0, 'pending', 'new', 1,
      0, 0, 0, 0, 0, 0, 0, null, now, now, wordCount
    ])
    await conn.execute(`INSERT INTO article_authors(article_id, identity_id, role, status, invited_by_user_id, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?)`, [articleId, identity.id, 'primary', 'accepted', user.id, now, now])
    await attachTags(conn, articleId, tags)
    for (const target of citationTargets) await insertReference(conn, articleId, 'cite', target)
    if (debateTarget) await insertReference(conn, articleId, 'debate', debateTarget)
    await insertRevision(conn, {
      articleId, version: 1, title, subtitle, abstract, body: parsedBody.body, referencesText: [], sourceUrl, tags,
      changeNote: '首次投稿', createdByUserId: user.id, statusAtCreation: 'pending', createdAt: now
    })
    if (submitJournal) {
      const cfp = await conn.query<any[]>('SELECT id FROM journals WHERE status=\'cfp\' AND deleted_at IS NULL ORDER BY sort_order DESC, created_at DESC LIMIT 1').then(([rows]) => rows[0])
      if (cfp) {
        await conn.execute(`INSERT IGNORE INTO journal_submissions(id, journal_id, article_id, submitted_by_user_id, note, status, created_at, updated_at)
          VALUES(?,?,?,?,?,?,?,?)`, [randomId('js_', 8), cfp.id, articleId, user.id, '', 'pending', now, now])
      }
    }
    if (fileRecord) await conn.execute('UPDATE files SET article_id=? WHERE id=?', [articleId, fileRecord.id])
  })
  await notifyUser(user.id, {
    kind: '审核', title: `投稿已受理：《${title}》`,
    body: `稿件已进入 ${zone} 区审核队列。你可以在“我的稿件”查看状态、审核意见并进行修改。`,
    link: `/manuscripts?id=${articleId}`, fromLabel: '编辑部'
  })
  const row = await getArticleRow(articleId)
  const [article] = await decorateArticles([row], user, { includeBody: true })
  return { article, zoneRule: { k: rule.k, c: rule.c } }
})
