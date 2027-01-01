import { defineEventHandler } from 'h3'
import { requireAdmin } from '../../utils/auth'
import { pendingReviewItems } from '../../utils/admin'
import { currentRule } from '../../utils/domain'

export default defineEventHandler(async (event) => {
  await requireAdmin(event, 'review.read', 'review.write')
  const items = await pendingReviewItems()
  return { items, rule: await currentRule() }
})
