import type { PoolConnection } from 'mysql2/promise'
import { createHash, randomBytes } from 'node:crypto'
import { dbOne, dbQuery, localDateString, nowIso, randomId } from './db'
import { apiError, normalizeBody, parseJson } from './http'
import { fmtDate, fmtDateTime, relativeTime } from './format'
import { articleUiStatus, currentRule, scoringDto } from './domain'
import { ZONE_KEYS, zoneOf } from './config'

export const ARTICLE_SELECT = `SELECT a.*,
    i.owner_id AS author_owner_id, i.name AS identity_name, i.kind AS identity_kind,
    i.avatar AS identity_avatar, i.color AS identity_color, i.bio AS identity_bio,
    i.deleted_at AS identity_deleted_at, i.deleted_alias AS identity_deleted_alias,
    u.nickname AS owner_nickname, u.handle AS owner_handle, u.avatar AS owner_avatar,
    u.color AS owner_color, u.role_label AS owner_role_label, u.bio AS owner_bio,
    u.joined_at AS owner_joined_at,
    (SELECT COUNT(*) FROM follows f WHERE f.followee_id=u.id) AS owner_followers,
    (SELECT COUNT(*) FROM follows f WHERE f.follower_id=u.id) AS owner_following,
    ja.journal_id AS journal_id, j.season AS journal_season, j.theme AS journal_theme, j.issue_no AS journal_issue,
    COALESCE(rv.version_no, 1) AS revision_version_no, COALESCE(rv.rev_count, 0) AS revision_count,
    (SELECT COUNT(*) FROM article_authors aa JOIN identities ci ON ci.id=aa.identity_id WHERE aa.article_id=a.id AND aa.status='accepted' AND aa.role<>'primary') AS coauthor_count,
    (SELECT COUNT(*) FROM files fi WHERE fi.id=a.source_file_id AND fi.deleted_at IS NULL) AS source_file_ok
  FROM articles a
  JOIN identities i ON i.id=a.author_identity_id
  JOIN users u ON u.id=i.owner_id
  LEFT JOIN journal_articles ja ON ja.article_id=a.id
  LEFT JOIN journals j ON j.id=ja.journal_id AND j.deleted_at IS NULL
  LEFT JOIN (SELECT article_id, MAX(version_no) AS version_no, COUNT(*) AS rev_count FROM article_revisions GROUP BY article_id) rv ON rv.article_id=a.id`

export const PUBLIC_ARTICLE_WHERE = `a.deleted_at IS NULL AND a.status='published' AND a.quality_state <> 'locked'`

export function tagId(name: string) {
  return 'tag_' + createHash('sha1').update(String(name)).digest('hex').slice(0, 12)
}

export async function getArticleRow(idOrNo: string) {
  return dbOne<any>(`${ARTICLE_SELECT} WHERE (a.id=? OR a.article_no=?) AND a.deleted_at IS NULL LIMIT 1`, [idOrNo, idOrNo])
}

export async function getCoauthorsByArticle(ids: string[]) {
  const map = new Map<string, any[]>()
  if (!ids.length) return map
  const rows = await dbQuery<any>(`SELECT aa.article_id, aa.identity_id, aa.role, aa.status, i.name, i.kind, i.avatar, i.color, i.owner_id,
      i.deleted_at, i.deleted_alias
    FROM article_authors aa JOIN identities i ON i.id=aa.identity_id
    WHERE aa.status='accepted' AND aa.role<>'primary' AND aa.article_id IN (?)`, [ids])
  for (const r of rows) {
    if (!map.has(r.article_id)) map.set(r.article_id, [])
    const name = r.deleted_at ? (r.deleted_alias || ('佚名' + String(r.identity_id).slice(-6).toUpperCase())) : r.name
    map.get(r.article_id)!.push({
      id: r.kind === 'self' ? r.owner_id : r.identity_id,
      identityId: r.identity_id,
      name,
      kind: r.kind || 'virtual',
      role: r.role,
      avatar: r.avatar || name.slice(0, 1),
      color: r.color || 'c1',
      owner: r.owner_id
    })
  }
  return map
}

