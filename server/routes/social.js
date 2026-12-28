// Member profiles, following, the activity feed and notifications.
import { fail, v, rateLimit, notify } from '../lib.js'
import { FILM_COLUMNS, COMMUNITY } from '../films.js'

async function visibleUser(db, me, handle) {
  const [user] = await db.query('select id, handle, name, bio, is_public, created_at from users where handle=$1', [String(handle).toLowerCase()])
  if (!user || (!user.is_public && user.id !== me?.id)) fail(404, 'No public profile with that username.')
  return user
}

export default [
  ['GET', '/people', async ({ db, me, query }) => {
    const term = `%${String(query.q || '').trim().slice(0, 40).replace(/[\\%_]/g, '\\$&')}%`
    const people = await db.query(
      `select u.handle, u.name, u.bio,
        (select count(*)::int from entries e where e.user_id=u.id and e.status='watched') as watched,
        (select count(*)::int from follows f where f.followee_id=u.id) as followers,
        exists (select 1 from follows f where f.followee_id=u.id and f.follower_id=$1) as following
       from users u where u.is_public and u.id<>$1 and (u.name ilike $2 or u.handle ilike $2)
       order by followers desc, watched desc, u.id desc limit 40`, [me?.id ?? 0, term])
    return { people }
  }, { public: true }],

  ['GET', '/users/:handle', async ({ db, me, params }) => {
    const user = await visibleUser(db, me, params.handle)
    const films = await db.query(
      `select ${FILM_COLUMNS}, e.status, e.stars, e.favourite from entries e join films f on f.id=e.film_id ${COMMUNITY}
       where e.user_id=$1 and (f.owner_id is null or f.owner_id=$2) order by e.updated_at desc limit 500`, [user.id, me?.id ?? 0])
    const lists = await db.query(
      `select l.id, l.title, (select count(*)::int from list_items i where i.list_id=l.id) as count,
        (select coalesce(json_agg(p.poster), '[]') from (select f.poster from list_items i join films f on f.id=i.film_id
          where i.list_id=l.id order by i.position limit 4) p) as posters
       from lists l where l.user_id=$1 and l.visibility='public' order by l.updated_at desc`, [user.id])
    const [counts] = await db.query(
      `select (select count(*)::int from follows where followee_id=$1) as followers,
        (select count(*)::int from follows where follower_id=$1) as following,
        exists (select 1 from follows where followee_id=$1 and follower_id=$2) as followed`, [user.id, me?.id ?? 0])
    const { id, ...rest } = user
    return { user: { ...rest, mine: id === me?.id }, films, lists, ...counts }
  }, { public: true }],

  ['POST', '/users/:handle/follow', async ({ db, me, params, body }) => {
    await rateLimit(db, `follow:${me.id}`, 120, 3600)
    const user = await visibleUser(db, me, params.handle)
    if (user.id === me.id) fail(400, 'You cannot follow yourself.')
    if (body.on === false) await db.query('delete from follows where follower_id=$1 and followee_id=$2', [me.id, user.id])
    else {
      await db.query('insert into follows (follower_id, followee_id) values ($1,$2) on conflict do nothing', [me.id, user.id])
      await notify(db.query, user.id, me.id, 'follow')
    }
    return { ok: true }
  }],

  ['GET', '/feed', async ({ db, me }) => {
    const items = await db.query(
      `with who as (select u.id, u.handle, u.name from follows w join users u on u.id=w.followee_id where w.follower_id=$1 and u.is_public)
       select * from (
         select 'watched' as kind, w.handle, w.name, f.id as film_id, f.title, f.poster, d.created_at as at, coalesce(e.stars,0)::int as stars, null as text, null as list_id
           from diary d join who w on w.id=d.user_id join films f on f.id=d.film_id and f.owner_id is null
           left join entries e on e.user_id=d.user_id and e.film_id=d.film_id
         union all
         select 'review', w.handle, w.name, f.id, f.title, f.poster, r.updated_at, 0, case when r.spoiler then null else left(r.body, 200) end, null
           from reviews r join who w on w.id=r.user_id join films f on f.id=r.film_id and f.owner_id is null
           where (select count(*) from review_reports p where p.review_id=r.id) < 3
             and not exists (select 1 from review_reports p where p.review_id=r.id and p.user_id=$1)
         union all
         select 'list', w.handle, w.name, null, l.title, null, l.updated_at, 0, l.description, l.id
           from lists l join who w on w.id=l.user_id where l.visibility='public'
       ) a order by at desc limit 40`, [me.id])
    return { items }
  }],

  ['GET', '/notifications', async ({ db, me }) => ({
    items: await db.query(
      `select n.id, n.kind, n.ref, n.seen, n.created_at, u.handle, u.name, f.title
       from notifications n join users u on u.id=n.actor_id left join films f on f.id=n.ref
       where n.user_id=$1 order by n.created_at desc limit 50`, [me.id]),
  })],

  ['POST', '/notifications/read', async ({ db, me, body }) => {
    if (body.id) await db.query('update notifications set seen=true where user_id=$1 and id=$2', [me.id, v.id(body.id)])
    else await db.query('update notifications set seen=true where user_id=$1', [me.id])
    return { ok: true }
  }],
]
