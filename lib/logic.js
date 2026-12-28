export function filterAndSort(movies, { search = '', genre = '', sort = 'rating' } = {}) {
  const term = search.trim().toLowerCase()
  const compare = {
    rating: (a, b) => b.rating - a.rating,
    year: (a, b) => (b.year || 0) - (a.year || 0),
    title: (a, b) => a.title.localeCompare(b.title),
  }[sort]
  return movies
    .filter((m) => (!term || `${m.title} ${m.director || ''}`.toLowerCase().includes(term)) && (!genre || m.genres.includes(genre)))
    .sort(compare)
}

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
  for (const m of watchlist) for (const g of m.genres) weight[g] = (weight[g] || 0) + 1 / watchlist.length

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
