import { el, link, button, state, api, myFilms, card, stars, saveEntry, emptyState, pageHead, posterImage, niceDate, today, confirmModal, loadLibrary, loadFilms, toast, onLibrary, onLeave, keep, filmById, countUp, icon, download, openModal, closeModal, form, field, loadPoster } from '../core.js'
import { filterAndSort, libraryStats, formatRuntime, toCsv, filmsFromCsv } from '../logic.js'
import { select } from './browse.js'

const view = { tab: 'want', sort: 'added', search: '' }
const OLD_STORE = 'movie-showcase:watchlist'

export const exportData = () => myFilms().map((f) => ({
  id: f.id, title: f.title, year: f.year, runtime: f.runtime, genres: f.genres, director: f.director, poster: f.poster, overview: f.overview,
  status: f.status, stars: f.stars, favourite: f.favourite, note: f.note,
  viewings: state.diary.filter((d) => d.film_id === f.id).map((d) => d.watched_on),
}))

export async function importFilms(films) {
  let added = 0, skipped = 0, viewings = 0
  // Large files go up in parts, so none is cut off.
  for (let i = 0; i < films.length; i += 300) {
    const part = await api('/import', { method: 'POST', body: { films: films.slice(i, i + 300) } })
    added += part.added
    skipped += part.skipped
    viewings += part.viewings
  }
  await loadFilms()
  await loadLibrary()
  toast(`Added ${added} film${added === 1 ? '' : 's'}${viewings ? ` and ${viewings} viewing${viewings === 1 ? '' : 's'}` : ''}${skipped ? `, ${skipped} already there or unreadable` : ''}`)
}

async function share() {
  const ids = myFilms().filter((f) => f.source !== 'custom' && (view.tab === 'all' || (view.tab === 'favourite' ? f.favourite : f.status === view.tab))).map((f) => f.id).slice(0, 100)
  if (!ids.length) return toast('There are no shareable films on this tab')
  const url = `${location.origin}/shared?films=${ids.map(encodeURIComponent).join(',')}`
  try { await navigator.clipboard.writeText(url); toast('Link copied') } catch { window.prompt('Copy this link', url) }
}

// Films an earlier version of this site kept in the browser.
function deviceBanner(redraw) {
  let old = []
  try { old = JSON.parse(localStorage.getItem(OLD_STORE)) || [] } catch { /* nothing to offer */ }
  if (!Array.isArray(old) || !old.length) return null
  const banner = el('div', { class: 'notice' },
    el('p', { text: `${old.length} film${old.length === 1 ? ' is' : 's are'} saved on this device from before you had an account.` }),
    button('btn primary', 'Add to my account', async () => {
      try { await importFilms(old); localStorage.removeItem(OLD_STORE); banner.remove(); redraw() } catch (e) { toast(e.message) }
    }))
  return banner
}

