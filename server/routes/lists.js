import { fail, v, rateLimit, newToken } from '../lib.js'
import { usableFilm, FILM_COLUMNS, COMMUNITY } from '../films.js'

const SELECT = `select l.id, l.title, l.description, l.visibility, l.updated_at, l.user_id, u.handle, u.name,
    (select count(*)::int from list_items i where i.list_id=l.id) as count,
    (select coalesce(json_agg(p.poster), '[]') from (select f.poster from list_items i join films f on f.id=i.film_id
      where i.list_id=l.id order by i.position limit 4) p) as posters
  from lists l join users u on u.id=l.user_id`

const present = (me) => ({ user_id, ...l }) => ({ ...l, mine: user_id === me?.id })

async function own(db, me, id) {
  const [row] = await db.query('select * from lists where id=$1 and user_id=$2', [id, me.id])
  return row || fail(404, 'List was not found.')
}

const fields = (body) => ({
  title: v.str(body.title, 'Title', { min: 2, max: 80 }),
  description: v.opt(body.description, 'Description', 400),
  visibility: v.oneOf(body.visibility || 'public', ['public', 'link', 'private'], 'Visibility'),
})

export default [
  ['GET', '/lists', async ({ db, me }) => ({
    mine: me ? (await db.query(`${SELECT} where l.user_id=$1 order by l.updated_at desc`, [me.id])).map(present(me)) : [],
    community: (await db.query(`${SELECT} where l.visibility='public' and u.is_public and l.user_id<>$1
      and exists (select 1 from list_items i where i.list_id=l.id) order by l.updated_at desc limit 30`, [me?.id ?? 0])).map(present(me)),
  }), { public: true }],

  ['GET', '/lists/:id', async ({ db, me, params }) => {
    const [list] = await db.query(`${SELECT} where l.id=$1`, [params.id])
    if (!list || (list.visibility === 'private' && list.user_id !== me?.id)) fail(404, 'This list does not exist or is private.')
    const films = await db.query(`select ${FILM_COLUMNS} from list_items i join films f on f.id=i.film_id ${COMMUNITY}
      where i.list_id=$1 order by i.position`, [list.id])
    return { list: present(me)(list), films }
  }, { public: true }],

  ['POST', '/lists', async ({ db, me, body }) => {
    await rateLimit(db, `list:${me.id}`, 40, 3600)
    const f = fields(body)
    const [{ n }] = await db.query('select count(*)::int as n from lists where user_id=$1', [me.id])
    if (n >= 100) fail(400, 'You have reached the limit of 100 lists.')
    const id = newToken(8)
    await db.query('insert into lists (id, user_id, title, description, visibility) values ($1,$2,$3,$4,$5)', [id, me.id, f.title, f.description, f.visibility])
    return { id }
  }],

  ['PATCH', '/lists/:id', async ({ db, me, params, body }) => {
    await own(db, me, params.id)
    const f = fields(body)
    await db.query('update lists set title=$1, description=$2, visibility=$3, updated_at=now() where id=$4', [f.title, f.description, f.visibility, params.id])
    return { ok: true }
  }],

  ['DELETE', '/lists/:id', async ({ db, me, params }) => {
    await own(db, me, params.id)
    await db.query('delete from lists where id=$1', [params.id])
    return { ok: true }
  }],

  ['POST', '/lists/:id/films', async (ctx) => {
    const { db, me, params, body } = ctx
    await own(db, me, params.id)
    const film = await usableFilm(ctx, body.film_id)
    const [{ n, last }] = await db.query('select count(*)::int as n, coalesce(max(position), 0)::int as last from list_items where list_id=$1', [params.id])
    if (n >= 200) fail(400, 'A list holds up to 200 films.')
    await db.query('insert into list_items (list_id, film_id, position) values ($1,$2,$3) on conflict do nothing', [params.id, film, last + 1])
    await db.query('update lists set updated_at=now() where id=$1', [params.id])
    return { ok: true }
  }],

  ['DELETE', '/lists/:id/films/:film', async ({ db, me, params }) => {
    await own(db, me, params.id)
    await db.query('delete from list_items where list_id=$1 and film_id=$2', [params.id, params.film])
    return { ok: true }
  }],

  ['PUT', '/lists/:id/order', async ({ db, me, params, body }) => {
    await own(db, me, params.id)
    const order = Array.isArray(body.films) ? body.films.slice(0, 200) : []
    await db.tx(async (q) => {
      for (const [i, film] of order.entries()) await q('update list_items set position=$1 where list_id=$2 and film_id=$3', [i + 1, params.id, String(film)])
    })
    return { ok: true }
  }],
]
