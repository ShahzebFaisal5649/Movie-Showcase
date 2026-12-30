// A small router over plain request and response objects, shared by Vercel, local dev and tests.
import { getDb } from './db.js'
import { HttpError, sha } from './lib.js'
import auth from './routes/auth.js'
import films from './routes/films.js'
import library from './routes/library.js'
import reviews from './routes/reviews.js'
import lists from './routes/lists.js'
import social from './routes/social.js'
import nights from './routes/nights.js'
import admin from './routes/admin.js'

const routes = [auth, films, library, reviews, lists, social, nights, admin].flat().map(([method, path, handler, opts = {}]) => ({
  method, handler, public: !!opts.public,
  keys: [...path.matchAll(/:(\w+)/g)].map((m) => m[1]),
  regex: new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`),
}))

const COOKIE = 'ms_session'
const readCookie = (header = '') => header.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || ''

const reply = (status, data, headers = {}) => ({
  status, body: JSON.stringify(data),
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
})

const decode = (s) => { try { return decodeURIComponent(s) } catch { return '' } }

export async function handle({ method, path, query = {}, headers = {}, body = {}, ip = 'local' }, db) {
  const cookies = []
  const secure = headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''
  try {
    let route, match
    for (const r of routes) {
      if (r.method === method && (match = r.regex.exec(path))) { route = r; break }
    }
    if (!route) return reply(404, { error: 'Not found.' })
    // Cross-site forms cannot set this header, which blocks request forgery.
    if (method !== 'GET' && headers['x-requested-with'] !== 'showcase') return reply(403, { error: 'Request blocked.' })

    db ??= await getDb()
    if (!db) return reply(503, { error: 'Accounts are not available because the database is not connected.', code: 'no_database' })

    const token = readCookie(headers.cookie)
    let me = null
    if (token) {
      [me = null] = await db.query(
        `select u.id, u.email, u.handle, u.name, u.bio, u.is_public, u.is_admin, u.created_at
         from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at > now()`, [sha(token)])
    }
    if (!route.public && !me) return reply(401, { error: 'Sign in to continue.' })

    const params = Object.fromEntries(route.keys.map((k, i) => [k, decode(match[i + 1])]))
    const out = await route.handler({
      db, me, token, ip, params, query, headers, body: body && typeof body === 'object' ? body : {},
      setCookie: (value, maxAge) => cookies.push(`${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`),
    })
    return reply(200, out, cookies.length ? { 'Set-Cookie': cookies.at(-1) } : {})
  } catch (e) {
    if (e instanceof HttpError) return reply(e.status, { error: e.message })
    console.error('API error:', e.message)
    return reply(500, { error: 'Something went wrong on our side. Please try again.' })
  }
}

// Node's http request and response, as used by Vercel and the local server.
export async function nodeHandler(req, res) {
  const url = new URL(req.url, 'http://x')
  const query = Object.fromEntries(url.searchParams)
  const path = `/${(query.path ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/|\/$/g, '')}`
  delete query.path
  const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)) }
  let body = req.body
  if (body === undefined && req.method !== 'GET') {
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 512 * 1024) return send(413, { error: 'That upload is too large.' })
      chunks.push(chunk)
    }
    body = Buffer.concat(chunks).toString()
  }
  if (typeof body === 'string') {
    try { body = body ? JSON.parse(body) : {} } catch { body = {} }
  }
  const forwarded = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  const out = await handle({ method: req.method, path, query, headers: req.headers, body, ip: forwarded || req.socket?.remoteAddress || 'local' })
  res.statusCode = out.status
  for (const [k, value] of Object.entries(out.headers)) res.setHeader(k, value)
  res.end(out.body)
}