export function watchlist() {
  const body = el('div', {})
  const stats = el('div', { class: 'stats' })
  const tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Which films' })

  const draw = () => {
    const all = myFilms()
    const counts = { want: all.filter((f) => f.status === 'want').length, watched: all.filter((f) => f.status === 'watched').length, favourite: all.filter((f) => f.favourite).length, all: all.length }
    tabs.replaceChildren(...[['want', 'To watch'], ['watched', 'Watched'], ['favourite', 'Favourites'], ['all', 'Everything']].map(([key, text]) =>
      button(view.tab === key ? 'on' : '', `${text} (${counts[key]})`, () => { view.tab = key; draw() }, { role: 'tab', 'aria-selected': String(view.tab === key) })))
    const s = libraryStats(state.films, [...state.entries.values()], state.diary, today())
    const left = all.filter((f) => f.status === 'want').reduce((n, f) => n + (f.runtime || 0), 0)
    stats.hidden = !all.length
    stats.replaceChildren(...[[all.length, 'Saved'], [s.films, 'Watched'], [left, 'Still to watch', (n) => formatRuntime(Math.round(n)) || '0h'], [s.average, 'Your average', (n) => (n ? n.toFixed(1) : 'None')]]
      .map(([value, label, format]) => el('div', { class: 'stat' }, countUp(value, format), el('span', { text: label }))))

    const list = filterAndSort(all.filter((f) => view.tab === 'all' || (view.tab === 'favourite' ? f.favourite : f.status === view.tab)), { sort: view.sort, search: view.search })
    body.replaceChildren(list.length
      ? el('div', { class: 'grid' }, list.map((f) => card(f, {
        extra: el('div', { class: 'card-tools' },
          button(`watched${f.status === 'watched' ? ' on' : ''}`, f.status === 'watched' ? 'Watched' : 'Mark as watched', () => saveEntry(f, { status: f.status === 'watched' ? 'want' : 'watched' })),
          stars(f.stars, (n) => saveEntry(f, { stars: n }), `Your rating of ${f.title}`)),
      })))
      : !all.length
        ? emptyState('Your watchlist is empty', 'Save films with the + button and they will line up here.',
          link('/browse', { class: 'btn primary', text: 'Find films' }),
          button('btn ghost', 'Add example data', async (e) => {
            e.target.disabled = true
            try {
              await importFilms(filterAndSort(state.films.filter((f) => f.source === 'catalog')).slice(0, 8).map((f, i) => ({ ...f, status: i < 5 ? 'watched' : 'want', stars: i < 5 ? 5 - (i % 3) : 0 })))
              draw()
            } catch (error) { toast(error.message) }
          }))
        : emptyState('Nothing here yet', view.search ? 'No saved film matches that search.' : 'Films move here as you mark them.'))
  }

  const file = el('input', {
    type: 'file', accept: 'application/json,.json,text/csv,.csv', hidden: true, 'aria-label': 'Import file',
    onchange: async () => {
      const picked = file.files[0]
      file.value = ''
      if (!picked) return
      try {
        if (picked.size > 1_500_000) return toast('That file is too large')
        const text = await picked.text()
        let films
        if (/\.csv$/i.test(picked.name)) films = filmsFromCsv(text, state.films)
        else try { films = JSON.parse(text) } catch { /* reported below */ }
        if (!Array.isArray(films) || !films.length) return toast('That file is not a watchlist or a film diary export')
        await importFilms(films.slice(0, 1500))
        draw()
      } catch (e) { toast(e.message) }
    },
  })
  draw()
  onLeave(onLibrary(draw))

  return el('div', { class: 'wrap page' },
    pageHead('Watchlist', 'What you want to see, and what you have seen.',
      button('btn ghost', 'Copy share link', share),
      button('btn ghost', 'Export', () => download('watchlist.json', 'application/json', JSON.stringify(exportData(), null, 2))),
      button('btn ghost', 'CSV', () => download('watchlist.csv', 'text/csv', toCsv([['Title', 'Year', 'Director', 'Status', 'Stars', 'Favourite', 'Note'], ...myFilms().map((f) => [f.title, f.year, f.director, f.status, f.stars || '', f.favourite ? 'yes' : '', f.note])]))),
      button('btn ghost', 'Import', () => file.click(), { title: 'A JSON export from this site, or the CSV files from Letterboxd' }), file),
    deviceBanner(draw), stats, tabs,
    el('div', { class: 'controls' },
      el('input', { type: 'search', placeholder: 'Search your films', 'aria-label': 'Search your films', value: view.search, oninput: (e) => { view.search = e.target.value; draw() } }),
      select('Sort', view.sort, [['added', 'Recently changed'], ['mine', 'Your rating'], ['rating', 'Highest rated'], ['year', 'Newest'], ['title', 'Title A to Z'], ['shortest', 'Shortest first']], (v) => { view.sort = v; draw() })),
    body)
}

const VENUES = [['', 'Not said'], ['cinema', 'Cinema'], ['home', 'At home'], ['streaming', 'Streaming'], ['festival', 'Festival'], ['other', 'Elsewhere']]
export const venueName = (key) => (key ? VENUES.find(([k]) => k === key)?.[1] || '' : '')
export const venueFields = (row = {}) => {
  const venue = el('select', { name: 'venue' }, VENUES.map(([v, t]) => el('option', { value: v, text: t })))
  venue.value = row.venue || ''
  return el('div', { class: 'pair' }, field('Where', venue), field('Who with', el('input', { name: 'company', maxlength: '80', value: row.company || '', placeholder: 'Optional' })))
}

function editViewing(row, film, after) {
  openModal(`Edit viewing of ${film.title}`, form('Save viewing', [
    field('Watched on', el('input', { name: 'watched_on', type: 'date', required: true, max: today(), value: row.watched_on })),
    venueFields(row),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', name: 'rewatch', ...(row.rewatch && { checked: true }) }), 'I had seen it before'),
  ], async (data) => {
    await api(`/diary/${row.id}`, { method: 'PATCH', body: { ...data, rewatch: !!data.rewatch } })
    await loadLibrary()
    closeModal()
    after()
  }))
}

