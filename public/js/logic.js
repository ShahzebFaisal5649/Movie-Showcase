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

/* ---------- Running order ---------- */

/** Start and end for each film from a `Date`, with an intro before the first and a break between films. */
export function runningOrder(films, start, { intro = 10, gap = 20 } = {}) {
  let at = start.getTime() + intro * 60000
  const rows = films.map((film, i) => {
    if (i) at += gap * 60000
    const minutes = film.runtime || 120
    const row = { film, start: new Date(at), end: new Date(at + minutes * 60000), assumed: !film.runtime }
    at = row.end.getTime()
    return row
  })
  return { rows, ends: new Date(at), minutes: Math.round((at - start.getTime()) / 60000) }
}

/* ---------- Calendar files ---------- */

const icsText = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&')
const icsTime = (d) => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, '')

export const icsFile = (events, stamp = new Date()) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cinematic Showcase//EN',
  ...events.flatMap((e) => ['BEGIN:VEVENT', `UID:${e.uid}@cinematic-showcase`, `DTSTAMP:${icsTime(stamp)}`, `DTSTART:${icsTime(e.start)}`, `DTEND:${icsTime(e.end)}`,
    `SUMMARY:${icsText(e.title)}`, ...(e.place ? [`LOCATION:${icsText(e.place)}`] : []), ...(e.details ? [`DESCRIPTION:${icsText(e.details)}`] : []), 'END:VEVENT']),
  'END:VCALENDAR', ''].join('\r\n')

/* ---------- CSV from other film diaries ---------- */

export function parseCsv(text) {
  const rows = [[]]
  let cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') { rows.at(-1).push(cell); cell = '' } else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]) } else if (c !== '\r') cell += c
  }
  rows.at(-1).push(cell)
  return rows.filter((r) => r.some((v) => v.trim()))
}

/**
 * Turns a Letterboxd export (diary.csv, ratings.csv, watched.csv or watchlist.csv), or this site's own diary CSV,
 * into import records. Films are matched to the known ones by title and year. Returns null for any other file.
 */
export function filmsFromCsv(text, known) {
  const [head, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''))
  if (!head) return null
  const column = (...names) => head.findIndex((h) => names.includes(h.trim().toLowerCase()))
  const name = column('name', 'title'), year = column('year'), rating = column('rating', 'stars'), date = column('watched date', 'watcheddate'), when = column('date')
  if (name < 0 || year < 0) return null
  // A watchlist export has only Date, Name, Year and a link: those films are still to be seen.
  const seen = rating >= 0 || date >= 0
  const key = (t, y) => `${t.trim().toLowerCase()}|${y || ''}`
  const ids = new Map(known.map((f) => [key(f.title, f.year), f.id]))
  const out = new Map()
  for (const row of rows) {
    const title = (row[name] || '').trim().replace(/^'(?=[=+\-@])/, '')
    if (!title) continue
    const y = Number(row[year]) || null
    const film = out.get(key(title, y)) || { id: ids.get(key(title, y)), title, year: y, status: seen ? 'watched' : 'want', stars: 0, viewings: [] }
    // Letterboxd ratings run in halves from 0.5 to 5.
    const stars = Math.min(5, Math.round(Number(row[rating]) || 0))
    if (stars) film.stars = stars
    const watched = (row[date] || '').trim() || (date < 0 && seen && rating < 0 ? (row[when] || '').trim() : '')
    if (/^\d{4}-\d\d-\d\d$/.test(watched)) film.viewings.push(watched)
    out.set(key(title, y), film)
  }
  return [...out.values()]
}

/* ---------- Goals and taste ---------- */

/** How a yearly goal is going on `today` (YYYY-MM-DD). `ahead` is in whole films. */
export function goalPace(target, count, today) {
  const year = Number(today.slice(0, 4))
  const day = (Date.parse(today) - Date.UTC(year, 0, 1)) / 86400000 + 1
  const days = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000
  const expected = (target * day) / days
  const left = Math.max(0, target - count)
  const daysLeft = Math.max(1, days - day + 1)
  return { left, daysLeft, ahead: Math.trunc(count - expected), share: target ? Math.min(1, count / target) : 0, perWeek: left ? (left / daysLeft) * 7 : 0 }
}

/**
 * How alike two people's taste is, from the films both have rated (their stars against yours).
 * Returns score null until there are at least three shared ratings, so one film cannot say 100%.
 */
export function tasteMatch(theirs, mine) {
  const both = theirs.filter((f) => mine.get(f.id)).map((f) => ({ film: f, theirs: f.theirStars, yours: mine.get(f.id).stars || 0 }))
  const rated = both.filter((b) => b.theirs && b.yours)
  const gap = rated.reduce((sum, b) => sum + Math.abs(b.theirs - b.yours), 0) / (rated.length || 1)
  return {
    shared: both.length,
    rated: rated.length,
    score: rated.length >= 3 ? Math.round((1 - gap / 4) * 100) : null,
    apart: rated.filter((b) => Math.abs(b.theirs - b.yours) >= 2).sort((a, b) => Math.abs(b.theirs - b.yours) - Math.abs(a.theirs - a.yours)).slice(0, 4),
    toSee: theirs.filter((f) => f.theirStars >= 4 && !mine.get(f.id)).sort((a, b) => b.theirStars - a.theirStars).slice(0, 12),
  }
}
