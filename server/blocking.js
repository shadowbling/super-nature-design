'use strict';

const { db, nowIso } = require('./db');

const BLOCK_JOURNAL_KEY = 'block_journal_effect';
const BLOCK_JOURNAL_VALUES = ['fold', 'notice'];

function getBlockJournalEffect() {
  const row = db.prepare('SELECT value FROM settings WHERE key=?').get(BLOCK_JOURNAL_KEY);
  return row && BLOCK_JOURNAL_VALUES.includes(row.value) ? row.value : 'fold';
}

function setBlockJournalEffect(value) {
  if (!BLOCK_JOURNAL_VALUES.includes(value)) throw new Error('invalid_block_journal_effect');
  const now = nowIso();
  db.prepare(`INSERT INTO settings(key, value, updated_at) VALUES(?,?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`).run(BLOCK_JOURNAL_KEY, value, now);
  return value;
}

function blockBetween(a, b) {
  if (!a || !b || a === b) return false;
  return !!db.prepare(`SELECT 1 FROM blocks WHERE (user_id=? AND blocked_user_id=?) OR (user_id=? AND blocked_user_id=?)`).get(a, b, b, a);
}

function blockExists(blockerId, blockedId) {
  if (!blockerId || !blockedId) return false;
  return !!db.prepare('SELECT 1 FROM blocks WHERE user_id=? AND blocked_user_id=?').get(blockerId, blockedId);
}

function articleAuthorUserIds(articleId) {
  return [...new Set(db.prepare(`SELECT i.owner_id FROM articles a JOIN identities i ON i.id=a.author_identity_id WHERE a.id=?
    UNION SELECT i.owner_id FROM article_authors aa JOIN identities i ON i.id=aa.identity_id WHERE aa.article_id=? AND aa.status='accepted'`)
    .all(articleId, articleId).map((r) => r.owner_id).filter(Boolean))];
}

module.exports = {
  BLOCK_JOURNAL_KEY, BLOCK_JOURNAL_VALUES, getBlockJournalEffect, setBlockJournalEffect,
  blockBetween, blockExists, articleAuthorUserIds
};
