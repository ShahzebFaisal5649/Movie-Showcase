import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scryptAsync = promisify(scrypt)

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}
export const fail = (status, message) => { throw new HttpError(status, message) }

export async function hashPassword(password) {
  const salt = randomBytes(16)
  const key = await scryptAsync(password, salt, 64)
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(password, stored) {
  const [, salt, key] = (stored || '').split('$')
  if (!key) return false
  const expected = Buffer.from(key, 'base64')
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length || 64)
  return expected.length === actual.length && timingSafeEqual(actual, expected)
}

export const newToken = (bytes = 32) => randomBytes(bytes).toString('base64url')
export const sha = (t) => createHash('sha256').update(t).digest('hex')

export const v = {
  str(value, label, { min = 1, max = 200 } = {}) {
    const s = typeof value === 'string' ? value.replace(/\u0000/g, '').trim() : ''
    if (s.length < min) fail(400, min > 1 ? `${label} needs at least ${min} characters.` : `${label} is required.`)
    if (s.length > max) fail(400, `${label} is too long (${max} characters at most).`)
    return s
  },
  opt: (value, label, max = 200) => (value == null || value === '' ? '' : v.str(value, label, { min: 0, max })),
  email(value) {
    const s = v.str(value, 'Email', { max: 120 }).toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail(400, 'Enter a valid email address.')
    return s
  },
  handle(value) {
    const s = v.str(value, 'Username', { min: 3, max: 24 }).toLowerCase()
    if (!/^[a-z0-9_]+$/.test(s)) fail(400, 'Usernames use letters, numbers and underscores only.')
    return s
  },
  password(value) {
    if (typeof value !== 'string' || value.length < 8) fail(400, 'Use a password with at least 8 characters.')
    if (value.length > 128) fail(400, 'Password is too long.')
    return value
  },
  int(value, label, min, max) {
    const n = Number(value)
    if (value === '' || value == null || !Number.isInteger(n) || n < min || n > max) fail(400, `${label} must be between ${min} and ${max}.`)
    return n
  },
  id(value, label = 'Item') {
    const n = Number(value)
    if (!Number.isInteger(n) || n < 1 || n > 2147483647) fail(404, `${label} was not found.`)
    return n
  },
  day(value) {
    const ok = typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
    // Allow one day ahead: the viewer's time zone may already be on tomorrow.
    if (!ok || value < '1900-01-01' || Date.parse(value) > Date.now() + 86400000) fail(400, 'Choose a date that is not in the future.')
    return value
  },
  when(value) {
    const t = typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value) ? Date.parse(value) : NaN
    if (Number.isNaN(t) || t < Date.parse('2000-01-01') || t > Date.now() + 3 * 366 * 86400000) fail(400, 'Choose a date and time.')
    return new Date(t).toISOString()
  },
  oneOf(value, list, label) {
    if (!list.includes(value)) fail(400, `${label} is not valid.`)
    return value
  },
}

export async function rateLimit(db, key, limit, seconds) {
  const [row] = await db.query(
    `insert into rate_limits (key, count, reset_at) values ($1, 1, now() + make_interval(secs => $2))
     on conflict (key) do update set
       count = case when rate_limits.reset_at < now() then 1 else rate_limits.count + 1 end,
       reset_at = case when rate_limits.reset_at < now() then excluded.reset_at else rate_limits.reset_at end
     returning count`, [key, seconds])
  if (row.count > limit) fail(429, 'Too many attempts. Wait a few minutes and try again.')
}

// One unread notice per person, actor and subject, so toggling a follow or like cannot spam.
export async function notify(q, userId, actorId, kind, ref = '') {
  if (userId === actorId) return
  await q('delete from notifications where user_id=$1 and actor_id=$2 and kind=$3 and ref=$4', [userId, actorId, kind, ref])
  await q('insert into notifications (user_id, actor_id, kind, ref) values ($1,$2,$3,$4)', [userId, actorId, kind, ref])
}
