import { defineEventHandler, setHeader } from 'h3'
import { assertSameOrigin } from '../utils/http'

export default defineEventHandler((event) => {
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'Referrer-Policy', 'strict-origin-when-cross-origin')
  setHeader(event, 'X-Frame-Options', 'SAMEORIGIN')
  setHeader(event, 'Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (String(event.path || '').startsWith('/api/')) assertSameOrigin(event)
})
