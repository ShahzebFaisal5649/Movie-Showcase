// Film nights: a date, a shortlist to vote on and a seat for each guest. Anyone with the link can answer;
// the reply is protected by a key that only the person who sent it holds.
import { fail, v, rateLimit, newToken, sha } from '../lib.js'
import { usableFilm, FILM_COLUMNS, COMMUNITY } from '../films.js'

export const SEAT = /^[A-D][1-8]$/
const MAX_GUESTS = 60

const nightRow = async (db, id) => (await db.query(
  `select n.id, n.user_id, n.title, n.place, n.note, n.starts_at, n.picked_film, u.name as host
   from nights n join users u on u.id=n.user_id where n.id=$1`, [String(id).slice(0, 40)]))[0] || fail(404, 'This film night does not exist.')

async function hosted(db, me, id) {
  const night = await nightRow(db, id)
  if (night.user_id !== me.id) fail(404, 'This film night does not exist.')
  return night
}

const details = (body) => ({
  title: v.str(body.title, 'Title', { min: 2, max: 80 }),
  place: v.opt(body.place, 'Place', 120),
  note: v.opt(body.note, 'Note', 400),
  starts: v.when(body.starts_at),
})

async function shortlist(ctx, ids) {
  const wanted = [...new Set(Array.isArray(ids) ? ids.map(String) : [])]
  if (!wanted.length || wanted.length > 6) fail(400, 'Put between one and six films on the shortlist.')
  const out = []
  for (const id of wanted) out.push(await usableFilm(ctx, id))
  return out
}

const setFilms = async (q, night, films) => {
  await q('delete from night_films where night_id=$1', [night])
  for (const [i, film] of films.entries()) await q('insert into night_films (night_id, film_id, position) values ($1,$2,$3)', [night, film, i])
  await q('update night_guests set vote=null where night_id=$1 and vote not in (select film_id from night_films where night_id=$1)', [night])
  await q('update nights set picked_film=null where id=$1 and picked_film not in (select film_id from night_films where night_id=$1)', [night])
}

const keyOf = (ctx) => sha(String(ctx.headers['x-guest-key'] || ctx.body.key || ''))

async function view(ctx, id) {
  const { db, me } = ctx
  const { user_id, ...night } = await nightRow(db, id)
  const films = await db.query(`select ${FILM_COLUMNS} from night_films i join films f on f.id=i.film_id ${COMMUNITY}
    where i.night_id=$1 order by i.position`, [night.id])
  const rows = await db.query('select id, user_id, name, status, seat, vote, key_hash from night_guests where night_id=$1 order by id', [night.id])
  const key = keyOf(ctx)
  const guests = rows.map(({ user_id: guest, key_hash, ...g }) => ({ ...g, mine: key_hash === key || (!!me && guest === me.id) }))
  return {
    night: { ...night, mine: user_id === me?.id },
    films: films.map((f) => ({ ...f, votes: guests.filter((g) => g.vote === f.id && g.status !== 'no').length })),
    guests,
  }
}

