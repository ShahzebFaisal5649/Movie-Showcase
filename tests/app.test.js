import { test } from 'node:test'
import assert from 'node:assert/strict'
import { byDecade, filterAndSort, recommend, toggleSaved, toggleWatched, watchStats } from '../lib/logic.js'
import { CATALOG } from '../lib/catalog.js'
import handler, { toMovie } from '../api/movies.js'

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

const call = async (env, fetchImpl) => {
  const realKey = process.env.TMDB_API_KEY
  const realFetch = globalThis.fetch
  if (env) process.env.TMDB_API_KEY = env
  else delete process.env.TMDB_API_KEY
  if (fetchImpl) globalThis.fetch = fetchImpl
  const res = { setHeader() {}, end(body) { this.body = body } }
  try {
    await handler({ method: 'GET' }, res)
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
