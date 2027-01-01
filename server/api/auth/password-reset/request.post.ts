import { defineEventHandler, readBody } from 'h3'
import { dbOne } from '../../../utils/db'
import { requireString } from '../../../utils/http'
import { CODE_TTL_MINUTES, RESEND_SECONDS, deliverCode, issueCode, requireValidEmail } from '../../../utils/verification'

export default defineEventHandler(async (event) => {
  const body = await readBody<any>(event)
  const email = requireValidEmail(requireString(body?.email, '邮箱', 1, 120))
  const user = await dbOne<any>('SELECT * FROM users WHERE LOWER(email)=LOWER(?) AND deleted_at IS NULL LIMIT 1', [email])
  let extra: any = {}
  if (user && user.email_verified_at) {
    const issued = await issueCode(event, { purpose: 'reset_password', email, userId: user.id })
    extra = await deliverCode(issued, '重置密码')
  }
  return {
    ok: true, message: '如果该邮箱已注册并完成验证，我们已发送重置密码验证码。',
    expiresInSeconds: CODE_TTL_MINUTES * 60, resendAfterSeconds: RESEND_SECONDS, ...extra
  }
})
