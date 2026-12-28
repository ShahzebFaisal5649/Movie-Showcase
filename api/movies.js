// Vercel serverless function. The TMDB key stays on the server (env: TMDB_API_KEY).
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
    rating: Number(m.vote_average) || 0,
    genres: (m.genre_ids || []).map((id) => GENRES[id]).filter(Boolean),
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
    cast: (m.credits?.cast || []).slice(0, 5).map((c) => c.name),
    trailer: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
  }
}

export default async function handler(req, res) {
  const send = (status, body) => {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(body))
  }
  if (req.method !== 'GET') return send(405, { error: 'Method not allowed' })

  const key = process.env.TMDB_API_KEY
  if (!key) return send(200, { source: 'sample', movies: [] })

  const params = new URL(req.url || '/', 'http://localhost').searchParams
  const id = params.get('id')
  const query = (params.get('q') || '').trim().slice(0, 80)
  if (id !== null && !/^\d{1,9}$/.test(id)) return send(400, { error: 'Invalid id' })

  const tmdb = async (path, extra = {}) => {
    const search = new URLSearchParams({ api_key: key, language: 'en-US', ...extra })
    const response = await fetch(`https://api.themoviedb.org/3/${path}?${search}`, { signal: AbortSignal.timeout(8000) })
    if (!response.ok) throw new Error(`TMDB responded ${response.status}`)
    return response.json()
  }

  try {
    let body
    if (id) {
      body = { source: 'tmdb', details: toDetails(await tmdb(`movie/${id}`, { append_to_response: 'credits,videos' })) }
    } else if (query) {
      body = { source: 'tmdb', movies: (await tmdb('search/movie', { query, include_adult: 'false' })).results.map(toMovie) }
    } else {
      const pages = await Promise.all(['1', '2'].map((page) => tmdb('movie/top_rated', { page })))
      body = { source: 'tmdb', movies: pages.flatMap((p) => p.results).map(toMovie) }
    }
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400')
    send(200, body)
  } catch (error) {
    // Log the message only: request URLs contain the key.
    console.error('TMDB request failed:', error.message)
    send(502, { error: 'Could not reach TMDB' })
  }
}
