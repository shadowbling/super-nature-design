'use strict';

const { db, nowIso } = require('./db');
const { fmtDateTime, parseJson } = require('./domain');
const { readConfig, sendTemplateEmail } = require('./email');

const SUBJECTS = {
  security: 'Super Nature 账号安全提醒',
  review: 'Super Nature 文章审核结果',
  report: 'Super Nature 举报处理结果',
  appeal: 'Super Nature 申诉复核结果',
  moderation: 'Super Nature 社区管理通知',
  journal: 'Super Nature 季刊评审结果'
};

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeTemplateData(data) {
  const escaped = {};
  for (const [key, value] of Object.entries(data || {})) escaped[key] = escapeHtml(value);
  return escaped;
}

/**
 * Send a transactional notification email to a verified account address.
 * Returns a result object and never throws, so it can be called without
 * delaying or failing the business action that triggered it.
 *
 * `to` is only used for security notices to a previously verified address
 * (for example the old mailbox after an email change); callers must pass
 * `recipientVerified: true` for such an override.
 */
async function sendKeyEmail(userId, templateKey, templateData, options = {}) {
  try {
    if (!userId) return { sent: false, skipped: 'no_user' };
    const user = db.prepare('SELECT id, email, email_verified_at, settings_json, deleted_at FROM users WHERE id=?').get(userId);
    if (!user || user.deleted_at) return { sent: false, skipped: 'user_unavailable' };
    const notificationCategory = templateKey === 'review' ? 'review'
      : templateKey === 'journal' ? 'journal'
        : ['report', 'appeal', 'moderation'].includes(templateKey) ? 'community' : null;
    if (notificationCategory) {
      const preferences = parseJson(user.settings_json, {}).preferences || {};
      if ((preferences.notifications || {})[notificationCategory] === false) return { sent: false, skipped: 'preference_disabled' };
    }

    let recipient = options.to || user.email;
    if (!recipient) return { sent: false, skipped: 'email_missing' };
    if (options.to) {
      if (options.recipientVerified !== true) return { sent: false, skipped: 'recipient_unverified' };
    } else if (!user.email_verified_at) {
      return { sent: false, skipped: 'email_unverified' };
    }

    const config = readConfig();
    const templateId = config && config.templates ? config.templates[templateKey] : null;
    if (!templateId) {
      console.error('notification email template missing:', templateKey);
      return { sent: false, skipped: 'template_missing' };
    }

    const data = Object.assign({}, templateData || {});
    if (templateKey === 'security' && data.time == null) data.time = fmtDateTime(nowIso());
    const subject = options.subject || SUBJECTS[templateKey] || 'Super Nature 通知';
    await sendTemplateEmail({
      to: recipient,
      subject,
      templateId,
      templateData: escapeTemplateData(data)
    });
    return { sent: true };
  } catch (error) {
    console.error('key notification email failed:', templateKey, error.code || '', error.providerCode || '', error.message || '');
    return { sent: false, error: error.code || 'email_failed' };
  }
}

module.exports = { sendKeyEmail, escapeHtml };
