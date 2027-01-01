export { ZONES, ZONE_KEYS, ZONE_MAP, zoneOf, SITE, type ZoneKey } from '../../shared/site'

export const DEFAULT_RULE = {
  version: 'v3', k: 12.5, c: 15, featured_threshold: 8, warning_threshold: -5,
  lock_threshold: -8, min_votes: 5, edit_window_hours: 72
}

export const ADMIN_COOKIE = 'sn_admin_sid'
export const USER_COOKIE = 'sn_sid'
