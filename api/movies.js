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

export default async function handler(req, res) {
  const send = (status, body) => {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(body))
  }
  if (req.method !== 'GET') return send(405, { error: 'Method not allowed' })

  const key = process.env.TMDB_API_KEY
  if (!key) return send(200, { source: 'sample', movies: [] })

  try {
    const pages = await Promise.all([1, 2].map(async (page) => {
      const response = await fetch(`https://api.themoviedb.org/3/movie/top_rated?api_key=${encodeURIComponent(key)}&language=en-US&page=${page}`, {
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) throw new Error(`TMDB responded ${response.status}`)
      return (await response.json()).results
    }))
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400')
    send(200, { source: 'tmdb', movies: pages.flat().map(toMovie) })
  } catch (error) {
    // Log the message only: request URLs contain the key.
    console.error('TMDB request failed:', error.message)
    send(502, { error: 'Could not reach TMDB' })
  }
}
