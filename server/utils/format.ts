export function cnDateParts(value: any) {
  if (!value) return '0000-00-00 00:00:00'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ')
}

export function fmtDate(value: any) {
  return value ? cnDateParts(value).slice(0, 10) : ''
}

export function fmtDateTime(value: any) {
  return value ? cnDateParts(value).slice(0, 16) : ''
}

export function fmtShortDate(value: any) {
  if (!value) return ''
  const s = cnDateParts(value)
  return s.slice(0, 10) === cnDateParts(new Date().toISOString()).slice(0, 10) ? s.slice(11, 16) : s.slice(5, 10)
}

export function relativeTime(value: any) {
  if (!value) return ''
  const diff = Date.now() - new Date(value).getTime()
  if (!Number.isFinite(diff)) return ''
  if (diff < 60 * 1000) return '刚刚'
  if (diff < 3600 * 1000) return Math.floor(diff / 60000) + ' 分钟前'
  if (diff < 86400 * 1000) return Math.floor(diff / 3600000) + ' 小时前'
  if (diff < 2 * 86400 * 1000) return '昨天 ' + cnDateParts(value).slice(11, 16)
  return fmtDate(value)
}

export function daysBetween(from: any, to: any = new Date()) {
  if (!from) return 0
  const d = (new Date(to).getTime() - new Date(from).getTime()) / 86400000
  return Number.isFinite(d) ? Math.max(0, Math.floor(d)) : 0
}

export function humanNumber(value: number) {
  if (value >= 10000) return (value / 10000).toFixed(1).replace(/\.0$/, '') + ' 万'
  return String(value)
}
