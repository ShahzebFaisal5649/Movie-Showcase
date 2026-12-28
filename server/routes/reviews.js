import { fail, v, rateLimit, notify } from '../lib.js'
import { usableFilm } from '../films.js'

// A review three different people report is hidden from everyone but its author.
const HIDE_AT = 3

export const REVIEW_SELECT = `select r.id, r.film_id, r.body, r.spoiler, r.created_at, r.updated_at, u.handle, u.name,
    coalesce(e.stars, 0) as stars,
    (select count(*)::int from review_likes l where l.review_id=r.id) as likes,
    exists (select 1 from review_likes l where l.review_id=r.id and l.user_id=$1) as liked,
    r.user_id=$1 as mine
  from reviews r join users u on u.id=r.user_id
  left join entries e on e.user_id=r.user_id and e.film_id=r.film_id
  where (r.user_id=$1 or (u.is_public
    and (select count(*) from review_reports p where p.review_id=r.id) < ${HIDE_AT}
    and not exists (select 1 from review_reports p where p.review_id=r.id and p.user_id=$1)))`

async function visibleReview(db, me, id) {
  const [row] = await db.query(`${REVIEW_SELECT} and r.id=$2`, [me.id, v.id(id, 'Review')])
  return row || fail(404, 'Review was not found.')
}

export default [
  ['GET', '/films/:id/reviews', async ({ db, me, params }) => ({
    reviews: await db.query(`${REVIEW_SELECT} and r.film_id=$2 order by mine desc, likes desc, r.updated_at desc limit 100`, [me?.id ?? 0, params.id]),
  }), { public: true }],

  ['PUT', '/films/:id/review', async (ctx) => {
    const { db, me, body } = ctx
    await rateLimit(db, `review:${me.id}`, 40, 3600)
    const text = v.str(body.body, 'Review', { min: 3, max: 2000 })
    const film = await usableFilm(ctx, ctx.params.id)
    await db.query(
      `insert into reviews (user_id, film_id, body, spoiler) values ($1,$2,$3,$4)
       on conflict (user_id, film_id) do update set body=excluded.body, spoiler=excluded.spoiler, updated_at=now()`,
      [me.id, film, text, !!body.spoiler])
    return { ok: true }
  }],

  ['DELETE', '/reviews/:id', async ({ db, me, params }) => {
    const rows = await db.query('delete from reviews where id=$1 and user_id=$2 returning id', [v.id(params.id, 'Review'), me.id])
    if (!rows.length) fail(404, 'Review was not found.')
    return { ok: true }
  }],

  ['POST', '/reviews/:id/like', async ({ db, me, params, body }) => {
    await rateLimit(db, `like:${me.id}`, 300, 3600)
    const review = await visibleReview(db, me, params.id)
    if (review.mine) fail(400, 'This is your own review.')
    if (body.on === false) await db.query('delete from review_likes where review_id=$1 and user_id=$2', [review.id, me.id])
    else {
      await db.query('insert into review_likes (review_id, user_id) values ($1,$2) on conflict do nothing', [review.id, me.id])
      const [author] = await db.query('select user_id from reviews where id=$1', [review.id])
      await notify(db.query, author.user_id, me.id, 'like', review.film_id)
    }
    return { ok: true }
  }],

  ['POST', '/reviews/:id/report', async ({ db, me, params }) => {
    await rateLimit(db, `report:${me.id}`, 30, 3600)
    const review = await visibleReview(db, me, params.id)
    if (review.mine) fail(400, 'This is your own review.')
    await db.query('insert into review_reports (review_id, user_id) values ($1,$2) on conflict do nothing', [review.id, me.id])
    return { ok: true }
  }],
]
