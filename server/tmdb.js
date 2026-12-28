// Optional TMDB lookups. The key stays on the server (env: TMDB_API_KEY); without it the app uses its own catalogue.
const GENRES = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 18: 'Drama',
  10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance',
  878: 'Science Fiction', 10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western',
}

export function toMovie(m) {
  return {
    id: `tmdb-${m.id}`,
    title: m.title,
    year: Number(m.release_date?.slice(0, 4)) || null,
    score: Number(m.vote_average) ? Math.round(m.vote_average * 10) / 10 : null,
    genres: (m.genre_ids || m.genres?.map((g) => g.id) || []).map((id) => GENRES[id]).filter(Boolean),
    director: null,
    overview: m.overview || '',
    poster: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : null,
  }
}

export function toDetails(m) {
  const trailer = (m.videos?.results || []).find((v) => v.site === 'YouTube' && v.type === 'Trailer' && /^[\w-]{6,20}$/.test(v.key))
  return {
    runtime: m.runtime || null,
    director: (m.credits?.crew || []).find((c) => c.job === 'Director')?.name || null,
    cast: (m.credits?.cast || []).slice(0, 8).map((c) => c.name),
    trailer: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
  }
}

export const enabled = () => !!process.env.TMDB_API_KEY

async function tmdb(path, extra = {}) {
  const search = new URLSearchParams({ api_key: process.env.TMDB_API_KEY, language: 'en-US', ...extra })
  const response = await fetch(`https://api.themoviedb.org/3/${path}?${search}`, { signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error(`TMDB responded ${response.status}`)
  return response.json()
}

export const search = async (query) => (await tmdb('search/movie', { query, include_adult: 'false' })).results.map(toMovie)
export const topRated = async () => (await Promise.all(['1', '2'].map((page) => tmdb('movie/top_rated', { page })))).flatMap((p) => p.results).map(toMovie)

export async function film(id) {
  const raw = await tmdb(`movie/${id}`, { append_to_response: 'credits,videos' })
  const details = toDetails(raw)
  return { movie: { ...toMovie(raw), runtime: details.runtime, director: details.director }, details }
}