export async function getTagsByArticle(ids: string[]) {
  const map = new Map<string, string[]>()
  if (!ids.length) return map
  const rows = await dbQuery<any>(`SELECT at.article_id, t.name FROM article_tags at JOIN tags t ON t.id=at.tag_id
    WHERE at.article_id IN (?) ORDER BY at.article_id, at.position`, [ids])
  for (const r of rows) {
    if (!map.has(r.article_id)) map.set(r.article_id, [])
    map.get(r.article_id)!.push(r.name)
  }
  return map
}

export function mapAuthor(row: any) {
  const name = row.identity_deleted_at
    ? (row.identity_deleted_alias || ('佚名' + String(row.author_owner_id || '').slice(-6).toUpperCase()))
    : (row.identity_name || row.owner_nickname || '佚名')
  const isSelf = row.identity_kind === 'self'
  return {
    id: isSelf ? row.author_owner_id : row.author_identity_id,
    identityId: row.author_identity_id,
    name,
    kind: isSelf ? 'self' : 'virtual',
    avatar: row.identity_avatar || row.owner_avatar || name.slice(0, 1),
    color: row.identity_color || row.owner_color || 'c1',
    owner: row.author_owner_id || ''
  }
}

export function isOwnerRow(row: any, viewer: any, coauthors: any[] = []) {
  if (!viewer) return false
  if (row.author_owner_id === viewer.id) return true
  return coauthors.some((c) => c.owner === viewer.id)
}

export function bodyForDisplay(row: any, body: any) {
  if (Array.isArray(body) && body.length) return body
  if (!row.source_file_id) return []
  const ext = String(row.source_file_mime || '').toLowerCase()
  if (ext.startsWith('image/')) return [{ t: 'image', fileId: row.source_file_id }]
  if (ext === 'application/pdf') return [{ t: 'pdf', fileId: row.source_file_id }]
  if (row.source_file_text) {
    return normalizeBody(row.source_file_text).body || []
  }
  return []
}

export async function decorateArticles(rows: any[], viewer: any, opts: { includeBody?: boolean } = {}) {
  const ids = rows.map((r) => r.id)
  const coauthors = await getCoauthorsByArticle(ids)
  const tags = await getTagsByArticle(ids)
  const result: any[] = []
  for (const row of rows) {
    const co = coauthors.get(row.id) || []
    const authored = mapAuthor(row)
    const ownerData = {
      name: row.owner_nickname || authored.name,
      handle: row.owner_handle || '',
      avatar: row.owner_avatar || authored.avatar,
      color: row.owner_color || authored.color,
      role: row.owner_role_label || '读者',
      bio: row.owner_bio || '',
      joined: fmtDate(row.owner_joined_at),
      followers: Number(row.owner_followers) || 0,
      following: Number(row.owner_following) || 0
    }
    const item: any = {
      id: row.id,
      no: row.article_no,
      zone: row.zone,
      zoneInfo: zoneOf(row.zone),
      title: row.title,
      subtitle: row.subtitle || '',
      abstract: row.abstract || '',
      author: authored,
      owner: ownerData,
      coauthors: co,
      tags: tags.get(row.id) || [],
      up: Number(row.up_count) || 0,
      down: Number(row.down_count) || 0,
      views: Number(row.views) || 0,
      comments: Number(row.comment_count) || 0,
      date: fmtDate(row.published_at || row.created_at),
      publishedAt: row.published_at || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      featured: !!row.editor_featured,
      pinned: !!row.pinned,
      journalId: row.journal_id || null,
      journal: row.journal_season || null,
      journalTheme: row.journal_theme || null,
      status: articleUiStatus(row),
      statusKey: row.status,
      qualityState: row.quality_state,
      manualQualityState: row.manual_quality_state || null,
      revision: { versionNo: Number(row.revision_version_no) || 1, revisionCount: Number(row.revision_count) || 0 },
      download: !!row.download_allowed,
      sourceFileId: row.source_file_id || null,
      original: !!row.is_original,
      sourceUrl: row.source_url || null,
      refs: parseJson(row.references_text_json, []),
      isOwner: isOwnerRow(row, viewer, co),
      ownerUserId: row.author_owner_id,
      authorIdentityId: row.author_identity_id,
      wordCount: Number(row.word_count) || 0,
      score: Number(row.score) || 0,
      allowDebate: !!row.allow_debate,
      hasFile: !!row.source_file_id && Number(row.source_file_ok) > 0,
      hasBody: row.body_json != null && row.body_json !== '' && row.body_json !== '[]',
      ...(isOwnerRow(row, viewer, co) ? { reviewNote: row.review_note || '', reviewedAt: row.last_reviewed_at || null } : {})
    }
    if (opts.includeBody) {
      item.body = bodyForDisplay(row, parseJson(row.body_json, null))
      item.hasBody = Array.isArray(item.body) && item.body.length > 0
      item.coverColor = row.cover_color || ''
    }
    result.push(item)
  }
  return result
}

