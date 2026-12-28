import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { handle } from '../server/app.js'
import { connectPglite, migrate, qualify } from '../server/db.js'
import { TABLES } from '../server/schema.js'
import { FILM_SEED } from '../server/catalog.js'
import { toMovie, toDetails } from '../server/tmdb.js'
import { filterAndSort, recommend, libraryStats, tonightPool, toCsv, formatRuntime } from '../public/js/logic.js'

delete process.env.TMDB_API_KEY
let db
before(async () => { db = await migrate(await connectPglite()) })
after(() => db.close())

// A tiny client with its own cookie jar.
function client(ip) {
  let cookie = ''
  return async (method, url, body) => {
    const [path, search] = url.split('?')
    const res = await handle({ method, path, body, ip, query: Object.fromEntries(new URLSearchParams(search)), headers: { cookie, 'x-requested-with': 'showcase' } }, db)
    if (res.headers['Set-Cookie']) cookie = res.headers['Set-Cookie'].split(';')[0]
    return { status: res.status, data: JSON.parse(res.body) }
  }
}

const ann = client('a'), ben = client('b'), guest = client('g')
const signup = (who, handle) => who('POST', '/signup', { name: `${handle} test`, handle, email: `${handle}@example.com`, password: 'a-long-password' })
let recovery, listId, reviewId, customId

test('every table is created in the movies schema and none in public', async () => {
  const rows = await db.query("select table_schema, table_name from information_schema.tables where table_schema not in ('pg_catalog','information_schema')")
  assert.deepEqual(rows.filter((r) => r.table_schema === 'public'), [])
  assert.deepEqual(rows.filter((r) => r.table_schema === 'movies').map((r) => r.table_name).sort(), [...TABLES].sort())
  assert.equal(qualify('select 1 from films join users u on u.id=1'), 'select 1 from movies.films join movies.users u on u.id=1')
  await migrate(db)
  assert.equal((await db.query('select count(*)::int as n from films'))[0].n, FILM_SEED.length)
})

test('catalogue is readable without an account and has no duplicate ids', async () => {
  assert.equal(new Set(FILM_SEED.map((f) => f.id)).size, FILM_SEED.length)
  const res = await guest('GET', '/films')
  assert.equal(res.data.films.length, FILM_SEED.length)
  assert.equal(res.data.tmdb, false)
  assert.equal((await guest('GET', '/library')).status, 401)
  assert.deepEqual((await guest('GET', '/tmdb')).data, { enabled: false, movies: [] })
})

test('sign up, sign in, hashed passwords, CSRF header', async () => {
  const res = await signup(ann, 'ann')
  assert.equal(res.status, 200)
  recovery = res.data.recovery
  assert.equal((await signup(ben, 'ben')).status, 200)
  const [row] = await db.query("select password_hash, recovery_hash from users where handle='ann'")
  assert.match(row.password_hash, /^scrypt\$/)
  assert.notEqual(row.recovery_hash, recovery)
  assert.equal((await signup(client('z'), 'ann')).status, 409)
  assert.equal((await client('z')('POST', '/signin', { email: 'ann@example.com', password: 'wrong-password' })).status, 401)
  assert.equal((await handle({ method: 'POST', path: '/signin', headers: {}, body: {} }, db)).status, 403)
  assert.equal((await ann('GET', '/me')).data.user.handle, 'ann')
  assert.equal((await ann('GET', '/me')).data.user.password_hash, undefined)
})

test('sign in attempts are rate limited in the database', async () => {
  let last
  for (let i = 0; i < 10; i++) last = await client('flood')('POST', '/signin', { email: 'ann@example.com', password: 'nope-nope' })
  assert.equal(last.status, 429)
})

