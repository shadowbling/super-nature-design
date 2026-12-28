'use strict';

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const crypto = require('node:crypto');
const { ROOT_DIR } = require('./db');
const { AppError } = require('./http');

const SES_HOST = 'ses.tencentcloudapi.com';
const SES_SERVICE = 'ses';
const SES_VERSION = '2020-10-02';
const CONFIG_PATH = process.env.SN_EMAIL_CONFIG || path.join(ROOT_DIR, 'var', 'email-config.json');

let cached = null;
let cachedAt = 0;

function readConfig() {
  if (cached && Date.now() - cachedAt < 30000) return cached;
  const env = process.env;
  if (env.SN_SES_SECRET_ID && env.SN_SES_SECRET_KEY && env.SN_EMAIL_FROM) {
    cached = {
      secretId: env.SN_SES_SECRET_ID,
      secretKey: env.SN_SES_SECRET_KEY,
      region: env.SN_SES_REGION || 'ap-hongkong',
      fromEmail: env.SN_EMAIL_FROM,
      fromName: env.SN_EMAIL_FROM_NAME || 'Super Nature',
      replyTo: env.SN_EMAIL_REPLY_TO || '',
      templates: {
        verification: env.SN_EMAIL_TEMPLATE_VERIFICATION ? Number(env.SN_EMAIL_TEMPLATE_VERIFICATION) : null,
        security: env.SN_EMAIL_TEMPLATE_SECURITY ? Number(env.SN_EMAIL_TEMPLATE_SECURITY) : null,
        review: env.SN_EMAIL_TEMPLATE_REVIEW ? Number(env.SN_EMAIL_TEMPLATE_REVIEW) : null,
        report: env.SN_EMAIL_TEMPLATE_REPORT ? Number(env.SN_EMAIL_TEMPLATE_REPORT) : null,
        appeal: env.SN_EMAIL_TEMPLATE_APPEAL ? Number(env.SN_EMAIL_TEMPLATE_APPEAL) : null,
        moderation: env.SN_EMAIL_TEMPLATE_MODERATION ? Number(env.SN_EMAIL_TEMPLATE_MODERATION) : null,
        journal: env.SN_EMAIL_TEMPLATE_JOURNAL ? Number(env.SN_EMAIL_TEMPLATE_JOURNAL) : null
      }
    };
    cachedAt = Date.now();
    return cached;
  }
  try {
    if (!fs.existsSync(CONFIG_PATH)) return null;
    const text = fs.readFileSync(CONFIG_PATH, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(text);
    if (!parsed.secretId || !parsed.secretKey || !parsed.fromEmail || parsed.enabled === false) return null;
    cached = parsed;
    cachedAt = Date.now();
    return parsed;
  } catch {
    return null;
  }
}

function isEmailConfigured() {
  return !!readConfig();
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hmac(key, value) {
  return crypto.createHmac('sha256', key).update(value).digest();
}

function signHeaders(config, action, payload) {
  const timestamp = Math.floor(Date.now() / 1000);
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const contentType = 'application/json; charset=utf-8';
  const actionLower = String(action).toLowerCase();
  const signedHeaders = 'content-type;host;x-tc-action';
  const canonicalHeaders = `content-type:${contentType}\nhost:${SES_HOST}\nx-tc-action:${actionLower}\n`;
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${sha256Hex(payload)}`;
  const credentialScope = `${date}/${SES_SERVICE}/tc3_request`;
  const stringToSign = `TC3-HMAC-SHA256\n${timestamp}\n${credentialScope}\n${sha256Hex(canonicalRequest)}`;
  const kDate = hmac('TC3' + config.secretKey, date);
  const kService = hmac(kDate, SES_SERVICE);
  const kSigning = hmac(kService, 'tc3_request');
  const signature = hmac(kSigning, stringToSign).toString('hex');
  return {
    Authorization: `TC3-HMAC-SHA256 Credential=${config.secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    'Content-Type': contentType,
    'Host': SES_HOST,
    'X-TC-Action': action,
    'X-TC-Timestamp': String(timestamp),
    'X-TC-Version': SES_VERSION,
    'X-TC-Region': config.region || 'ap-hongkong'
  };
}

function sesCall(action, params) {
  const config = readConfig();
  if (!config) return Promise.reject(new AppError(503, 'email_not_configured', '邮件服务尚未配置'));
  const payload = JSON.stringify(params || {});
  const headers = signHeaders(config, action, payload);
  headers['Content-Length'] = Buffer.byteLength(payload);
  return new Promise((resolve, reject) => {
    const req = https.request({ hostname: SES_HOST, port: 443, path: '/', method: 'POST', headers, timeout: 20000 }, (res) => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        raw += chunk;
        if (raw.length > 2 * 1024 * 1024) req.destroy(new Error('SES response too large'));
      });
      res.on('end', () => {
        let body = null;
        try { body = raw ? JSON.parse(raw) : {}; } catch {}
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(new AppError(502, 'email_send_failed', (body && body.Response && body.Response.Error && body.Response.Error.Message) || '邮件服务请求失败'));
        }
        const response = body && body.Response;
        if (!response) return reject(new AppError(502, 'email_send_failed', '邮件服务返回格式异常'));
        if (response.Error) {
          const code = response.Error.Code || 'EmailServiceError';
          const message = response.Error.Message || '邮件服务请求失败';
          const err = new AppError(502, code === 'FailedOperation.WithOutPermission' ? 'email_template_required' : 'email_send_failed', message);
          err.providerCode = code;
          return reject(err);
        }
        resolve(response);
      });
    });
    req.on('timeout', () => req.destroy(new Error('SES request timeout')));
    req.on('error', () => reject(new AppError(503, 'email_unavailable', '邮件服务暂时不可用')));
    req.end(payload);
  });
}