export async function articleById(idOrNo: string) {
  const row = await getArticleRow(idOrNo)
  if (!row) return null
  const [item] = await decorateArticles([row], null, { includeBody: true })
  return item
}

export async function isArticleOwner(articleId: string, userId: string) {
  if (!userId) return false
  const row = await dbOne<any>(`SELECT a.author_identity_id, i.owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=?`, [articleId])
  if (!row) return false
  if (row.owner_id === userId) return true
  const coowner = await dbOne<any>(`SELECT 1 AS ok FROM article_authors aa JOIN identities i ON i.id=aa.identity_id
    WHERE aa.article_id=? AND aa.status='accepted' AND i.owner_id=? LIMIT 1`, [articleId, userId])
  return !!coowner
}

export async function canViewRow(row: any, viewer: any) {
  if (!row) return false
  if (row.status === 'published' && row.quality_state !== 'locked') return true
  return isOwnerRow(row, viewer)
}

export function parseArticleFilters(query: any) {
  const q = String(query.q || query.keyword || '').trim().slice(0, 100)
  const type = String(query.type || 'all')
  const zone = String(query.zone || 'all').trim().toUpperCase()
  const quality = String(query.quality || 'all').trim()
  const sort = String(query.sort || (q ? 'relevance' : 'date'))
  const page = Math.max(1, Number.parseInt(String(query.page || '1'), 10) || 1)
  const limit = Math.min(50, Math.max(1, Number.parseInt(String(query.limit || '12'), 10) || 12))
  return {
    q,
    type: ['all', 'title', 'author', 'no', 'keyword'].includes(type) ? type : 'all',
    zone: ZONE_KEYS.includes(zone as any) ? zone : 'all',
    tag: String(query.tag || '').trim().slice(0, 40),
    author: String(query.author || '').trim().slice(0, 100),
    no: String(query.no || '').trim().slice(0, 60),
    quality: ['all', 'new', 'normal', 'featured', 'warning', 'locked'].includes(quality) ? quality : 'all',
    identityKind: ['all', 'self', 'virtual'].includes(String(query.identityKind || 'all')) ? String(query.identityKind || 'all') : 'all',
    timeFrom: String(query.timeFrom || '').slice(0, 32),
    timeTo: String(query.timeTo || '').slice(0, 32),
    journal: String(query.journal || '') === 'only' ? 'only' : '',
    sort: ['date', 'score', 'views', 'likes', 'relevance'].includes(sort) ? sort : 'date',
    page,
    limit
  }
}

