import { defineEventHandler } from 'h3'
import { adminDto, currentAdmin } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const admin = await currentAdmin(event)
  return { admin: admin ? adminDto(admin) : null }
})
