export function filterAndSort(movies, { search = '', genre = '', sort = 'rating', length = '', decade = '' } = {}) {
  const term = search.trim().toLowerCase()
  const compare = {
    rating: (a, b) => b.rating - a.rating || a.title.localeCompare(b.title),
    year: (a, b) => (b.year || 0) - (a.year || 0),
    oldest: (a, b) => (a.year || 9999) - (b.year || 9999),
    shortest: (a, b) => (a.runtime || Infinity) - (b.runtime || Infinity),
    mine: (a, b) => (b.stars || 0) - (a.stars || 0) || b.rating - a.rating,
    title: (a, b) => a.title.localeCompare(b.title),
    added: (a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')),
  }[sort]
  return movies
    .filter((m) => (!term || `${m.title} ${m.director || ''}`.toLowerCase().includes(term)) && (!genre || m.genres.includes(genre)) && fitsLength(m, length) && inDecade(m, decade))
    .sort(compare)
}

/** `length` is a maximum in minutes; films with no known running time never match a limit. */
export const fitsLength = (m, length) => !length || (m.runtime > 0 && m.runtime <= Number(length))
export const inDecade = (m, decade) => !decade || (m.year >= Number(decade) && m.year < Number(decade) + 10)
export const byDecade = (movies, decade) => movies.filter((m) => inDecade(m, decade))
export const formatRuntime = (mins) => (mins ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m` : '')
export const genresOf = (movies) => [...new Set(movies.flatMap((m) => m.genres))].sort()
export const trailerUrl = (m) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${m.title} ${m.year || ''} official trailer`)}`

/** One number for ranking, out of 10: the collection score, otherwise the members' average doubled. */
export const ranking = (m) => m.score ?? (m.average ? m.average * 2 : 0)

/**
 * Ranks films not yet saved by how much they share with the saved ones.
 * Genres count in proportion to how often they appear, a shared director adds
 * a bonus, and rating breaks near ties. Returns [] when nothing is saved.
 */
export function recommend(movies, saved, limit = 4) {
  if (!saved.length) return []
  const have = new Set(saved.map((m) => m.id))
  const weight = {}
  // Films you scored higher (1 to 5 stars) pull harder; unscored films count as 3.
  for (const m of saved) for (const g of m.genres) weight[g] = (weight[g] || 0) + (m.stars || 3) / 3 / saved.length
  return movies
    .filter((m) => !have.has(m.id))
    .map((movie) => {
      const shared = movie.genres.filter((g) => weight[g]).sort((a, b) => weight[b] - weight[a])
      const sameDirector = movie.director && saved.find((w) => w.director === movie.director)
      const affinity = shared.reduce((sum, g) => sum + weight[g], 0) + (sameDirector ? 1 : 0)
      const reason = sameDirector ? `Also by ${movie.director}` : `Because you like ${shared.slice(0, 2).join(' and ')}`
      return { movie, affinity, score: affinity + (movie.rating || 0) / 20, reason }
    })
    .filter((r) => r.affinity > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

const tally = (values) => {
  const counts = new Map()
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
}

/**
 * Viewing figures. Every diary row is a viewing; a film marked watched with no diary
 * row counts once. `today` is a YYYY-MM-DD string.
 */
export function libraryStats(films, entries, diary, today) {
  const byId = new Map(films.map((f) => [f.id, f]))
  const logged = new Set(diary.map((d) => d.film_id))
  const seen = entries.filter((e) => e.status === 'watched' && byId.has(e.film_id))
  const viewings = [...diary.map((d) => byId.get(d.film_id)), ...seen.filter((e) => !logged.has(e.film_id)).map((e) => byId.get(e.film_id))].filter(Boolean)
  const unique = [...new Set(viewings)]
  const rated = entries.filter((e) => e.stars > 0)
  const [year, month] = today.split('-').map(Number)
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 12 + i, 1))
    const key = d.toISOString().slice(0, 7)
    return { key, label: d.toLocaleString('en', { month: 'short', timeZone: 'UTC' }), count: diary.filter((v) => v.watched_on.startsWith(key)).length }
  })
  return {
    films: unique.length,
    viewings: viewings.length,
    minutes: viewings.reduce((sum, f) => sum + (f.runtime || 0), 0),
    average: rated.length ? rated.reduce((sum, e) => sum + e.stars, 0) / rated.length : 0,
    genres: tally(unique.flatMap((f) => f.genres)),
    directors: tally(unique.map((f) => f.director).filter(Boolean)),
    decades: tally(unique.filter((f) => f.year).map((f) => Math.floor(f.year / 10) * 10)).sort((a, b) => a[0] - b[0]),
    stars: [1, 2, 3, 4, 5].map((n) => rated.filter((e) => e.stars === n).length),
    months,
    thisYear: diary.filter((v) => v.watched_on.startsWith(String(year))).length,
  }
}

/** Films that suit an evening: within the time and in the mood. Falls back to nothing, never to a poor match. */
export const tonightPool = (films, { genre = '', length = '' } = {}) => films.filter((m) => fitsLength(m, length) && (!genre || m.genres.includes(genre)))

export const toCsv = (rows) => rows.map((r) => r.map((v) => {
  const s = String(v ?? '')
  // A leading = + - or @ would run as a formula in a spreadsheet.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
}).join(',')).join('\r\n')