export async function listPublicArticles(filters: ReturnType<typeof parseArticleFilters>, viewer: any) {
  const where: string[] = [PUBLIC_ARTICLE_WHERE]
  const params: any[] = []
  const like = `%${filters.q}%`
  if (filters.q) {
    const parts: string[] = []
    const add = (sql: string, value: string) => { parts.push(sql); params.push(value) }
    const addAll = (sql: string, value: string) => { params.push(value) }
    if (filters.type === 'title') {
      parts.push('(a.title LIKE ? OR a.subtitle LIKE ?)'); params.push(like, like)
    } else if (filters.type === 'author') {
      parts.push('(i.name LIKE ? OR u.nickname LIKE ? OR EXISTS(SELECT 1 FROM article_authors aa JOIN identities ci ON ci.id=aa.identity_id WHERE aa.article_id=a.id AND aa.status=\'accepted\' AND ci.name LIKE ?))')
      params.push(like, like, like)
    } else if (filters.type === 'no') {
      parts.push('a.article_no LIKE ?'); params.push(like.toUpperCase())
    } else if (filters.type === 'keyword') {
      parts.push("EXISTS(SELECT 1 FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=a.id AND t.name LIKE ?)")
      params.push(like)
    } else {
      parts.push(`(a.title LIKE ? OR a.subtitle LIKE ? OR a.abstract LIKE ? OR a.article_no LIKE ? OR a.body_text LIKE ? OR i.name LIKE ? OR u.nickname LIKE ?
        OR EXISTS(SELECT 1 FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=a.id AND t.name LIKE ?)
        OR EXISTS(SELECT 1 FROM article_authors aa JOIN identities ci ON ci.id=aa.identity_id WHERE aa.article_id=a.id AND aa.status='accepted' AND ci.name LIKE ?))`)
      params.push(like, like, like, like, like, like, like, like, like)
    }
    where.push('(' + parts.join(' OR ') + ')')
  }
  if (filters.zone !== 'all') { where.push('a.zone=?'); params.push(filters.zone) }
  if (filters.tag) { where.push("EXISTS(SELECT 1 FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=a.id AND t.name=?)"); params.push(filters.tag) }
  if (filters.author) {
    where.push("(i.name=? OR u.nickname=? OR u.handle=? OR i.owner_id=? OR EXISTS(SELECT 1 FROM article_authors aa JOIN identities ci ON ci.id=aa.identity_id WHERE aa.article_id=a.id AND aa.status='accepted' AND (ci.name=? OR ci.owner_id=?)))")
    params.push(filters.author, filters.author, filters.author, filters.author, filters.author, filters.author)
  }
  if (filters.no) { where.push('a.article_no=?'); params.push(filters.no.toUpperCase()) }
  if (filters.quality !== 'all') {
    where.push('COALESCE(a.manual_quality_state, a.quality_state)=?'); params.push(filters.quality)
  }
  if (filters.identityKind !== 'all') { where.push('i.kind=?'); params.push(filters.identityKind) }
  if (filters.timeFrom) { where.push('COALESCE(a.published_at, a.created_at) >= ?'); params.push(filters.timeFrom) }
  if (filters.timeTo) { where.push('COALESCE(a.published_at, a.created_at) <= ?'); params.push(filters.timeTo.length <= 10 ? filters.timeTo + 'T23:59:59.999Z' : filters.timeTo) }
  if (filters.journal === 'only') where.push('ja.journal_id IS NOT NULL')
  const whereSql = where.join(' AND ')
  let orderSql = 'COALESCE(a.published_at, a.created_at) DESC'
  if (filters.sort === 'score') orderSql = 'a.score DESC, a.up_count DESC'
  else if (filters.sort === 'views') orderSql = 'a.views DESC, a.id DESC'
  else if (filters.sort === 'likes') orderSql = 'a.up_count DESC, a.id DESC'
  else if (filters.sort === 'relevance' && filters.q) {
    orderSql = `(CASE WHEN a.title LIKE ? THEN 6 ELSE 0 END + CASE WHEN a.abstract LIKE ? THEN 2 ELSE 0 END + CASE WHEN EXISTS(SELECT 1 FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=a.id AND t.name LIKE ?) THEN 3 ELSE 0 END + CASE WHEN i.name LIKE ? THEN 2 ELSE 0 END) DESC, a.score DESC`
  }
  const fromSql = `FROM articles a JOIN identities i ON i.id=a.author_identity_id JOIN users u ON u.id=i.owner_id
    LEFT JOIN journal_articles ja ON ja.article_id=a.id WHERE ${whereSql}`
  const countRow = await dbOne<any>(`SELECT COUNT(*) AS total ${fromSql}`, params)
  const total = Number(countRow?.total) || 0
  const offset = (filters.page - 1) * filters.limit
  const orderParams = filters.sort === 'relevance' && filters.q ? [like, like, like, like] : []
  const rows = await dbQuery<any>(`${ARTICLE_SELECT} WHERE ${whereSql} ORDER BY ${orderSql} LIMIT ${filters.limit} OFFSET ${offset}`, [...params, ...orderParams])
  const items = await decorateArticles(rows, viewer, { includeBody: false })
  return { items, total, page: filters.page, pages: Math.max(1, Math.ceil(total / filters.limit)), limit: filters.limit }
}