export default [
  ['GET', '/nights', async ({ db, me }) => ({
    nights: await db.query(
      `select n.id, n.title, n.place, n.starts_at, u.name as host, n.user_id=$1 as mine,
         (select count(*)::int from night_guests g where g.night_id=n.id and g.status='yes') as going,
         (select coalesce(json_agg(p.poster), '[]') from (select f.poster from night_films i join films f on f.id=i.film_id
           where i.night_id=n.id order by i.position limit 4) p) as posters
       from nights n join users u on u.id=n.user_id
       where n.user_id=$1 or exists (select 1 from night_guests g where g.night_id=n.id and g.user_id=$1)
       order by n.starts_at desc limit 100`, [me.id]),
  })],

  ['GET', '/nights/:id', async (ctx) => view(ctx, ctx.params.id), { public: true }],

  ['POST', '/nights', async (ctx) => {
    const { db, me, body } = ctx
    await rateLimit(db, `night:${me.id}`, 30, 3600)
    const d = details(body)
    if (Date.parse(d.starts) < Date.now() - 86400000) fail(400, 'Choose a date that has not passed.')
    const films = await shortlist(ctx, body.films)
    const [{ n }] = await db.query('select count(*)::int as n from nights where user_id=$1', [me.id])
    if (n >= 100) fail(400, 'You have reached the limit of 100 film nights.')
    const id = newToken(10)
    await db.tx(async (q) => {
      await q('insert into nights (id, user_id, title, place, note, starts_at) values ($1,$2,$3,$4,$5,$6)', [id, me.id, d.title, d.place, d.note, d.starts])
      await setFilms(q, id, films)
    })
    return { id }
  }],

  ['PATCH', '/nights/:id', async (ctx) => {
    const { db, me, params, body } = ctx
    const night = await hosted(db, me, params.id)
    const d = details({ title: night.title, place: night.place, note: night.note, starts_at: new Date(night.starts_at).toISOString(), ...body })
    const films = 'films' in body ? await shortlist(ctx, body.films) : null
    await db.tx(async (q) => {
      await q('update nights set title=$1, place=$2, note=$3, starts_at=$4 where id=$5', [d.title, d.place, d.note, d.starts, night.id])
      if (films) await setFilms(q, night.id, films)
      if ('picked_film' in body) {
        if (body.picked_film && !(await q('select 1 from night_films where night_id=$1 and film_id=$2', [night.id, String(body.picked_film)])).length) fail(400, 'Pick a film from the shortlist.')
        await q('update nights set picked_film=$1 where id=$2', [body.picked_film || null, night.id])
      }
    })
    return view(ctx, night.id)
  }],

  ['DELETE', '/nights/:id', async ({ db, me, params }) => {
    const night = await hosted(db, me, params.id)
    await db.query('delete from nights where id=$1', [night.id])
    return { ok: true }
  }],

  ['POST', '/nights/:id/rsvp', async (ctx) => {
    const { db, me, body, params, ip } = ctx
    await rateLimit(db, `rsvp:${ip}`, 40, 600)
    const night = await nightRow(db, params.id)
    if (Date.parse(night.starts_at) < Date.now() - 43200000) fail(400, 'This film night has already happened.')
    const name = v.str(body.name, 'Your name', { min: 2, max: 40 })
    const status = v.oneOf(body.status || 'yes', ['yes', 'maybe', 'no'], 'Answer')
    const seat = status === 'no' || !body.seat ? null : String(body.seat)
    if (seat && !SEAT.test(seat)) fail(400, 'Choose a seat from the plan.')
    const vote = status === 'no' || !body.vote ? null : String(body.vote)
    let key = String(ctx.headers['x-guest-key'] || body.key || '')
    await db.tx(async (q) => {
      // One reply at a time for each night, so two people cannot take the same seat.
      await q('select id from nights where id=$1 for update', [night.id])
      if (vote && !(await q('select 1 from night_films where night_id=$1 and film_id=$2', [night.id, vote])).length) fail(400, 'Vote for a film on the shortlist.')
      let [mine] = key ? await q('select id from night_guests where night_id=$1 and key_hash=$2', [night.id, sha(key)]) : []
      if (!mine && me) [mine] = await q('select id from night_guests where night_id=$1 and user_id=$2', [night.id, me.id])
      if (seat) {
        const [other] = await q('select id from night_guests where night_id=$1 and seat=$2', [night.id, seat])
        if (other && other.id !== mine?.id) fail(409, `Seat ${seat} has just been taken. Choose another.`)
      }
      if (mine) {
        await q('update night_guests set name=$1, status=$2, seat=$3, vote=$4 where id=$5', [name, status, seat, vote, mine.id])
        return
      }
      const [{ n }] = await q('select count(*)::int as n from night_guests where night_id=$1', [night.id])
      if (n >= MAX_GUESTS) fail(400, 'The guest list is full.')
      key = newToken(16)
      await q('insert into night_guests (night_id, user_id, name, status, seat, vote, key_hash) values ($1,$2,$3,$4,$5,$6,$7)',
        [night.id, me?.id ?? null, name, status, seat, vote, sha(key)])
    })
    ctx.body.key = key
    return { key: key || null, ...(await view(ctx, night.id)) }
  }, { public: true }],

  ['DELETE', '/nights/:id/guests/:guest', async (ctx) => {
    const { db, me, params } = ctx
    const night = await nightRow(db, params.id)
    const guest = v.id(params.guest, 'Guest')
    const [row] = await db.query('select user_id, key_hash from night_guests where id=$1 and night_id=$2', [guest, night.id])
    const allowed = row && (night.user_id === me?.id || (me && row.user_id === me.id) || row.key_hash === keyOf(ctx))
    if (!allowed) fail(404, 'Guest was not found.')
    await db.query('delete from night_guests where id=$1', [guest])
    return view(ctx, night.id)
  }, { public: true }],
]