test('watchlist, ratings, notes and diary persist and stay private to their owner', async () => {
  assert.equal((await ann('PUT', '/library/inception', { status: 'want' })).data.entry.status, 'want')
  const rated = (await ann('PUT', '/library/inception', { stars: 4 })).data.entry
  assert.deepEqual([rated.status, rated.stars], ['watched', 4])
  await ann('PUT', '/library/inception', { note: 'secret note', favourite: true })
  assert.equal((await ann('PUT', '/library/inception', { stars: 9 })).status, 400)
  assert.equal((await ann('PUT', '/library/not-a-film', { status: 'want' })).status, 404)
  assert.equal((await ann('PUT', '/library/tmdb-550', { status: 'want' })).status, 404)
  assert.equal((await ann('POST', '/diary', { film_id: 'inception', watched_on: '2024-03-02' })).status, 200)
  assert.equal((await ann('POST', '/diary', { film_id: 'inception', watched_on: '2024-03-02' })).status, 409)
  assert.equal((await ann('POST', '/diary', { film_id: 'inception', watched_on: '2999-01-01' })).status, 400)
  assert.equal((await ann('POST', '/diary', { film_id: 'inception', watched_on: '2024-02-31' })).status, 400)
  await ann('POST', '/diary', { film_id: 'inception', watched_on: '2024-05-09' })
  const mine = (await ann('GET', '/library')).data
  assert.equal(mine.entries[0].note, 'secret note')
  assert.deepEqual(mine.diary.map((d) => d.rewatch), [true, false])
  assert.deepEqual((await ben('GET', '/library')).data, { entries: [], diary: [] })
  assert.equal((await ben('DELETE', `/diary/${mine.diary[0].id}`)).status, 404)
  assert.ok(!JSON.stringify((await ben('GET', '/users/ann')).data).includes('secret note'))
  await ann('PUT', '/library/alien', { status: 'want' })
  assert.equal((await ann('PUT', '/library/alien', { status: null })).data.entry, null)
})

test('community rating is the average of member ratings', async () => {
  await ben('PUT', '/library/inception', { stars: 3 })
  const film = (await guest('GET', '/films/inception')).data.film
  assert.deepEqual([film.average, film.members], [3.5, 2])
})

test('custom films are private until their owner lists them', async () => {
  customId = (await ann('POST', '/films', { title: 'Home Movie', year: 2001, poster: 'https://evil.example/x.jpg', genres: ['Drama'] })).data.id
  assert.equal((await ann('POST', '/films', { title: 'home movie', year: 2001 })).data.id, customId)
  assert.equal((await ann('GET', `/films/${customId}`)).data.film.poster, null)
  assert.equal((await ben('GET', `/films/${customId}`)).status, 404)
  assert.equal((await ben('PUT', `/library/${customId}`, { status: 'want' })).status, 404)
  assert.ok(!(await ben('GET', '/films')).data.films.some((f) => f.id === customId))
})

test('reviews: one per person, likes, reports hide, only the author edits', async () => {
  assert.equal((await ann('PUT', '/films/inception/review', { body: 'A fine puzzle.' })).status, 200)
  await ann('PUT', '/films/inception/review', { body: 'A fine puzzle, twice.', spoiler: true })
  const [review] = (await ben('GET', '/films/inception/reviews')).data.reviews
  reviewId = review.id
  assert.deepEqual([review.body, review.spoiler, review.stars, review.mine], ['A fine puzzle, twice.', true, 4, false])
  assert.equal((await ann('POST', `/reviews/${reviewId}/like`, {})).status, 400)
  await ben('POST', `/reviews/${reviewId}/like`, {})
  await ben('POST', `/reviews/${reviewId}/like`, {})
  assert.equal((await ben('GET', '/films/inception/reviews')).data.reviews[0].likes, 1)
  assert.equal((await ben('DELETE', `/reviews/${reviewId}`)).status, 404)
  await ben('POST', `/reviews/${reviewId}/report`, {})
  assert.equal((await ben('GET', '/films/inception/reviews')).data.reviews.length, 0)
  assert.equal((await guest('GET', '/films/inception/reviews')).data.reviews.length, 1)
})

