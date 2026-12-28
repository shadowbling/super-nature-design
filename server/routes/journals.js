'use strict';

const { db, nowIso, randomId } = require('../db');
const { AppError, optionalString, sendJson, readJsonBody } = require('../http');
const { requireUser, requireWriter, currentUser } = require('../auth');
const { buildSnapshot } = require('../domain');

function register(router) {
  router.add('GET', '/api/journals', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const snap = buildSnapshot(viewer);
    return sendJson(ctx.res, 200, { items: snap.journals, currentCall: snap.currentCall, total: snap.journals.length });
  });

  router.add('GET', '/api/journals/current', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const snap = buildSnapshot(viewer);
    return sendJson(ctx.res, 200, { currentCall: snap.currentCall });
  });

  router.add('GET', '/api/journals/:id', async (ctx) => {
    const viewer = currentUser(ctx.req);
    const snap = buildSnapshot(viewer);
    const journal = snap.journals.find((j) => j.id === ctx.params.id);
    if (!journal) {
      if (snap.currentCall?.id === ctx.params.id) return sendJson(ctx.res, 200, { journal: null, currentCall: snap.currentCall });
      throw new AppError(404, 'journal_not_found', '季刊不存在');
    }
    const articles = snap.articles.filter((a) => journal.articles.includes(a.id));
    return sendJson(ctx.res, 200, { journal, articles });
  });

  router.add('POST', '/api/journals/:id/submissions', async (ctx) => {
    const user = requireWriter(ctx.req);
    const body = await readJsonBody(ctx.req);
    const journal = db.prepare("SELECT * FROM journals WHERE id=? AND deleted_at IS NULL AND status IN ('cfp','editing')").get(ctx.params.id);
    if (!journal) throw new AppError(404, 'journal_not_found', '当前季刊不存在或已截止');
    if (journal.status !== 'cfp') throw new AppError(422, 'call_closed', '本期征稿已结束');
    if (journal.submission_deadline && new Date(journal.submission_deadline).getTime() < Date.now()) {
      throw new AppError(422, 'call_closed', '本期征稿已结束，感谢各位支持');
    }
    const articleId = String(body.articleId || '').trim();
    const article = db.prepare('SELECT * FROM articles WHERE id=? AND deleted_at IS NULL').get(articleId);
    if (!article) throw new AppError(404, 'article_not_found', '文章不存在');
    const owner = db.prepare('SELECT owner_id FROM identities WHERE id=?').get(article.author_identity_id);
    if (!owner || owner.owner_id !== user.id) throw new AppError(403, 'forbidden', '只能应征自己的稿件');
    if (article.status !== 'published') throw new AppError(422, 'not_published', '只有已通过审核的文章才能应征季刊');
    const accepted = db.prepare('SELECT ja.journal_id, j.season FROM journal_articles ja JOIN journals j ON j.id=ja.journal_id WHERE ja.article_id=?').get(article.id);
    if (accepted) throw new AppError(409, 'already_in_journal', `这篇文章已被 ${accepted.season} 收录`);
    const existing = db.prepare('SELECT 1 FROM journal_submissions WHERE journal_id=? AND article_id=?').get(journal.id, article.id);
    if (existing) throw new AppError(409, 'already_submitted', '这篇文章已经应征过本期季刊');
    const other = db.prepare("SELECT j.season FROM journal_submissions js JOIN journals j ON j.id=js.journal_id WHERE js.article_id=? AND js.status IN ('submitted','pending','accepted') AND js.journal_id<>?").get(article.id, journal.id);
    if (other) throw new AppError(409, 'multi_submission', `该文章已应征 ${other.season}`);
    const now = nowIso();
    const id = randomId('js_', 8);
    db.prepare(`INSERT INTO journal_submissions(id, journal_id, article_id, submitted_by_user_id, note, status, created_at, updated_at)
      VALUES(?,?,?,?,?,?,?,?)`).run(id, journal.id, article.id, user.id, optionalString(body.note, '应征说明', 1000), 'submitted', now, now);
    return sendJson(ctx.res, 201, { submissionId: id, journalId: journal.id, articleId: article.id });
  });
}

module.exports = { register };