/** A keepsake image of one viewing, drawn in the browser and saved as a PNG. */
async function ticketStub(row, film) {
  await document.fonts?.ready
  const c = document.createElement('canvas')
  c.width = 1400
  c.height = 560
  const g = c.getContext('2d')
  g.fillStyle = '#fff4d6'
  g.fillRect(0, 0, 1400, 560)
  g.fillStyle = '#7a1020'
  g.fillRect(0, 0, 1400, 92)
  const poster = await loadPoster(film.poster)
  if (poster) g.drawImage(poster, 44, 128, 260, 390)
  const x = poster ? 344 : 60
  g.fillStyle = '#fff4d6'
  g.font = '400 52px "Bebas Neue", Impact, sans-serif'
  g.fillText('CINEMATIC SHOWCASE  ·  ADMIT ONE', 44, 66)
  g.fillStyle = '#160a0c'
  let size = 74
  do { g.font = `700 ${size}px "Bodoni Moda", Georgia, serif`; size -= 4 } while (g.measureText(film.title).width > 1100 - x && size > 30)
  g.fillText(film.title, x, 210)
  g.font = '500 32px "Instrument Sans", system-ui, sans-serif'
  g.fillText([film.year, film.director].filter(Boolean).join('  ·  '), x, 264)
  const stars = state.entries.get(film.id)?.stars || 0
  const lines = [['DATE', niceDate(row.watched_on)], ['SEEN', [venueName(row.venue), row.company && `with ${row.company}`].filter(Boolean).join(' ') || (row.rewatch ? 'Again' : 'First time')], ['RATING', stars ? '★'.repeat(stars) : 'Not rated']]
  lines.forEach(([label, value], i) => {
    g.fillStyle = '#7a1020'
    g.font = '400 30px "Bebas Neue", Impact, sans-serif'
    g.fillText(label, x, 342 + i * 72)
    g.fillStyle = '#160a0c'
    g.font = '600 34px "Instrument Sans", system-ui, sans-serif'
    g.fillText(value.slice(0, 40), x + 140, 342 + i * 72)
  })
  // Perforation and notches between the ticket and its stub.
  g.fillStyle = '#7a1020'
  for (let y = 112; y < 548; y += 26) g.fillRect(1148, y, 5, 13)
  g.globalCompositeOperation = 'destination-out'
  for (const y of [0, 560]) { g.beginPath(); g.arc(1150, y, 30, 0, Math.PI * 2); g.fill() }
  g.globalCompositeOperation = 'source-over'
  g.save()
  g.translate(1275, 325)
  g.rotate(-Math.PI / 2)
  g.textAlign = 'center'
  g.fillStyle = '#160a0c'
  g.font = '400 76px "Bebas Neue", Impact, sans-serif'
  g.fillText(`No. ${String(row.id).padStart(5, '0')}`, 0, 0)
  g.restore()
  c.toBlob((blob) => download(`ticket-${row.watched_on}.png`, 'image/png', blob))
}

/** One square per day of the year, shaded by how many films were watched. */
function yearGrid(year) {
  const counts = new Map()
  for (const v of state.diary) if (v.watched_on.startsWith(String(year))) counts.set(v.watched_on, (counts.get(v.watched_on) || 0) + 1)
  const first = new Date(Date.UTC(year, 0, 1))
  const days = (Date.UTC(year + 1, 0, 1) - first) / 86400000
  const cells = Array.from({ length: (first.getUTCDay() + 6) % 7 }, () => el('i', { class: 'pad' }))
  for (let i = 0; i < days; i++) {
    const day = new Date(first.getTime() + i * 86400000).toISOString().slice(0, 10)
    const n = counts.get(day) || 0
    cells.push(el('i', { class: n ? `l${Math.min(3, n)}` : '', title: `${niceDate(day)}: ${n} film${n === 1 ? '' : 's'}` }))
  }
  return el('div', { class: 'year-grid', role: 'img', 'aria-label': `${[...counts.values()].reduce((a, b) => a + b, 0)} viewings on ${counts.size} days in ${year}` }, cells)
}