test('lists: visibility, ownership, ordering', async () => {
  listId = (await ann('POST', '/lists', { title: 'Double bill', visibility: 'private' })).data.id
  for (const f of ['inception', 'alien', customId]) assert.equal((await ann('POST', `/lists/${listId}/films`, { film_id: f })).status, 200)
  assert.equal((await ben('GET', `/lists/${listId}`)).status, 404)
  assert.equal((await ben('POST', `/lists/${listId}/films`, { film_id: 'alien' })).status, 404)
  assert.equal((await ben('DELETE', `/lists/${listId}`)).status, 404)
  await ann('PUT', `/lists/${listId}/order`, { films: [customId, 'alien', 'inception'] })
  await ann('PATCH', `/lists/${listId}`, { title: 'Double bill', visibility: 'public' })
  const seen = (await ben('GET', `/lists/${listId}`)).data
  assert.deepEqual(seen.films.map((f) => f.id), [customId, 'alien', 'inception'])
  assert.equal(seen.list.mine, false)
  assert.equal((await ben('GET', `/films/${customId}`)).status, 200)
  assert.equal((await guest('GET', '/lists')).data.community.length, 1)
})

test('follow, feed, notifications and private profiles', async () => {
  assert.equal((await ben('POST', '/users/ben/follow', {})).status, 400)
  await ben('POST', '/users/ann/follow', {})
  const feed = (await ben('GET', '/feed')).data.items
  assert.deepEqual([...new Set(feed.map((i) => i.kind))].sort(), ['list', 'watched'])
  const notes = (await ann('GET', '/notifications')).data.items
  assert.deepEqual(notes.map((n) => n.kind).sort(), ['follow', 'like'])
  assert.equal((await ann('GET', '/me')).data.unread, 2)
  await ann('POST', '/notifications/read', {})
  assert.equal((await ann('GET', '/me')).data.unread, 0)
  assert.equal((await ben('GET', '/people?q=%25')).data.people.length, 0)
  await ann('PATCH', '/me', { name: 'Ann', handle: 'ann', is_public: false })
  assert.equal((await ben('GET', '/users/ann')).status, 404)
  assert.equal((await ben('GET', '/feed')).data.items.length, 0)
  assert.equal((await guest('GET', '/films/inception/reviews')).data.reviews.length, 0)
  assert.equal((await ann('GET', '/users/ann')).status, 200)
  assert.equal((await ben('PATCH', '/me', { name: 'Ben', handle: 'ann' })).status, 409)
})

test('import accepts the old saved list and keeps existing entries', async () => {
  const res = await ben('POST', '/import', { films: [
    { id: 'inception', title: 'Inception', stars: 1 },
    { id: 'the-godfather', title: 'The Godfather', watched: true, stars: 5, note: 'x'.repeat(900), genres: [] },
    { id: 'tmdb-99', title: 'Imported Film', year: 1999, genres: ['Drama'] },
    null, { id: 'bad' },
  ] })
  assert.deepEqual(res.data, { added: 2, skipped: 3 })
  const { entries } = (await ben('GET', '/library')).data
  assert.equal(entries.find((e) => e.film_id === 'inception').stars, 3)
  assert.equal(entries.find((e) => e.film_id === 'the-godfather').note.length, 500)
})

test('password change, recovery code, sign out and account deletion', async () => {
  assert.equal((await ann('POST', '/password', { current: 'wrong', password: 'another-password' })).status, 400)
  const other = client('other')
  await other('POST', '/signin', { email: 'ann@example.com', password: 'a-long-password' })
  assert.equal((await ann('POST', '/password', { current: 'a-long-password', password: 'another-password' })).status, 200)
  assert.equal((await other('GET', '/library')).status, 401)
  assert.equal((await client('r')('POST', '/recover', { email: 'ann@example.com', code: 'guess', password: 'third-password' })).status, 401)
  assert.equal((await other('POST', '/recover', { email: 'ann@example.com', code: recovery, password: 'third-password' })).status, 200)
  assert.equal((await client('r')('POST', '/recover', { email: 'ann@example.com', code: recovery, password: 'x'.repeat(9) })).status, 401)
  assert.equal((await ann('GET', '/library')).status, 401)
  assert.equal((await other('POST', '/account/delete', { password: 'third-password' })).status, 200)
  assert.equal((await db.query('select count(*)::int as n from lists'))[0].n, 0)
  assert.equal((await db.query('select count(*)::int as n from films where owner_id is not null'))[0].n, 1)
  await ben('POST', '/signout', {})
  assert.equal((await ben('GET', '/library')).status, 401)
})

