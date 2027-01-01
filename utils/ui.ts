export function errorMessage(error: any): string {
  return error?.data?.data?.message || error?.data?.message || error?.statusMessage || error?.message || '请求失败，请稍后重试'
}

export function displayDate(value: any) {
  if (!value) return ''
  const s = String(value)
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10).replaceAll('-', '.')
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Shanghai' }).format(d).replaceAll('/', '.')
}

export function displayDateTime(value: any) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' }).format(d)
}

export function formatScore(value: any) {
  const n = Number(value)
  return Number.isFinite(n) ? n.toFixed(1) : '0.0'
}

export function statusBadgeClass(statusKey: string, qualityState: string) {
  if (statusKey === 'pending') return 'badge--ink'
  if (statusKey === 'rejected' || statusKey === 'hidden') return 'badge--gold'
  if (statusKey === 'published') {
    if (qualityState === 'featured') return 'badge--gold'
    if (qualityState === 'warning' || qualityState === 'locked') return 'badge--pine'
    return 'badge--ink'
  }
  return 'badge--ink'
}

export function articleEditorDefault(article: any) {
  return {
    title: article?.title || '', subtitle: article?.subtitle || '', abstract: article?.abstract || '',
    tags: (article?.tags || []).join(', '), bodyText: article?.bodyEditorText || '',
    zone: article?.zone || 'C', manualQualityState: article?.manualQualityState || 'auto',
    status: article?.statusKey || 'pending', pinned: !!article?.pinned, downloadAllowed: !!article?.downloadAllowed,
    allowDebate: article?.allowDebate !== false, reason: '', changeNote: ''
  }
}
