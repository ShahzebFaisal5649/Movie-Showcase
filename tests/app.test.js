import { test } from 'node:test'
import assert from 'node:assert/strict'
import { filterAndSort, recommend, toggleSaved } from '../lib/logic.js'
import { SAMPLE_MOVIES } from '../lib/sample.js'
import handler, { toMovie } from '../api/movies.js'

const find = (title) => SAMPLE_MOVIES.find((m) => m.title === title)

test('search, genre filter and sorting work together', () => {
  assert.deepEqual(filterAndSort(SAMPLE_MOVIES, { search: 'ellison', sort: 'year' }).map((m) => m.title), ['Signal Nine', 'The Glass Orbit'])
  assert.ok(filterAndSort(SAMPLE_MOVIES, { genre: 'Crime' }).every((m) => m.genres.includes('Crime')))
  assert.equal(filterAndSort(SAMPLE_MOVIES)[0].title, 'The Glass Orbit')
})

test('recommendations follow the watchlist and skip saved films', () => {
  assert.deepEqual(recommend(SAMPLE_MOVIES, []), [])
  const picks = recommend(SAMPLE_MOVIES, [find('The Glass Orbit')])
  assert.equal(picks[0].movie.title, 'Signal Nine')
  assert.equal(picks[0].reason, 'Also by Mara Ellison')
  assert.ok(picks.every((p) => p.movie.title !== 'The Glass Orbit'))
})

test('toggling adds then removes', () => {
  const one = toggleSaved([], SAMPLE_MOVIES[0])
  assert.equal(one.length, 1)
  assert.deepEqual(toggleSaved(one, SAMPLE_MOVIES[0]), [])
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
