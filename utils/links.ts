export function legacyToPath(input: string): string {
  if (!input) return input
  if (/^(?:https?:)?\/\//i.test(input) || input.startsWith('/api/')) return input
  if (input.startsWith('/') && !input.includes('.html')) return input
  const raw = input.replace(/^\/+/, '')
  const hashAt = raw.indexOf('#')
  const hash = hashAt >= 0 ? raw.slice(hashAt) : ''
  const beforeHash = hashAt >= 0 ? raw.slice(0, hashAt) : raw
  const qAt = beforeHash.indexOf('?')
  const file = (qAt >= 0 ? beforeHash.slice(0, qAt) : beforeHash).toLowerCase()
  const query = new URLSearchParams(qAt >= 0 ? beforeHash.slice(qAt + 1) : '')
  const mapped: Record<string, string> = {
    'index.html': '/', 'search.html': '/library', 'library.html': '/library', 'journal.html': '/journals',
    'journals.html': '/journals', 'channel.html': '/channels', 'debate.html': '/library', 'about.html': '/about',
    'manuscripts.html': '/manuscripts', 'publish.html': '/publish', 'profile.html': '/profile', 'identities.html': '/identities',
    'identity.html': '/profile', 'favorites.html': '/favorites', 'history.html': '/history', 'mailbox.html': '/notifications',
    'chat.html': '/notifications', 'settings.html': '/settings', 'connections.html': '/profile', 'review.html': '/about',
    'admin/index.html': '/admin', 'admin/review.html': '/admin/review', 'admin/articles.html': '/admin/articles',
    'admin/community.html': '/admin/community', 'admin/users.html': '/admin/users', 'admin/audit.html': '/admin/audit',
    'admin/scoring.html': '/admin/scoring', 'admin/roles.html': '/admin/users', 'admin/detail.html': '/admin',
    'admin/journals.html': '/journals', 'admin/messages.html': '/admin'
  }
  let path = mapped[file] || ''
  if (file === 'article.html') {
    const id = query.get('id') || ''
    query.delete('id')
    path = '/articles/' + encodeURIComponent(id)
  } else if (file === 'channel-post.html') {
    const id = query.get('id') || ''
    query.delete('id')
    path = '/channels/' + encodeURIComponent(id)
  } else if (file === 'profile.html') {
    const id = query.get('id') || ''
    query.delete('id')
    path = id ? '/users/' + encodeURIComponent(id) : '/profile'
  } else if (file === 'identity.html') {
    const id = query.get('id') || ''
    query.delete('id')
    path = id ? `/users/${encodeURIComponent(id)}` : '/profile'
  } else if (file === 'journal.html') {
    const id = query.get('id') || ''
    query.delete('id')
    path = '/journals/' + encodeURIComponent(id)
  } else if (file === 'publish.html') {
    const edit = query.get('edit')
    if (edit) { query.delete('edit'); query.set('id', edit) }
  } else if (file === 'debate.html') {
    query.set('zone', 'D')
  }
  if (!path) return input
  const qs = query.toString()
  return path + (qs ? '?' + qs : '') + hash
}
