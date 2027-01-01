import { defineEventHandler } from 'h3'
import { currentUser, userDto } from '../../utils/auth'
import { unreadCount } from '../../utils/notifications'

export default defineEventHandler(async (event) => {
  const user = await currentUser(event)
  return {
    user: user ? userDto(user, true) : null,
    unreadCount: user ? await unreadCount(user.id) : 0
  }
})
