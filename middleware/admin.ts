export default defineNuxtRouteMiddleware(async (to) => {
  const admin = useAdminAuth()
  if (!admin.loaded.value) await admin.refresh()
  if (!admin.admin.value) {
    return navigateTo({ path: '/admin/login', query: { redirect: to.fullPath } })
  }
})
