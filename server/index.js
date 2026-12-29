'use strict';

const http = require('node:http');
const { db, DB_PATH } = require('./db');
const { seedDatabase } = require('./seed');
const { createRouter, sendJson, sendError, readJsonBody } = require('./http');
const { currentUser, currentAdmin, cleanupExpiredSessions } = require('./auth');
const { cleanupExpiredCodes } = require('./verification');
const { buildSnapshot } = require('./domain');

const PORT = Number(process.env.SN_PORT || process.env.PORT || 3002);
const HOST = process.env.SN_HOST || '127.0.0.1';
const ALLOWED_ORIGINS = String(process.env.SN_ALLOWED_ORIGINS || '').split(',').map((x) => x.trim()).filter(Boolean);

if (!process.env.SN_SKIP_SEED) {
  try { seedDatabase(); } catch (error) {
    console.error('数据库初始化失败：', error);
    process.exit(1);
  }
}

const router = createRouter();
require('./routes/auth').register(router);
require('./routes/users').register(router);
require('./routes/articles').register(router);
require('./routes/coauthors').register(router);
require('./routes/comments').register(router);
require('./routes/posts').register(router);
require('./routes/journals').register(router);
require('./routes/notifications').register(router);
try { require('./routes/admin').register(router); } catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}
try { require('./routes/files').register(router); } catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

router.add('GET', '/api/health', async (ctx) => {
  return sendJson(ctx.res, 200, {
    ok: true, service: 'supernature-api', time: new Date().toISOString(),
    db: DB_PATH, articles: db.prepare('SELECT COUNT(*) AS n FROM articles WHERE deleted_at IS NULL').get().n
  });
});

router.add('GET', '/api/bootstrap', async (ctx) => {
  return sendJson(ctx.res, 200, buildSnapshot(ctx.user));
});

function corsAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return '';
  if (ALLOWED_ORIGINS.includes(origin)) return origin;
  try {
    const o = new URL(origin);
    const host = String(req.headers.host || '');
    if (o.host === host) return origin;
  } catch {}
  return null;
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  try {
    if (req.method === 'OPTIONS') {
      const origin = corsAllowed(req);
      if (origin) {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With',
          'Vary': 'Origin'
        });
        res.end();
      } else {
        res.writeHead(204); res.end();
      }
      return;
    }
    const origin = corsAllowed(req);
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    }
    if (origin === null && req.method !== 'GET' && req.method !== 'HEAD') {
      // Reject clearly cross-site mutating requests when an explicit non-allowed Origin is supplied.
      return sendJson(res, 403, { error: { code: 'origin_not_allowed', message: '请求来源不被允许' } });
    }
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    const match = router.match(req.method, pathname);
    if (!match) {
      if (!pathname.startsWith('/api/') && pathname !== '/healthz') {
        return sendJson(res, 404, { error: { code: 'not_found', message: '接口不存在' } });
      }
      return sendJson(res, 404, { error: { code: 'not_found', message: '接口不存在' } });
    }
    const query = {};
    for (const [k, v] of url.searchParams.entries()) query[k] = v;
    const ctx = {
      req, res, url, pathname, query,
      params: match.params,
      user: currentUser(req),
      admin: null,
      ip: (String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || String(req.socket.remoteAddress || '').replace(/^::ffff:/, '')),
      ua: String(req.headers['user-agent'] || '').slice(0, 500)
    };
    ctx.admin = currentAdmin(req);
    await match.route.handler(ctx);
  } catch (error) {
    if (!res.headersSent) sendError(res, error);
    else { try { res.end(); } catch {} }
  } finally {
    if (process.env.SN_ACCESS_LOG === '1') {
      console.log(`${new Date().toISOString()} ${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`);
    }
  }
});

cleanupExpiredSessions();
setInterval(cleanupExpiredSessions, 3600 * 1000).unref?.();
cleanupExpiredCodes();
setInterval(cleanupExpiredCodes, 6 * 3600 * 1000).unref?.();
function cleanupReadHistory() {
  db.prepare('DELETE FROM read_history WHERE last_viewed_at < ?').run(new Date(Date.now() - 90 * 86400000).toISOString());
}
cleanupReadHistory();
setInterval(cleanupReadHistory, 24 * 3600 * 1000).unref?.();

server.listen(PORT, HOST, () => {
  console.log(`Super Nature API listening on http://${HOST}:${PORT}`);
  console.log(`Database: ${DB_PATH}`);
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
