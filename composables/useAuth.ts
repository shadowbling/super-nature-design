export function useAuth() {
  const user = useState<any>('sn-user', () => null)
  const unreadCount = useState<number>('sn-unread', () => 0)
  const loaded = useState<boolean>('sn-auth-loaded', () => false)

  async function refresh(force = false) {
    if (loaded.value && !force) return { user: user.value, unreadCount: unreadCount.value }
    try {
      const requestFetch = useRequestFetch()
      const data = await requestFetch<any>('/api/auth/session')
      user.value = data.user || null
      unreadCount.value = Number(data.unreadCount) || 0
    } catch {
      user.value = null
      unreadCount.value = 0
    }
    loaded.value = true
    return { user: user.value, unreadCount: unreadCount.value }
  }

  function setSession(data: any) {
    user.value = data?.user || null
    unreadCount.value = Number(data?.unreadCount) || unreadCount.value
    loaded.value = true
  }

  async function logout() {
    try { await $fetch('/api/auth/logout', { method: 'POST' }) } catch {}
    user.value = null
    unreadCount.value = 0
    loaded.value = true
  }

  return { user, unreadCount, loaded, refresh, setSession, logout, isLoggedIn: computed(() => !!user.value) }
}