function fromAddress(config) {
  if (config.fromName) return `${config.fromName} <${config.fromEmail}>`;
  return config.fromEmail;
}

function base64Utf8(value) {
  return Buffer.from(String(value || ''), 'utf8').toString('base64');
}

async function sendSimpleEmail({ to, subject, html, text, triggerType = 1, replyTo }) {
  const config = readConfig();
  if (!config) throw new AppError(503, 'email_not_configured', '邮件服务尚未配置');
  const simple = {};
  if (html) simple.Html = base64Utf8(html);
  if (text) simple.Text = base64Utf8(text);
  const params = {
    FromEmailAddress: fromAddress(config),
    Subject: subject,
    Destination: [to],
    Simple: simple,
    TriggerType: triggerType
  };
  if (replyTo || config.replyTo) params.ReplyToAddresses = replyTo || config.replyTo;
  return sesCall('SendEmail', params);
}

async function sendTemplateEmail({ to, subject, templateId, templateData, triggerType = 1, replyTo }) {
  const config = readConfig();
  if (!config) throw new AppError(503, 'email_not_configured', '邮件服务尚未配置');
  if (!templateId) throw new AppError(503, 'email_template_not_configured', '邮件模板尚未配置');
  const params = {
    FromEmailAddress: fromAddress(config),
    Subject: subject,
    Destination: [to],
    Template: { TemplateID: Number(templateId), TemplateData: JSON.stringify(templateData || {}) },
    TriggerType: triggerType
  };
  if (replyTo || config.replyTo) params.ReplyToAddresses = replyTo || config.replyTo;
  return sesCall('SendEmail', params);
}

async function listEmailTemplates({ limit = 20, offset = 0 } = {}) {
  return sesCall('ListEmailTemplates', { Limit: limit, Offset: offset });
}

async function createEmailTemplate({ name, html, text }) {
  const content = {};
  if (html) content.Html = base64Utf8(html);
  if (text) content.Text = base64Utf8(text);
  return sesCall('CreateEmailTemplate', { TemplateName: name, TemplateContent: content });
}

async function getEmailTemplate(templateId) {
  return sesCall('GetEmailTemplate', { TemplateID: Number(templateId) });
}

module.exports = {
  CONFIG_PATH,
  isEmailConfigured,
  readConfig,
  sesCall,
  sendSimpleEmail,
  sendTemplateEmail,
  listEmailTemplates,
  createEmailTemplate,
  getEmailTemplate
};