export async function getTagsForArticle(id: string) {
  const rows = await dbQuery<any>(`SELECT t.name FROM article_tags at JOIN tags t ON t.id=at.tag_id WHERE at.article_id=? ORDER BY at.position`, [id])
  return rows.map((r) => r.name)
}

export async function articleDetail(idOrNo: string, viewer: any) {
  const row = await getArticleRow(idOrNo)
  if (!row) throw apiError(404, '文章不存在或已撤回', 'article_not_found')
  const [decorated] = await decorateArticles([row], viewer, { includeBody: true })
  if (!decorated.isOwner && !(row.status === 'published' && row.quality_state !== 'locked')) {
    throw apiError(404, '文章不存在或不可见', 'article_not_found')
  }
  // Hydrate source file fallback metadata
  if (row.source_file_id) {
    const file = await dbOne<any>('SELECT id, original_name, mime, size, text_content, created_at FROM files WHERE id=? AND deleted_at IS NULL', [row.source_file_id])
    if (file) {
      row.source_file_mime = file.mime
      row.source_file_text = file.text_content
      if (!Array.isArray(decorated.body) || !decorated.body.length) decorated.body = bodyForDisplay(row, null)
      decorated.sourceFile = { id: file.id, name: file.original_name, mime: file.mime, size: Number(file.size) || 0 }
    }
  }
  decorated.hasBody = Array.isArray(decorated.body) && decorated.body.length > 0
  decorated.hasFile = Number(row.source_file_ok) > 0

  const refs = await dbQuery<any>('SELECT * FROM article_references WHERE article_id=? ORDER BY id', [row.id])
  decorated.citedRefs = refs.filter((r) => r.relation === 'cite').map((r) => ({
    relation: r.relation, id: r.target_article_id || '', no: r.target_article_no || '', title: r.target_title_snapshot || '', version: r.target_version_no || null
  }))
  decorated.debateRefs = refs.filter((r) => r.relation === 'debate').map((r) => ({
    relation: r.relation, id: r.target_article_id || '', no: r.target_article_no || '', title: r.target_title_snapshot || '', version: r.target_version_no || null
  }))
  decorated.debateTarget = decorated.debateRefs[0]?.id || decorated.debateRefs[0]?.no || null
  const citedBy = await dbQuery<any>(`SELECT r.article_id AS id, r.target_version_no AS version, a.article_no AS no, a.title, a.zone
    FROM article_references r JOIN articles a ON a.id=r.article_id
    WHERE r.target_article_id=? AND r.relation='cite' AND a.deleted_at IS NULL AND a.status='published' AND a.quality_state<>'locked'
    ORDER BY a.published_at DESC`, [row.id])
  decorated.citedByRefs = citedBy.map((r) => ({ id: r.id, no: r.no, title: r.title, version: r.version, zone: r.zone }))
  decorated.citedBy = decorated.citedByRefs.map((r) => r.id)

  const revRows = await dbQuery<any>(`SELECT r.version_no, r.title, r.subtitle, r.change_note, r.created_at, r.status_at_creation, u.nickname AS editor_name
    FROM article_revisions r LEFT JOIN users u ON u.id=r.created_by_user_id WHERE r.article_id=? ORDER BY r.version_no DESC LIMIT 30`, [row.id])
  decorated.revisions = revRows.map((r) => ({
    version: r.version_no, title: r.title, subtitle: r.subtitle || '', changeNote: r.change_note || '',
    createdAt: r.created_at, status: r.status_at_creation || '', editor: r.editor_name || ''
  }))

  const commentRows = await dbQuery<any>(`SELECT c.*, i.name AS identity_name, i.kind AS identity_kind, i.avatar AS identity_avatar, i.color AS identity_color,
      i.deleted_at AS identity_deleted_at, i.deleted_alias AS identity_deleted_alias, u.nickname AS user_nickname, u.avatar AS user_avatar, u.color AS user_color
    FROM comments c LEFT JOIN identities i ON i.id=c.author_identity_id LEFT JOIN users u ON u.id=c.author_user_id
    WHERE c.scope_type='article' AND c.scope_id=? AND c.status IN ('visible','folded') ORDER BY c.created_at ASC`, [row.id])
  const reactionRows = viewer ? await dbQuery<any>('SELECT comment_id, type FROM comment_reactions WHERE user_id=?', [viewer.id]) : []
  const reactionMap = new Map(reactionRows.map((r) => [r.comment_id, r.type]))
  const ownedIdentityIds = viewer ? new Set((await dbQuery<any>('SELECT id FROM identities WHERE owner_id=?', [viewer.id])).map((i) => i.id)) : new Set<string>()
  const mapComment = (c: any, replies: any[] = []) => {
    const name = c.identity_deleted_at ? (c.identity_deleted_alias || ('佚名' + String(c.id).slice(-6).toUpperCase())) : (c.identity_name || c.author_name_snapshot || c.user_nickname || '佚名')
    return {
      id: c.id, name, avatar: c.identity_avatar || c.user_avatar || name.slice(0, 1), color: c.identity_color || c.user_color || 'c1',
      time: relativeTime(c.created_at), createdAt: c.created_at, text: c.content, content: c.content,
      likes: Number(c.like_count) || 0, dislikes: Number(c.dislike_count) || 0,
      liked: reactionMap.get(c.id) === 'like', disliked: reactionMap.get(c.id) === 'dislike', status: c.status,
      canDelete: !!viewer && (c.author_user_id === viewer.id || ownedIdentityIds.has(c.author_identity_id)), replies
    }
  }
  const byParent = new Map<string, any[]>()
  for (const c of commentRows) {
    const key = c.parent_id || ''
    if (!byParent.has(key)) byParent.set(key, [])
    byParent.get(key)!.push(c)
  }
  const sortAsc = (a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at))
  decorated.commentThreads = (byParent.get('') || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map((c) => mapComment(c, (byParent.get(c.id) || []).slice().sort(sortAsc).map((r) => mapComment(r))))
  if (viewer) {
    const r = await dbOne<any>('SELECT type FROM article_reactions WHERE article_id=? AND user_id=?', [row.id, viewer.id])
    const f = await dbOne<any>('SELECT 1 AS ok FROM favorites WHERE user_id=? AND article_id=?', [viewer.id, row.id])
    decorated.myReaction = r?.type || null
    decorated.favorited = !!f
  } else {
    decorated.myReaction = null
    decorated.favorited = false
  }
  return { article: decorated, rule: scoringDto(await currentRule()) }
}

