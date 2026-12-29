// A person's own watchlist, ratings, notes and diary.
import { fail, v, rateLimit } from '../lib.js'
import { usableFilm } from '../films.js'
import { addCustom } from './films.js'

const ENTRY = 'film_id, status, stars, favourite, note, updated_at'

async function readLibrary(q, userId) {
  return {
    entries: await q(`select ${ENTRY} from entries where user_id=$1 order by updated_at desc`, [userId]),
    diary: await q('select id, film_id, watched_on, rewatch, venue, company from diary where user_id=$1 order by watched_on desc, id desc', [userId]),
    goals: Object.fromEntries((await q('select year, target from goals where user_id=$1', [userId])).map((g) => [g.year, g.target])),
  }
}

// Merges a change into the entry; an entry with nothing left in it is removed.
async function writeEntry(q, userId, filmId, change) {
  const [old] = await q(`select ${ENTRY} from entries where user_id=$1 and film_id=$2`, [userId, filmId])
  const next = { status: null, stars: 0, favourite: false, note: '', ...old, ...change }
  if (!next.status && !next.stars && !next.favourite && !next.note) {
    await q('delete from entries where user_id=$1 and film_id=$2', [userId, filmId])
    return null
  }
  const [row] = await q(
    `insert into entries (user_id, film_id, status, stars, favourite, note) values ($1,$2,$3,$4,$5,$6)
     on conflict (user_id, film_id) do update set status=excluded.status, stars=excluded.stars, favourite=excluded.favourite, note=excluded.note, updated_at=now()
     returning ${ENTRY}`, [userId, filmId, next.status, next.stars, next.favourite, next.note])
  return row
}

export const VENUES = ['', 'cinema', 'home', 'streaming', 'festival', 'other']
const where = (body) => [v.oneOf(body.venue || '', VENUES, 'Where you watched it'), v.opt(body.company, 'Who with', 80)]

function changes(body) {
  const out = {}
  if ('status' in body) out.status = body.status === null ? null : v.oneOf(body.status, ['want', 'watched'], 'Status')
  if ('stars' in body) out.stars = v.int(body.stars, 'Rating', 0, 5)
  if ('favourite' in body) out.favourite = !!body.favourite
  if ('note' in body) out.note = v.opt(body.note, 'Note', 500)
  return out
}

export default [
  ['GET', '/library', async ({ db, me }) => readLibrary(db.query, me.id)],

  ['PUT', '/library/:film', async (ctx) => {
    const change = changes(ctx.body)
    const film = await usableFilm(ctx, ctx.params.film)
    // Rating a film means it has been seen.
    if (change.stars && !('status' in change)) change.status = 'watched'
    return { entry: await writeEntry(ctx.db.query, ctx.me.id, film, change) }
  }],

  ['POST', '/diary', async (ctx) => {
    const { db, me, body } = ctx
    await rateLimit(db, `diary:${me.id}`, 300, 3600)
    const day = v.day(body.watched_on)
    const [venue, company] = where(body)
    const film = await usableFilm(ctx, body.film_id)
    return db.tx(async (q) => {
      const [before] = await q('select 1 as x from diary where user_id=$1 and film_id=$2 limit 1', [me.id, film])
      const [same] = await q('select 1 as x from diary where user_id=$1 and film_id=$2 and watched_on=$3', [me.id, film, day])
      if (same) fail(409, 'That viewing is already in your diary.')
      await q('insert into diary (user_id, film_id, watched_on, rewatch, venue, company) values ($1,$2,$3,$4,$5,$6)', [me.id, film, day, body.rewatch ?? !!before, venue, company])
      const change = { status: 'watched' }
      if (body.stars) change.stars = v.int(body.stars, 'Rating', 0, 5)
      return { entry: await writeEntry(q, me.id, film, change) }
    })
  }],

  ['PATCH', '/diary/:id', async ({ db, me, params, body }) => {
    const id = v.id(params.id, 'Viewing')
    const day = v.day(body.watched_on)
    const [venue, company] = where(body)
    const [row] = await db.query('select film_id from diary where id=$1 and user_id=$2', [id, me.id])
    if (!row) fail(404, 'Viewing was not found.')
    const [same] = await db.query('select 1 as x from diary where user_id=$1 and film_id=$2 and watched_on=$3 and id<>$4', [me.id, row.film_id, day, id])
    if (same) fail(409, 'That viewing is already in your diary.')
    await db.query('update diary set watched_on=$1, venue=$2, company=$3, rewatch=$4 where id=$5', [day, venue, company, !!body.rewatch, id])
    return { ok: true }
  }],

  ['PUT', '/goal', async ({ db, me, body }) => {
    const year = v.int(body.year, 'Year', 2000, new Date().getFullYear() + 1)
    const target = v.int(body.target, 'Goal', 0, 1000)
    if (target) await db.query('insert into goals (user_id, year, target) values ($1,$2,$3) on conflict (user_id, year) do update set target=excluded.target', [me.id, year, target])
    else await db.query('delete from goals where user_id=$1 and year=$2', [me.id, year])
    return { ok: true }
  }],

  ['DELETE', '/diary/:id', async ({ db, me, params }) => {
    const rows = await db.query('delete from diary where id=$1 and user_id=$2 returning id', [v.id(params.id, 'Viewing'), me.id])
    if (!rows.length) fail(404, 'Viewing was not found.')
    return { ok: true }
  }],

  // Accepts an exported file (and the list earlier versions kept in the browser). Existing entries are kept.
  ['POST', '/import', async (ctx) => {
    const { db, me, body } = ctx
    await rateLimit(db, `import:${me.id}`, 20, 3600)
    const films = Array.isArray(body.films) ? body.films.slice(0, 500) : []
    if (!films.length) fail(400, 'No films found in that file.')
    let added = 0, skipped = 0, viewings = 0
    // A file may carry viewing dates; each new date is added to the diary once, whether or not the film was already saved.
    const addViewings = async (film, dates) => {
      for (const day of [...new Set(Array.isArray(dates) ? dates : [])].slice(0, 50).sort()) {
        try { v.day(day) } catch { continue }
        const [count] = await db.query('select count(*)::int as n, count(*) filter (where watched_on=$3)::int as same from diary where user_id=$1 and film_id=$2', [me.id, film, day])
        if (count.same) continue
        await db.query('insert into diary (user_id, film_id, watched_on, rewatch) values ($1,$2,$3,$4)', [me.id, film, day, count.n > 0])
        viewings++
      }
    }
    for (const m of films) {
      try {
        if (!m || typeof m !== 'object') { skipped++; continue }
        let film
        try { film = await usableFilm(ctx, m.id) } catch { film = await addCustom(db.query, me, m) }
        await addViewings(film, m.viewings)
        const [has] = await db.query('select 1 as x from entries where user_id=$1 and film_id=$2', [me.id, film])
        if (has) { skipped++; continue }
        const stars = [1, 2, 3, 4, 5].includes(m.stars) ? m.stars : 0
        await writeEntry(db.query, me.id, film, {
          status: m.status === 'watched' || m.watched || stars || m.viewings?.length ? 'watched' : 'want',
          stars, favourite: !!m.favourite, note: String(m.note || '').slice(0, 500),
        })
        added++
      } catch (e) {
        if (!e.status) throw e
        skipped++
      }
    }
    return { added, skipped, viewings }
  }],
]
