// Film lookups shared by the routes. Custom films are private to their owner, except where the owner lists them.
import { fail, rateLimit } from './lib.js'
import * as tmdb from './tmdb.js'

export const FILM_COLUMNS = `f.id, f.title, f.year, f.runtime, f.genres, f.director, f.overview, f.poster, f.score, f.source,
  c.members, c.average`
export const COMMUNITY = `left join (select film_id, count(*)::int as members, round(avg(stars), 2) as average
  from entries where stars > 0 group by film_id) c on c.film_id = f.id`

export async function saveFilm(q, m) {
  await q(
    `insert into films (id, title, year, runtime, genres, director, overview, poster, score, source) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'tmdb')
     on conflict (id) do nothing`,
    [m.id, m.title, m.year, m.runtime ?? null, JSON.stringify(m.genres), m.director, m.overview, m.poster, m.score])
}

/** The id of a film this person may use. A TMDB film is fetched by the server the first time: client data is never trusted. */
export async function usableFilm(ctx, id) {
  const q = ctx.db.query
  const [row] = await q('select id, owner_id from films where id=$1', [String(id || '')])
  if (row) {
    if (row.owner_id && row.owner_id !== ctx.me?.id) fail(404, 'Film was not found.')
    return row.id
  }
  const match = /^tmdb-(\d{1,9})$/.exec(id || '')
  if (!match || !tmdb.enabled()) fail(404, 'Film was not found.')
  await rateLimit(ctx.db, `tmdb-save:${ctx.me.id}`, 200, 3600)
  let found
  try { found = await tmdb.film(match[1]) } catch { fail(502, 'Could not reach TMDB. Try again.') }
  await saveFilm(q, found.movie)
  return found.movie.id
}