export function articleNumber(zone: string, date = localDateString()) {
  const day = String(date || localDateString()).replaceAll('-', '').slice(0, 8)
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = randomBytes(4)
  let code = ''
  for (let i = 0; i < 4; i++) code += alphabet[bytes[i] % alphabet.length]
  return `SN-${zone}-${day}-${code}`
}

export async function uniqueArticleNumber(zone: string) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const no = articleNumber(zone)
    const exists = await dbOne<any>('SELECT 1 AS ok FROM articles WHERE article_no=? LIMIT 1', [no])
    if (!exists) return no
  }
  throw new Error('无法生成唯一文章编号')
}

export async function resolveTargetArticle(ref: string) {
  const raw = String(ref || '').trim()
  if (!raw) return null
  const upper = raw.toUpperCase()
  return dbOne<any>(`SELECT a.*, i.kind AS author_kind, i.owner_id AS author_owner FROM articles a JOIN identities i ON i.id=a.author_identity_id
    WHERE (a.id=? OR a.article_no=? OR UPPER(a.article_no)=?) AND a.deleted_at IS NULL LIMIT 1`, [raw, upper, upper])
}

export async function attachTags(conn: PoolConnection, articleId: string, tags: string[]) {
  await conn.execute('DELETE FROM article_tags WHERE article_id=?', [articleId])
  let pos = 0
  for (const tag of tags) {
    const id = tagId(tag)
    await conn.execute('INSERT IGNORE INTO tags(id,name,created_at) VALUES(?,?,?)', [id, tag, nowIso()])
    await conn.execute('INSERT IGNORE INTO article_tags(article_id,tag_id,position) VALUES(?,?,?)', [articleId, id, pos++])
  }
}

