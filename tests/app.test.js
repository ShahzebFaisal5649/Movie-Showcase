import { test } from 'node:test'
import assert from 'node:assert/strict'
import { byDecade, cleanWatchlist, filterAndSort, formatRuntime, recommend, setStars, toggleSaved, toggleWatched, watchStats } from '../lib/logic.js'
import { CATALOG } from '../lib/catalog.js'
import handler, { toDetails, toMovie } from '../api/movies.js'

const find = (title) => CATALOG.find((m) => m.title === title)

test('search, genre filter and sorting work together', () => {
  assert.deepEqual(filterAndSort(CATALOG, { search: 'nolan', sort: 'year' }).map((m) => m.title), ['Interstellar', 'Inception', 'The Dark Knight'])
  assert.ok(filterAndSort(CATALOG, { genre: 'Crime' }).every((m) => m.genres.includes('Crime')))
  assert.equal(filterAndSort(CATALOG)[0].title, 'The Shawshank Redemption')
  assert.ok(byDecade(CATALOG, 1990).every((m) => m.year >= 1990 && m.year <= 1999))
})

test('recommendations follow the watchlist and skip saved films', () => {
  assert.deepEqual(recommend(CATALOG, []), [])
  const picks = recommend(CATALOG, [find('Inception')])
  assert.equal(picks[0].reason, 'Also by Christopher Nolan')
  assert.ok(picks.every((p) => p.movie.title !== 'Inception'))
})

test('watched flags feed the watchlist stats', () => {
  const list = toggleWatched([find('Inception'), find('Interstellar')], 'inception')
  const stats = watchStats(list)
  assert.deepEqual([stats.saved, stats.watched, stats.average.toFixed(1)], [2, 1, '8.7'])
  assert.equal(watchStats([]).topGenre, null)
})

test('toggling adds then removes', () => {
  const one = toggleSaved([], CATALOG[0])
  assert.equal(one.length, 1)
  assert.deepEqual(toggleSaved(one, CATALOG[0]), [])
})

test('TMDB rows are normalised, including missing fields', () => {
  const movie = toMovie({ id: 5, title: 'X', genre_ids: [878, 1], vote_average: 7 })
  assert.deepEqual([movie.year, movie.poster, movie.genres], [null, null, ['Science Fiction']])
})

const call = async (env, fetchImpl, url = '/api/movies') => {
  const realKey = process.env.TMDB_API_KEY
  const realFetch = globalThis.fetch
  if (env) process.env.TMDB_API_KEY = env
  else delete process.env.TMDB_API_KEY
  if (fetchImpl) globalThis.fetch = fetchImpl
  const res = { setHeader() {}, end(body) { this.body = body } }
  try {
    await handler({ method: 'GET', url }, res)
  } finally {
    globalThis.fetch = realFetch
    if (realKey === undefined) delete process.env.TMDB_API_KEY
    else process.env.TMDB_API_KEY = realKey
  }
  return res
}

test('the API never returns the key and degrades cleanly', async () => {
  assert.equal(JSON.parse((await call()).body).source, 'sample')
  const ok = await call('secret-test-key', async () => ({ ok: true, json: async () => ({ results: [{ id: 1, title: 'A' }] }) }))
  assert.equal(JSON.parse(ok.body).source, 'tmdb')
  assert.ok(!ok.body.includes('secret-test-key'))
  const bad = await call('secret-test-key', async () => ({ ok: false, status: 401 }))
  assert.equal(bad.statusCode, 502)
  assert.ok(!bad.body.includes('secret-test-key'))
})

test('running time limits and stars', () => {
  assert.ok(filterAndSort(CATALOG, { length: 120 }).every((m) => m.runtime <= 120))
  assert.equal(filterAndSort(CATALOG, { sort: 'shortest' })[0].title, 'Whiplash')
  assert.equal(formatRuntime(106), '1h 46m')
  const list = setStars([find('Whiplash')], 'whiplash', 5)
  assert.deepEqual([list[0].stars, list[0].watched, watchStats(list).minutesLeft], [5, true, 0])
})

test('imported watchlists are cleaned', () => {
  const [ok, ...rest] = cleanWatchlist([
    { id: 'a', title: 'A', genres: [], poster: 'https://evil.example/x.png', stars: 9 },
    { id: 'a', title: 'duplicate', genres: [] },
    { id: 'b' },
  ])
  assert.deepEqual([rest.length, ok.poster, ok.stars, ok.rating], [0, null, 0, 0])
  assert.deepEqual(cleanWatchlist({}), [])
})

test('details, search and bad ids are handled server side', async () => {
  const details = toDetails({ runtime: 100, credits: { crew: [{ job: 'Director', name: 'D' }] }, videos: { results: [{ site: 'YouTube', type: 'Trailer', key: 'abc123XYZ' }] } })
  assert.deepEqual([details.director, details.trailer], ['D', 'https://www.youtube.com/watch?v=abc123XYZ'])
  assert.equal((await call('k', async () => assert.fail('must not fetch'), '/api/movies?id=../x')).statusCode, 400)
  let requested
  const res = await call('k', async (url) => { requested = url; return { ok: true, json: async () => ({ results: [] }) } }, '/api/movies?q=heat')
  assert.ok(requested.includes('search/movie') && requested.includes('query=heat') && !res.body.includes('api_key'))
})
