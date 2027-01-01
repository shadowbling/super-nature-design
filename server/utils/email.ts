import fs from 'node:fs'
import path from 'node:path'
import { createHash, createHmac } from 'node:crypto'

const SES_HOST = 'ses.tencentcloudapi.com'
const SES_SERVICE = 'ses'
const SES_VERSION = '2020-10-02'

let cached: any = null
let cachedAt = 0

export type EmailConfig = {
  secretId: string
  secretKey: string
  region: string
  fromEmail: string
  fromName: string
  replyTo?: string
  templates?: Record<string, number | null>
}

export function emailConfigPath() {
  return process.env.SN_EMAIL_CONFIG || path.resolve('.data', 'email-config.json')
}

export function readEmailConfig(): EmailConfig | null {
  if (cached && Date.now() - cachedAt < 30000) return cached
  const env = process.env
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
    }
    cachedAt = Date.now()
    return cached
  }
  try {
    const f = emailConfigPath()
    if (!fs.existsSync(f)) return null
    const parsed = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))
    if (!parsed.secretId || !parsed.secretKey || !parsed.fromEmail || parsed.enabled === false) return null
    cached = parsed
    cachedAt = Date.now()
    return parsed
  } catch {
    return null
  }
}

export function isEmailConfigured() {
  return !!readEmailConfig()
}

function sha256Hex(value: string) {
  return createHash('sha256').update(value).digest('hex')
}
function hmac(key: any, value: string) {
  return createHmac('sha256', key).update(value).digest()
}

function signHeaders(config: EmailConfig, action: string, payload: string) {
  const timestamp = Math.floor(Date.now() / 1000)
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10)
  const contentType = 'application/json; charset=utf-8'
  const signedHeaders = 'content-type;host;x-tc-action'
  const canonicalHeaders = `content-type:${contentType}\nhost:${SES_HOST}\nx-tc-action:${action.toLowerCase()}\n`
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${sha256Hex(payload)}`
  const credentialScope = `${date}/${SES_SERVICE}/tc3_request`
  const stringToSign = `TC3-HMAC-SHA256\n${timestamp}\n${credentialScope}\n${sha256Hex(canonicalRequest)}`
  const kDate = hmac('TC3' + config.secretKey, date)
  const kService = hmac(kDate, SES_SERVICE)
  const kSigning = hmac(kService, 'tc3_request')
  const signature = hmac(kSigning, stringToSign).toString('hex')
  return {
    Authorization: `TC3-HMAC-SHA256 Credential=${config.secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    'Content-Type': contentType,
    'Host': SES_HOST,
    'X-TC-Action': action,
    'X-TC-Timestamp': String(timestamp),
    'X-TC-Version': SES_VERSION,
    'X-TC-Region': config.region || 'ap-hongkong'
  }
}

async function sesCall(action: string, params: any) {
  const config = readEmailConfig()
  if (!config) throw new Error('email_not_configured')
  const payload = JSON.stringify(params || {})
  const headers = signHeaders(config, action, payload)
  const response = await fetch(`https://${SES_HOST}/`, { method: 'POST', headers, body: payload })
  const body: any = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error((body?.Response?.Error?.Message) || 'email_send_failed')
  if (body?.Response?.Error) throw new Error(body.Response.Error.Message || 'email_send_failed')
  return body?.Response
}

export async function sendTemplateEmail({ to, subject, templateId, templateData }: { to: string; subject: string; templateId: number; templateData: any }) {
  const config = readEmailConfig()
  if (!config) throw new Error('email_not_configured')
  if (!templateId) throw new Error('email_template_not_configured')
  const params: any = {
    FromEmailAddress: config.fromName ? `${config.fromName} <${config.fromEmail}>` : config.fromEmail,
    Subject: subject,
    Destination: [to],
    Template: { TemplateID: Number(templateId), TemplateData: JSON.stringify(templateData || {}) },
    TriggerType: 1
  }
  if (config.replyTo) params.ReplyToAddresses = config.replyTo
  return sesCall('SendEmail', params)
}
