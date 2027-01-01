import { defineEventHandler } from 'h3'
import { dbOne } from '../utils/db'

export default defineEventHandler(async () => {
  const row = await dbOne<any>('SELECT COUNT(*) AS n FROM articles WHERE deleted_at IS NULL')
  return {
    ok: true,
    service: 'supernature-vue-mysql',
    stack: 'Nuxt 3 (Vue 3 SSR) + MySQL',
    articles: Number(row?.n) || 0,
    time: new Date().toISOString()
  }
})
