// A person's own watchlist, ratings, notes and diary.
import { fail, v, rateLimit } from '../lib.js'
import { usableFilm } from '../films.js'
import { addCustom } from './films.js'

const ENTRY = 'film_id, status, stars, favourite, note, updated_at'

async function readLibrary(q, userId) {
  return {
    entries: await q(`select ${ENTRY} from entries where user_id=$1 order by updated_at desc`, [userId]),
    diary: await q('select id, film_id, watched_on, rewatch from diary where user_id=$1 order by watched_on desc, id desc', [userId]),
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
    const film = await usableFilm(ctx, body.film_id)
    return db.tx(async (q) => {
      const [before] = await q('select 1 as x from diary where user_id=$1 and film_id=$2 limit 1', [me.id, film])
      const [same] = await q('select 1 as x from diary where user_id=$1 and film_id=$2 and watched_on=$3', [me.id, film, day])
      if (same) fail(409, 'That viewing is already in your diary.')
      await q('insert into diary (user_id, film_id, watched_on, rewatch) values ($1,$2,$3,$4)', [me.id, film, day, body.rewatch ?? !!before])
      const change = { status: 'watched' }
      if (body.stars) change.stars = v.int(body.stars, 'Rating', 0, 5)
      return { entry: await writeEntry(q, me.id, film, change) }
    })
  }],

  ['DELETE', '/diary/:id', async ({ db, me, params }) => {
    const rows = await db.query('delete from diary where id=$1 and user_id=$2 returning id', [v.id(params.id, 'Viewing'), me.id])
    if (!rows.length) fail(404, 'Viewing was not found.')
    return { ok: true }
  }],

  // Accepts an exported file (and the list earlier versions kept in the browser). Existing entries are kept.
  ['POST', '/import', async (ctx) => {
    const { db, me, body } = ctx
    await rateLimit(db, `import:${me.id}`, 10, 3600)
    const films = Array.isArray(body.films) ? body.films.slice(0, 500) : []
    if (!films.length) fail(400, 'No films found in that file.')
    let added = 0, skipped = 0
    for (const m of films) {
      try {
        if (!m || typeof m !== 'object') { skipped++; continue }
        let film
        try { film = await usableFilm(ctx, m.id) } catch { film = await addCustom(db.query, me, m) }
        const [has] = await db.query('select 1 as x from entries where user_id=$1 and film_id=$2', [me.id, film])
        if (has) { skipped++; continue }
        const stars = [1, 2, 3, 4, 5].includes(m.stars) ? m.stars : 0
        await writeEntry(db.query, me.id, film, {
          status: m.status === 'watched' || m.watched || stars ? 'watched' : 'want',
          stars, favourite: !!m.favourite, note: String(m.note || '').slice(0, 500),
        })
        added++
      } catch (e) {
        if (!e.status) throw e
        skipped++
      }
    }
    return { added, skipped }
  }],
]
