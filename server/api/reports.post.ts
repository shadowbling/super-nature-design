import { defineEventHandler, readBody } from 'h3'
import { dbOne, nowIso, randomId, tx } from '../utils/db'
import { requireUser } from '../utils/auth'
import { apiError, oneOf, optionalString, optionalUrl } from '../utils/http'
import { notifyUserTx } from '../utils/notifications'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<any>(event)
  const targetType = oneOf(body?.targetType, ['article', 'comment', 'post', 'user', 'identity', 'journal', 'message'] as const, '举报对象')
  const targetId = String(body?.targetId || '').trim()
  if (!targetId) throw apiError(422, '缺少举报对象', 'validation_error')
  let label = ''
  const snapshot: any = {}
  if (targetType === 'article') {
    const row = await dbOne<any>('SELECT id, title, abstract, body_text, status, quality_state FROM articles WHERE id=? AND deleted_at IS NULL', [targetId])
    if (!row) throw apiError(404, '被举报文章不存在', 'target_not_found')
    label = row.title; Object.assign(snapshot, { title: row.title, abstract: row.abstract || '', content: String(row.body_text || '').slice(0, 5000), status: row.status, qualityState: row.quality_state })
  } else if (targetType === 'comment') {
    const row = await dbOne<any>('SELECT id, content, status FROM comments WHERE id=?', [targetId])
    if (!row) throw apiError(404, '被举报评论不存在', 'target_not_found')
    label = row.content.slice(0, 80); Object.assign(snapshot, { content: row.content, status: row.status })
  } else if (targetType === 'post') {
    const row = await dbOne<any>('SELECT id, title, excerpt, body_json, status FROM posts WHERE id=? AND deleted_at IS NULL', [targetId])
    if (!row) throw apiError(404, '被举报帖子不存在', 'target_not_found')
    label = row.title; Object.assign(snapshot, { title: row.title, content: row.excerpt || '', body: row.body_json, status: row.status })
  } else if (targetType === 'user') {
    const row = await dbOne<any>('SELECT id, nickname, handle, bio, status FROM users WHERE id=? AND deleted_at IS NULL', [targetId])
    if (!row) throw apiError(404, '被举报用户不存在', 'target_not_found')
    label = row.nickname; Object.assign(snapshot, { nickname: row.nickname, handle: row.handle, bio: row.bio, status: row.status })
  } else if (targetType === 'identity') {
    const row = await dbOne<any>('SELECT id, name, bio, kind FROM identities WHERE id=? AND deleted_at IS NULL', [targetId])
    if (!row) throw apiError(404, '被举报身份不存在', 'target_not_found')
    label = row.name; Object.assign(snapshot, { name: row.name, bio: row.bio, kind: row.kind })
  } else if (targetType === 'journal') {
    const row = await dbOne<any>('SELECT id, issue_no, theme, intro FROM journals WHERE id=? AND deleted_at IS NULL', [targetId])
    if (!row) throw apiError(404, '被举报季刊不存在', 'target_not_found')
    label = `${row.issue_no} · ${row.theme}`; Object.assign(snapshot, { issue: row.issue_no, theme: row.theme, intro: row.intro })
  } else {
    const row = await dbOne<any>('SELECT id, body, status FROM messages WHERE id=? AND deleted_at IS NULL', [targetId])
    if (!row) throw apiError(404, '被举报消息不存在', 'target_not_found')
    label = '私信消息'; Object.assign(snapshot, { body: row.body, status: row.status })
  }
  const existing = await dbOne<any>("SELECT id FROM reports WHERE reporter_user_id=? AND target_type=? AND target_id=? AND status IN ('open','assigned') LIMIT 1", [user.id, targetType, targetId])
  if (existing) throw apiError(409, '你已经举报过该内容，工单正在处理中', 'report_exists')
  const reasonCode = optionalString(body?.reasonCode, '举报类型', 50) || '其他'
  const reasonText = optionalString(body?.reasonText || body?.detail, '补充说明', 1000)
  const evidenceUrl = optionalUrl(body?.evidenceUrl, '证据链接')
  const id = 'R-' + randomId('', 8).toUpperCase()
  const now = nowIso()
  await tx(async (conn) => {
    await conn.execute(`INSERT INTO reports(id, target_type, target_id, target_label_snapshot, reporter_user_id, reporter_label_snapshot, reason_code, reason_text, evidence_url,
        status, priority, snapshot_json, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,'open','中',?,?,?)`, [
      id, targetType, targetId, label, user.id, user.nickname, reasonCode, reasonText, evidenceUrl, JSON.stringify(snapshot), now, now
    ])
    await notifyUserTx(conn, user.id, {
      kind: '举报', title: `举报已接收：${id}`,
      body: `我们已收到你对“${String(label || targetType).slice(0, 80)}”的举报（${reasonCode}）。编辑部会核查处理，处理结果将再次通过站内消息通知你。`,
      fromLabel: '社区管理'
    })
  })
  return { reportId: id, message: '举报已提交，站内回执已发送' }
})
