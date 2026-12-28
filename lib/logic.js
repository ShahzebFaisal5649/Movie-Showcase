export function filterAndSort(movies, { search = '', genre = '', sort = 'rating', length = '' } = {}) {
  const term = search.trim().toLowerCase()
  const compare = {
    rating: (a, b) => b.rating - a.rating,
    year: (a, b) => (b.year || 0) - (a.year || 0),
    shortest: (a, b) => (a.runtime || Infinity) - (b.runtime || Infinity),
    mine: (a, b) => (b.stars || 0) - (a.stars || 0) || b.rating - a.rating,
    title: (a, b) => a.title.localeCompare(b.title),
  }[sort]
  return movies
    .filter((m) => (!term || `${m.title} ${m.director || ''}`.toLowerCase().includes(term)) && (!genre || m.genres.includes(genre)) && fitsLength(m, length))
    .sort(compare)
}

/** `length` is a maximum in minutes; films with no known running time never match a limit. */
export const fitsLength = (m, length) => !length || (m.runtime > 0 && m.runtime <= Number(length))

export const formatRuntime = (mins) => (mins ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m` : '')

export const genresOf = (movies) => [...new Set(movies.flatMap((m) => m.genres))].sort()

/**
 * Ranks films not yet saved by how much they share with the watchlist.
 * Genres count in proportion to how often they appear, a shared director adds
 * a bonus, and rating breaks near ties. Returns [] for an empty watchlist.
 */
export function recommend(movies, watchlist, limit = 4) {
  if (!watchlist.length) return []
  const saved = new Set(watchlist.map((m) => m.id))
  const weight = {}
  // Films you scored higher (1 to 5 stars) pull harder; unscored films count as 3.
  for (const m of watchlist) for (const g of m.genres) weight[g] = (weight[g] || 0) + (m.stars || 3) / 3 / watchlist.length

  return movies
    .filter((m) => !saved.has(m.id))
    .map((movie) => {
      const shared = movie.genres.filter((g) => weight[g])
      const sameDirector = movie.director && watchlist.find((w) => w.director === movie.director)
      const affinity = shared.reduce((sum, g) => sum + weight[g], 0) + (sameDirector ? 1 : 0)
      const reason = sameDirector ? `Also by ${movie.director}` : `Because you like ${shared.slice(0, 2).join(' and ')}`
      return { movie, affinity, score: affinity + movie.rating / 20, reason }
    })
    .filter((r) => r.affinity > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

export function toggleSaved(watchlist, movie) {
  return watchlist.some((m) => m.id === movie.id)
    ? watchlist.filter((m) => m.id !== movie.id)
    : [...watchlist, movie]
}

export const byDecade = (movies, decade) => movies.filter((m) => m.year >= decade && m.year < decade + 10)

export function watchStats(watchlist) {
  const counts = {}
  for (const m of watchlist) for (const g of m.genres) counts[g] = (counts[g] || 0) + 1
  return {
    saved: watchlist.length,
    watched: watchlist.filter((m) => m.watched).length,
    average: watchlist.length ? watchlist.reduce((sum, m) => sum + m.rating, 0) / watchlist.length : 0,
    minutesLeft: watchlist.reduce((sum, m) => sum + (m.watched ? 0 : m.runtime || 0), 0),
    topGenre: Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || null,
  }
}

export const toggleWatched = (watchlist, id) => watchlist.map((m) => (m.id === id ? { ...m, watched: !m.watched } : m))

export const trailerUrl = (m) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${m.title} ${m.year || ''} official trailer`)}`

export const setStars = (watchlist, id, stars) => watchlist.map((m) => (m.id === id ? { ...m, stars, watched: stars ? true : m.watched } : m))

export const setNote = (watchlist, id, note) => watchlist.map((m) => (m.id === id ? { ...m, note: note.slice(0, 280) } : m))

const POSTER_HOST = 'https://image.tmdb.org/'

/** Keeps only well formed entries from storage or an imported file. */
export function cleanWatchlist(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  return list.filter((m) => {
    if (!m || typeof m.id !== 'string' || typeof m.title !== 'string' || !Array.isArray(m.genres) || seen.has(m.id)) return false
    seen.add(m.id)
    return true
  }).map((m) => ({
    ...m,
    rating: Number(m.rating) || 0,
    poster: typeof m.poster === 'string' && m.poster.startsWith(POSTER_HOST) ? m.poster : null,
    overview: String(m.overview || ''),
    note: String(m.note || '').slice(0, 280),
    stars: [1, 2, 3, 4, 5].includes(m.stars) ? m.stars : 0,
  }))
}