test('TMDB data is mapped, fetched server side and never leaks the key', async () => {
  const m = toMovie({ id: 7, title: 'T', release_date: '1999-03-30', vote_average: 8.24, genre_ids: [28, 878, 999], poster_path: '/a.jpg' })
  assert.deepEqual(m.genres, ['Action', 'Science Fiction'])
  assert.deepEqual([m.id, m.year, m.score], ['tmdb-7', 1999, 8.2])
  assert.equal(toDetails({ videos: { results: [{ site: 'YouTube', type: 'Trailer', key: '<script>' }] } }).trailer, null)

  const original = globalThis.fetch
  process.env.TMDB_API_KEY = 'test-key'
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ id: 550, title: 'Server Title', release_date: '1999-10-15', genres: [{ id: 18 }], runtime: 139, results: [] }) })
  try {
    const cat = client('cat')
    await signup(cat, 'cat')
    assert.equal((await cat('PUT', '/library/tmdb-550', { status: 'want', title: 'Forged' })).status, 200)
    const film = (await cat('GET', '/films')).data.films.find((f) => f.id === 'tmdb-550')
    assert.deepEqual([film.title, film.runtime, film.genres], ['Server Title', 139, ['Drama']])
    assert.ok(!JSON.stringify((await cat('GET', '/tmdb?q=heat')).data).includes('test-key'))
    globalThis.fetch = async () => ({ ok: false, status: 401 })
    assert.equal((await cat('GET', '/tmdb?q=heat')).status, 502)
  } finally {
    globalThis.fetch = original
    delete process.env.TMDB_API_KEY
  }
})

test('sorting, filtering, recommendations, statistics and CSV', () => {
  const films = [
    { id: 'a', title: 'A', year: 1994, runtime: 100, genres: ['Drama'], director: 'X', rating: 8 },
    { id: 'b', title: 'B', year: 2001, runtime: 190, genres: ['Drama', 'Crime'], director: 'Y', rating: 9 },
    { id: 'c', title: 'C', year: 2005, genres: ['Comedy'], director: 'X', rating: 7 },
  ]
  assert.deepEqual(filterAndSort(films).map((f) => f.id), ['b', 'a', 'c'])
  assert.deepEqual(filterAndSort(films, { length: '120' }).map((f) => f.id), ['a'])
  assert.deepEqual(filterAndSort(films, { decade: '2000', search: 'x' }).map((f) => f.id), ['c'])
  assert.deepEqual(recommend(films, [films[0]]).map((r) => r.movie.id), ['b', 'c'])
  assert.deepEqual(recommend(films, []), [])
  assert.deepEqual(tonightPool(films, { genre: 'Drama', length: '120' }).map((f) => f.id), ['a'])
  const s = libraryStats(films, [{ film_id: 'a', status: 'watched', stars: 4 }, { film_id: 'b', status: 'watched', stars: 0 }],
    [{ film_id: 'a', watched_on: '2026-01-02' }, { film_id: 'a', watched_on: '2026-03-02' }], '2026-03-10')
  assert.deepEqual([s.films, s.viewings, s.minutes, s.average, s.thisYear], [2, 3, 390, 4, 2])
  assert.deepEqual(s.months.at(-1), { key: '2026-03', label: 'Mar', count: 1 })
  assert.equal(toCsv([['=HYPERLINK(1)', 'a"b']]), `"'=HYPERLINK(1)","a""b"`)
  assert.equal(formatRuntime(125), '2h 05m')
})
