// The administrator acts on reported reviews. There is at most one, claimed once with ADMIN_SETUP_CODE.
import { fail, v, rateLimit, sha } from '../lib.js'

const needAdmin = (me) => me.is_admin || fail(403, 'Only the administrator can do that.')
const setupCode = () => { const code = process.env.ADMIN_SETUP_CODE || ''; return code.length >= 8 ? code : '' }
const claimable = async (db) => !!setupCode() && !(await db.query('select 1 from users where is_admin limit 1')).length

export default [
  ['GET', '/admin/status', async ({ db }) => ({ claimable: await claimable(db) })],

  ['POST', '/admin/claim', async ({ db, me, ip, body }) => {
    await rateLimit(db, `claim:${me.id}`, 5, 900)
    await rateLimit(db, `claim-ip:${ip}`, 10, 900)
    const code = setupCode()
    if (!code || sha(String(body.code || '')) !== sha(code)) fail(403, 'That setup code is not correct.')
    const [row] = await db.query('update users set is_admin=true where id=$1 and not exists (select 1 from users where is_admin) returning id', [me.id])
    if (!row) fail(409, 'This site already has an administrator.')
    return { ok: true }
  }],

  ['GET', '/admin/reports', async ({ db, me }) => {
    needAdmin(me)
    return {
      reviews: await db.query(
        `select r.id, r.film_id, f.title, r.body, r.spoiler, r.updated_at, u.handle, u.name, count(p.user_id)::int as reports
         from review_reports p join reviews r on r.id=p.review_id join users u on u.id=r.user_id join films f on f.id=r.film_id
         group by r.id, f.title, u.handle, u.name order by reports desc, r.updated_at desc limit 100`),
    }
  }],

  // Keeping a review clears its reports, which also shows it again to everyone.
  ['POST', '/admin/reports/:id/keep', async ({ db, me, params }) => {
    needAdmin(me)
    const rows = await db.query('delete from review_reports where review_id=$1 returning review_id', [v.id(params.id, 'Review')])
    if (!rows.length) fail(404, 'That report was already dealt with.')
    return { ok: true }
  }],

  ['DELETE', '/admin/reports/:id', async ({ db, me, params }) => {
    needAdmin(me)
    const rows = await db.query(
      'delete from reviews where id=$1 and exists (select 1 from review_reports where review_id=$1) returning id', [v.id(params.id, 'Review')])
    if (!rows.length) fail(404, 'That report was already dealt with.')
    return { ok: true }
  }],
]