export function diary() {
  const body = el('div', {})
  let year = null
  const find = { text: '', venue: '', stars: 0 }
  const matches = (v) => {
    const film = filmById(v.film_id)
    if (!film) return false
    if (find.venue && v.venue !== find.venue) return false
    if (find.stars && (state.entries.get(film.id)?.stars || 0) < find.stars) return false
    return `${film.title} ${film.director || ''} ${v.company || ''}`.toLowerCase().includes(find.text)
  }
  const found = el('p', { class: 'muted found', 'aria-live': 'polite' })
  const choose = (label, options, pick) => el('select', { 'aria-label': label, onchange: (e) => pick(e.target.value) }, options.map(([value, text]) => el('option', { value, text })))
  const filters = el('div', { class: 'controls', role: 'search', 'aria-label': 'Filter the diary' },
    el('input', { type: 'search', placeholder: 'Film, director or who you were with', 'aria-label': 'Search your diary', oninput: (e) => { find.text = e.target.value.trim().toLowerCase(); draw() } }),
    choose('Where', [['', 'Anywhere'], ...VENUES.slice(1)], (v) => { find.venue = v; draw() }),
    choose('Rating', [['0', 'Any rating'], ['3', '3 stars and up'], ['4', '4 stars and up'], ['5', '5 stars only']], (v) => { find.stars = Number(v); draw() }))
  const draw = () => {
    filters.hidden = !state.diary.length
    found.textContent = ''
    if (!state.diary.length) {
      body.replaceChildren(emptyState('No viewings logged', 'Open a film and choose “Log a viewing”, or import your diary from the watchlist page.', link('/browse', { class: 'btn primary', text: 'Find a film' }), link('/watchlist', { class: 'btn ghost', text: 'Import a diary' })))
      return
    }
    const years = [...new Set(state.diary.map((v) => v.watched_on.slice(0, 4)))]
    year = years.includes(year) ? year : years[0]
    const months = new Map()
    const inYear = state.diary.filter((v) => v.watched_on.startsWith(year))
    const shown = inYear.filter(matches)
    if (find.text || find.venue || find.stars) found.textContent = shown.length ? `${shown.length} of ${inYear.length} viewings in ${year}` : `Nothing in ${year} matches. Try a wider search.`
    for (const v of shown) {
      const key = v.watched_on.slice(0, 7)
      months.set(key, [...(months.get(key) || []), v])
    }
    body.replaceChildren(
      el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Year' }, years.map((y) => button(y === year ? 'on' : '', y, () => { year = y; draw() }, { role: 'tab', 'aria-selected': String(y === year) }))),
      el('div', { class: 'year-scroll', tabindex: '0', 'aria-label': 'Calendar of the year' }, yearGrid(Number(year))),
      ...[...months].map(([month, rows]) => el('section', { class: 'month' },
        el('h2', { text: niceDate(`${month}-01`, { month: 'long', year: 'numeric' }) }),
        el('ol', {}, rows.map((v) => {
          const film = filmById(v.film_id)
          if (!film) return null
          const mine = state.entries.get(film.id)
          const remove = button('icon-btn', '', () => confirmModal('Remove this viewing?', `${film.title}, ${niceDate(v.watched_on)}`, 'Remove', async () => {
            await api(`/diary/${v.id}`, { method: 'DELETE' })
            await loadLibrary()
            draw()
          }), { 'aria-label': `Remove ${film.title} on ${niceDate(v.watched_on)}` })
          remove.append(icon('close'))
          return el('li', {},
            el('time', { datetime: v.watched_on }, el('strong', { text: v.watched_on.slice(8) }), niceDate(v.watched_on, { weekday: 'short' })),
            link(`/film/${film.id}`, { class: 'thumb', 'aria-hidden': 'true', tabindex: '-1' }, posterImage(film)),
            el('div', {}, link(`/film/${film.id}`, { class: 'title', text: film.title }),
              el('small', { class: 'muted', text: [film.year, venueName(v.venue), v.company && `with ${v.company}`, v.rewatch && 'Rewatch'].filter(Boolean).join(' · ') }),
              el('span', { class: 'row-tools' }, button('link', 'Edit', () => editViewing(v, film, draw)), button('link', 'Ticket stub', () => ticketStub(v, film).catch(() => toast('The image could not be made'))))),
            el('span', { class: 'score', text: mine?.stars ? '★'.repeat(mine.stars) : '' }),
            remove)
        })))))
    // On a narrow screen, show the latest weeks rather than January.
    requestAnimationFrame(() => { const strip = body.querySelector('.year-scroll'); if (strip) strip.scrollLeft = strip.scrollWidth })
  }
  draw()
  return el('div', { class: 'wrap page narrow' }, pageHead('Diary', 'Every viewing, newest first.',
    button('btn ghost', 'Export diary CSV', () => {
      if (!state.diary.length) return toast('There are no viewings to export')
      download('diary.csv', 'text/csv', toCsv([['Title', 'Year', 'Watched Date', 'Rating', 'Rewatch', 'Where', 'With'], ...state.diary.map((v) => {
        const f = filmById(v.film_id) || {}
        return [f.title, f.year, v.watched_on, state.entries.get(v.film_id)?.stars || '', v.rewatch ? 'Yes' : '', venueName(v.venue), v.company]
      })]))
    })), filters, found, body)
}
