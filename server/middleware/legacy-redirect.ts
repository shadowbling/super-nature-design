import { defineEventHandler, getRequestURL, sendRedirect } from 'h3'
import { legacyToPath } from '../../utils/links'

export default defineEventHandler((event) => {
  const url = getRequestURL(event)
  if (!/\.html$/i.test(url.pathname)) return
  const target = legacyToPath(url.pathname + url.search)
  if (target && target !== url.pathname + url.search) {
    return sendRedirect(event, target, 301)
  }
})
