import { fail, v, rateLimit, newToken } from '../lib.js'
import { FILM_COLUMNS, COMMUNITY } from '../films.js'
import * as tmdb from '../tmdb.js'

const POSTER = /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/[\w-]+\.(jpg|png)$/

export async function addCustom(q, me, body) {
  const title = v.str(body.title, 'Title', { max: 140 })
  const year = body.year ? v.int(body.year, 'Year', 1888, new Date().getFullYear() + 3) : null
  const runtime = body.runtime ? v.int(body.runtime, 'Running time', 1, 900) : null
  const genres = (Array.isArray(body.genres) ? body.genres : []).slice(0, 5).map((g) => v.str(g, 'Genre', { max: 30 }))
  const poster = POSTER.test(body.poster) ? body.poster : null
  const [{ n }] = await q('select count(*)::int as n from films where owner_id=$1', [me.id])
  if (n >= 500) fail(400, 'You have reached the limit of 500 added films.')
  // Adding the same title and year again returns the film already there.
  const [existing] = await q(
    'select id from films where lower(title)=lower($1) and coalesce(year,0)=coalesce($2::int,0) and (owner_id is null or owner_id=$3) order by owner_id nulls first limit 1',
    [title, year, me.id])
  if (existing) return existing.id
  const id = `c-${newToken(9)}`
  await q(
    `insert into films (id, title, year, runtime, genres, director, overview, poster, source, owner_id) values ($1,$2,$3,$4,$5,$6,$7,$8,'custom',$9)`,
    [id, title, year, runtime, JSON.stringify(genres), v.opt(body.director, 'Director', 80) || null, v.opt(body.overview, 'Synopsis', 600), poster, me.id])
  return id
}

export default [
  ['GET', '/films', async ({ db, me }) => ({
    films: await db.query(`select ${FILM_COLUMNS} from films f ${COMMUNITY}
      where f.owner_id is null or f.owner_id=$1 order by f.title`, [me?.id ?? 0]),
    tmdb: tmdb.enabled(),
  }), { public: true }],

  // One film. A custom film is visible to others only if its owner shows it (public list or review).
  ['GET', '/films/:id', async ({ db, me, params, ip }) => {
    const [film] = await db.query(`select ${FILM_COLUMNS}, f.owner_id from films f ${COMMUNITY} where f.id=$1`, [params.id])
    let movie = film
    if (film?.owner_id && film.owner_id !== me?.id) {
      const [shown] = await db.query(
        `select 1 from list_items i join lists l on l.id=i.list_id where i.film_id=$1 and l.visibility <> 'private'`, [film.id])
      if (!shown) fail(404, 'Film was not found.')
    }
    let details = null
    const match = /^tmdb-(\d{1,9})$/.exec(params.id)
    if (match && tmdb.enabled()) {
      await rateLimit(db, `tmdb:${ip}`, 120, 600)
      try {
        const found = await tmdb.film(match[1])
        details = found.details
        movie = { ...found.movie, ...movie, runtime: movie?.runtime || found.movie.runtime, director: movie?.director || found.movie.director }
      } catch { /* the stored record is enough */ }
    }
    if (!movie) fail(404, 'Film was not found.')
    delete movie.owner_id
    return { film: movie, details }
  }, { public: true }],

  ['POST', '/films', async (ctx) => {
    await rateLimit(ctx.db, `addfilm:${ctx.me.id}`, 100, 3600)
    return { id: await addCustom(ctx.db.query, ctx.me, ctx.body) }
  }],

  ['GET', '/tmdb', async ({ db, query, ip }) => {
    if (!tmdb.enabled()) return { enabled: false, movies: [] }
    await rateLimit(db, `tmdb:${ip}`, 120, 600)
    const term = String(query.q || '').trim().slice(0, 80)
    try {
      return { enabled: true, movies: term ? await tmdb.search(term) : await tmdb.topRated() }
    } catch (e) {
      // Log the message only: request URLs contain the key.
      console.error('TMDB request failed:', e.message)
      fail(502, 'Could not reach TMDB.')
    }
  }, { public: true }],
]
