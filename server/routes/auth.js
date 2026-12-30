import { fail, v, hashPassword, verifyPassword, newToken, sha, rateLimit } from '../lib.js'

const SESSION_DAYS = 30

async function startSession(q, ctx, userId) {
  const token = newToken()
  await q('delete from sessions where expires_at < now()')
  await q('delete from rate_limits where reset_at < now()')
  await q('insert into sessions (token_hash, user_id, expires_at) values ($1,$2, now() + make_interval(days => $3))', [sha(token), userId, SESSION_DAYS])
  ctx.setCookie(token, SESSION_DAYS * 86400)
}

const profile = async (q, id) => (await q('select id, email, handle, name, bio, is_public, is_admin, created_at from users where id=$1', [id]))[0]

// No email service exists, so a one-time recovery code replaces the reset email.
const newRecovery = () => newToken(12)

export default [
  ['POST', '/signup', async (ctx) => {
    const { db, body } = ctx
    await rateLimit(db, `signup:${ctx.ip}`, 10, 3600)
    const name = v.str(body.name, 'Your name', { min: 2, max: 60 })
    const handle = v.handle(body.handle)
    const email = v.email(body.email)
    const hash = await hashPassword(v.password(body.password))
    const recovery = newRecovery()
    return db.tx(async (q) => {
      if ((await q('select 1 from users where email=$1', [email])).length) fail(409, 'An account with this email already exists. Sign in instead.')
      if ((await q('select 1 from users where handle=$1', [handle])).length) fail(409, 'That username is taken.')
      const [user] = await q('insert into users (email, handle, name, password_hash, recovery_hash) values ($1,$2,$3,$4,$5) returning id',
        [email, handle, name, hash, sha(recovery)])
      await startSession(q, ctx, user.id)
      return { user: await profile(q, user.id), recovery }
    })
  }, { public: true }],

  ['POST', '/signin', async (ctx) => {
    const { db, body } = ctx
    const email = v.email(body.email)
    await rateLimit(db, `signin:${ctx.ip}:${email}`, 8, 900)
    await rateLimit(db, `signin-ip:${ctx.ip}`, 60, 900)
    const [user] = await db.query('select id, password_hash from users where email=$1', [email])
    // Verify against a throwaway hash when the account is unknown, so timing does not reveal it.
    const ok = await verifyPassword(String(body.password || ''), user?.password_hash || 'scrypt$AAAA$AAAA')
    if (!user || !ok) fail(401, 'Email or password is not correct.')
    await startSession(db.query, ctx, user.id)
    return { user: await profile(db.query, user.id) }
  }, { public: true }],

  ['POST', '/recover', async (ctx) => {
    const { db, body } = ctx
    const email = v.email(body.email)
    await rateLimit(db, `recover:${ctx.ip}`, 10, 900)
    await rateLimit(db, `recover-email:${email}`, 10, 3600)
    const hash = await hashPassword(v.password(body.password))
    const recovery = newRecovery()
    return db.tx(async (q) => {
      const [user] = await q('update users set password_hash=$1, recovery_hash=$2 where email=$3 and recovery_hash=$4 returning id',
        [hash, sha(recovery), email, sha(String(body.code || '').trim())])
      if (!user) fail(401, 'Email or recovery code is not correct.')
      await q('delete from sessions where user_id=$1', [user.id])
      await startSession(q, ctx, user.id)
      return { user: await profile(q, user.id), recovery }
    })
  }, { public: true }],

  ['POST', '/signout', async (ctx) => {
    if (ctx.token) await ctx.db.query('delete from sessions where token_hash=$1', [sha(ctx.token)])
    ctx.setCookie('', 0)
    return { ok: true }
  }, { public: true }],

  ['GET', '/me', async ({ db, me }) => {
    if (!me) return { user: null }
    const [n] = await db.query('select count(*)::int as n from notifications where user_id=$1 and not seen', [me.id])
    return { user: me, unread: n.n }
  }, { public: true }],

  ['PATCH', '/me', async ({ db, me, body }) => {
    const name = v.str(body.name, 'Your name', { min: 2, max: 60 })
    const handle = v.handle(body.handle)
    const bio = v.opt(body.bio, 'Bio', 240)
    if ((await db.query('select 1 from users where handle=$1 and id<>$2', [handle, me.id])).length) fail(409, 'That username is taken.')
    await db.query('update users set name=$1, handle=$2, bio=$3, is_public=$4 where id=$5', [name, handle, bio, body.is_public !== false, me.id])
    return { user: await profile(db.query, me.id) }
  }],

  ['POST', '/password', async (ctx) => {
    const { db, me, body, token } = ctx
    await rateLimit(db, `password:${me.id}`, 8, 900)
    const [row] = await db.query('select password_hash from users where id=$1', [me.id])
    if (!(await verifyPassword(String(body.current || ''), row.password_hash))) fail(400, 'Your current password is not correct.')
    await db.query('update users set password_hash=$1 where id=$2', [await hashPassword(v.password(body.password)), me.id])
    await db.query('delete from sessions where user_id=$1 and token_hash<>$2', [me.id, sha(token)])
    return { ok: true }
  }],

  ['POST', '/account/delete', async (ctx) => {
    const { db, me, body } = ctx
    await rateLimit(db, `delete:${me.id}`, 8, 900)
    const [row] = await db.query('select password_hash from users where id=$1', [me.id])
    if (!(await verifyPassword(String(body.password || ''), row.password_hash))) fail(400, 'Your password is not correct.')
    await db.query('delete from users where id=$1', [me.id])
    ctx.setCookie('', 0)
    return { ok: true }
  }],
]
