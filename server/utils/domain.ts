import { dbOne } from './db'
import { DEFAULT_RULE } from './config'

export type RuleRow = {
  id?: number
  version: string
  k: number
  c: number
  featured_threshold: number
  warning_threshold: number
  lock_threshold: number
  min_votes: number
}

export async function currentRule(): Promise<RuleRow> {
  return (await dbOne<RuleRow>('SELECT * FROM rule_versions ORDER BY id DESC LIMIT 1')) || { ...DEFAULT_RULE }
}

export function qualityFor(up: number, down: number, rule: RuleRow, override?: any, manualState?: any) {
  const u = Number(up) || 0
  const d = Number(down) || 0
  const score = rule.k * (u - d) / (u + d + rule.c)
  if (manualState && ['featured', 'normal', 'warning', 'locked'].includes(String(manualState))) {
    return { score, votes: u + d, state: String(manualState) }
  }
  if (override !== null && override !== undefined) {
    return { score, votes: u + d, state: override ? 'featured' : 'normal' }
  }
  if (u + d < rule.min_votes) return { score, votes: u + d, state: 'new' }
  if (score > rule.featured_threshold) return { score, votes: u + d, state: 'featured' }
  if (score < rule.lock_threshold) return { score, votes: u + d, state: 'locked' }
  if (score < rule.warning_threshold) return { score, votes: u + d, state: 'warning' }
  return { score, votes: u + d, state: 'normal' }
}

export function scoringDto(rule: RuleRow) {
  return {
    k: Number(rule.k), c: Number(rule.c), gold: Number(rule.featured_threshold),
    warn: Number(rule.warning_threshold), lock: Number(rule.lock_threshold), min: Number(rule.min_votes)
  }
}

export function articleUiStatus(row: any) {
  if (row.status === 'pending') return '待审核'
  if (row.status === 'rejected') return '已退回'
  if (row.status === 'withdrawn') return '已撤回'
  if (row.status === 'hidden') return '已隐藏'
  if (row.status === 'deleted') return '已删除'
  if (row.status === 'draft') return '草稿'
  switch (row.quality_state) {
    case 'featured': return '精品'
    case 'warning': return '预警'
    case 'locked': return '锁定'
    case 'normal': return '正常'
    case 'new': return '新稿'
    default: return '正常'
  }
}

export function qualityLabel(state: string) {
  return ({ featured: '精品', warning: '预警', locked: '锁定', normal: '正常', new: '新稿' } as any)[state] || '正常'
}