export async function insertRevision(conn: PoolConnection, input: {
  articleId: string; version: number; title: string; subtitle: string; abstract: string; body: any; referencesText: any;
  sourceUrl: string | null; tags: string[]; changeNote: string; createdByUserId: string | null; statusAtCreation: string; createdAt?: string
}) {
  await conn.execute(`INSERT INTO article_revisions(article_id, version_no, title, subtitle, abstract, body_json, references_text_json, source_url, tags_json, change_note, created_by_user_id, created_at, status_at_creation)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
    input.articleId, input.version, input.title, input.subtitle, input.abstract,
    input.body ? JSON.stringify(input.body) : null, JSON.stringify(input.referencesText || []), input.sourceUrl || null,
    JSON.stringify(input.tags || []), input.changeNote, input.createdByUserId || null, input.createdAt || nowIso(), input.statusAtCreation
  ])
}

export async function insertReference(conn: PoolConnection, articleId: string, relation: 'cite' | 'debate', target: any) {
  let version: number | null = null
  if (target?.id) {
    const [rows]: any = await conn.query('SELECT MAX(version_no) AS version_no FROM article_revisions WHERE article_id=?', [target.id])
    version = Number(rows?.[0]?.version_no) || 1
  }
  await conn.execute(`INSERT INTO article_references(article_id, relation, target_article_id, target_article_no, target_title_snapshot, target_version_no, created_at)
    VALUES(?,?,?,?,?,?,?)`, [articleId, relation, target?.id || null, target?.article_no || null, target?.title || null, version, nowIso()])
}

export async function removeExpiredUploadSessions() {
  // Reserved for scheduled cleanup; the chunk endpoints also validate expiry per session.
}

export function nextRevisionVersion(current: number) {
  return current + 1
}

export function articleBodyText(input: any) {
  return normalizeBody(input).text
}

export function bodyFallbackForFile(file: any) {
  if (!file) return []
  if (String(file.mime || '').startsWith('image/')) return [{ t: 'image', fileId: file.id }]
  if (file.mime === 'application/pdf') return [{ t: 'pdf', fileId: file.id }]
  if (file.text_content) return normalizeBody(file.text_content).body || []
  return []
}

export function zoneCounts(rows: any[]) {
  const counts: Record<string, number> = {}
  for (const z of ZONE_KEYS) counts[z] = 0
  for (const row of rows) if (counts[row.zone] !== undefined) counts[row.zone]++
  return ZONE_KEYS.map((key) => ({ ...zoneOf(key), count: counts[key] }))
}
