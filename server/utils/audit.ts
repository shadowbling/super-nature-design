import type { H3Event } from 'h3'
import { dbRun, nowIso } from './db'
import { clientIp } from './http'

export type AuditAdmin = Record<string, any> & { id: string; display_name?: string; role_name?: string }

export async function recordAudit(admin: AuditAdmin, event: H3Event, input: {
  action: string
  targetType?: string | null
  targetId?: string | null
  targetLabel?: string | null
  before?: any
  after?: any
  basis?: string | null
}) {
  await dbRun(`INSERT INTO audit_logs(actor_type, actor_id, actor_name, actor_role, action, target_type, target_id, target_label,
      before_json, after_json, basis, ip, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
    'admin', admin.id, admin.display_name || admin.username || '', admin.role_name || '',
    input.action, input.targetType || null, input.targetId || null, input.targetLabel || null,
    input.before === undefined ? null : JSON.stringify(input.before),
    input.after === undefined ? null : JSON.stringify(input.after),
    input.basis || null, clientIp(event), nowIso()
  ])
}
