export function useAdminAuth() {
  const admin = useState<any>('sn-admin', () => null)
  const loaded = useState<boolean>('sn-admin-loaded', () => false)

  async function refresh(force = false) {
    if (loaded.value && !force) return { admin: admin.value }
    try {
      const requestFetch = useRequestFetch()
      const data = await requestFetch<any>('/api/admin/session')
      admin.value = data.admin || null
    } catch {
      admin.value = null
    }
    loaded.value = true
    return { admin: admin.value }
  }

  function setAdmin(data: any) {
    admin.value = data?.admin || null
    loaded.value = true
  }

  async function logout() {
    try { await $fetch('/api/admin/auth/logout', { method: 'POST' }) } catch {}
    admin.value = null
    loaded.value = true
  }

  function can(...permissions: string[]) {
    if (!admin.value) return false
    if (admin.value.roleId === 'role_super' || (admin.value.permissions || []).includes('*')) return true
    return permissions.some((p) => (admin.value.permissions || []).includes(p))
  }

  return { admin, loaded, refresh, setAdmin, logout, can }
}
