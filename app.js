import { CATALOG } from './lib/catalog.js'
import {
  byDecade, cleanWatchlist, filterAndSort, formatRuntime, genresOf, recommend, setNote, setStars,
  toggleSaved, toggleWatched, trailerUrl, watchStats,
} from './lib/logic.js'

const $ = (id) => document.getElementById(id)
const STORE = 'movie-showcase:watchlist'
const state = { source: 'classics', movies: CATALOG, watchlist: load(), view: 'discover', genre: '', decade: '', search: '', sort: 'rating', length: '', spot: 0 }
let live = null
let reel = null

function load() {
  try {
    return cleanWatchlist(JSON.parse(localStorage.getItem(STORE)))
  } catch {
    return []
  }
}

function persist() {
  try { localStorage.setItem(STORE, JSON.stringify(state.watchlist)) } catch { /* storage blocked: keep in memory */ }
}

// Builds elements with textContent only, so movie data is never parsed as HTML.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key === 'onclick') node.addEventListener('click', value)
    else if (key === 'class') node.className = value
    else if (key === 'text') node.textContent = value
    else if (key === 'oninput') node.addEventListener('input', value)
    else node.setAttribute(key, value)
  }
  node.append(...children.filter(Boolean))
  return node
}

const button = (cls, text, onclick, extra = {}) => el('button', { type: 'button', class: cls, text, onclick, ...extra })
const isSaved = (movie) => state.watchlist.some((m) => m.id === movie.id)
const topRated = () => filterAndSort(state.movies)

function posterImage(movie, eager) {
  const fallback = () => el('div', { class: 'poster missing', text: movie.title })
  if (!movie.poster) return fallback()
  const img = el('img', { class: 'poster', src: movie.poster, alt: `Poster for ${movie.title}`, loading: eager ? 'eager' : 'lazy' })
  img.addEventListener('error', () => img.replaceWith(fallback()))
  return img
}

const stars = (m) => el('span', { class: 'score', text: `★ ${m.rating.toFixed(1)}` })
const facts = (m) => [m.year, formatRuntime(m.runtime), m.director].filter(Boolean).join(' · ')
const tags = (m) => el('div', { class: 'tags' }, ...m.genres.slice(0, 3).map((g) => el('span', { class: 'tag', text: g })))

function saveButton(movie, long = false) {
  const saved = isSaved(movie)
  return button(
    `${long ? 'btn ghost' : 'save'}${saved ? ' on' : ''}`,
    long ? (saved ? 'In watchlist ✓' : 'Add to watchlist') : saved ? '✓' : '+',
    () => toggle(movie),
    { 'aria-pressed': String(saved), 'aria-label': `${saved ? 'Remove' : 'Add'} ${movie.title} ${saved ? 'from' : 'to'} watchlist` })
}

function card(movie, { reason, rank } = {}) {
  const open = button('open', '', () => showDetails(movie), { 'aria-label': `Details for ${movie.title}` })
  open.append(posterImage(movie), el('span', { class: 'overlay' },
    el('strong', { text: movie.title }),
    movie.director && el('em', { text: `Directed by ${movie.director}` }),
    el('span', { class: 'plot', text: movie.overview })))
  const saved = state.watchlist.find((m) => m.id === movie.id)
  return el('article', { class: `card${rank ? ' ranked' : ''}` },
    rank && el('span', { class: 'rank', 'aria-hidden': 'true', text: String(rank) }),
    el('div', { class: 'frame' }, open, saveButton(movie)),
    el('h3', { text: movie.title }),
    el('p', { class: 'meta' }, el('span', { text: String(movie.year || '') }), stars(movie)),
    reason && el('p', { class: 'reason', text: reason }),
    state.view === 'watchlist' && saved && button(`watched${saved.watched ? ' on' : ''}`, saved.watched ? 'Watched ✓' : 'Mark as watched', () => {
      state.watchlist = toggleWatched(state.watchlist, movie.id)
      persist()
      render()
    }),
    state.view === 'watchlist' && saved && myRating(movie.id))
}

function myRating(id) {
  const saved = () => state.watchlist.find((m) => m.id === id)
  const row = el('div', { class: 'mine', role: 'group', 'aria-label': 'Your rating' })
  const draw = () => row.replaceChildren(...[1, 2, 3, 4, 5].map((n) => button(n <= (saved()?.stars || 0) ? 'on' : '', '★', () => {
    state.watchlist = setStars(state.watchlist, id, saved().stars === n ? 0 : n)
    persist()
    render()
    if ($('details').open) showDetails(state.watchlist.find((m) => m.id === id))
  }, { 'aria-label': `${n} of 5 stars`, 'aria-pressed': String(saved()?.stars === n) })))
  draw()
  return row
}

function rail(title, subtitle, cards) {
  const track = el('div', { class: 'track' }, ...cards)
  const slide = (dir) => track.scrollBy({ left: dir * track.clientWidth * 0.8, behavior: 'smooth' })
  return el('section', { class: 'rail' },
    el('header', {},
      el('div', {}, el('h2', { text: title }), el('p', { class: 'muted', text: subtitle })),
      el('div', { class: 'arrows' },
        button('arrow', '‹', () => slide(-1), { 'aria-label': `Scroll ${title} left` }),
        button('arrow', '›', () => slide(1), { 'aria-label': `Scroll ${title} right` }))),
    track)
}

function renderHero() {
  const spotlight = topRated().slice(0, 5)
  state.spot %= spotlight.length
  const m = spotlight[state.spot]
  $('hero').replaceChildren(
    el('div', { class: 'hero-inner' },
      el('div', { class: 'hero-copy' },
        el('p', { class: 'eyebrow', text: `Now showing · ranked No. ${state.spot + 1}` }),
        el('h1', { text: m.title }),
        el('p', { class: 'meta' }, stars(m), el('span', { text: facts(m) })),
        tags(m),
        el('p', { class: 'lead', text: m.overview }),
        el('div', { class: 'actions' },
          el('a', { class: 'btn primary', href: trailerUrl(m), target: '_blank', rel: 'noopener', text: 'Watch trailer' }),
          button('btn ghost', 'More info', () => showDetails(m)),
          saveButton(m, true))),
      el('div', { class: 'hero-poster' }, posterImage(m, true)),
      el('ol', { class: 'programme', 'aria-label': 'Spotlight films' }, ...spotlight.map((s, i) =>
        el('li', {}, button(i === state.spot ? 'on' : '', s.title, () => { state.spot = i; renderHero() },
          { 'aria-current': String(i === state.spot) }))))))
}

function renderRails() {
  const rails = [rail('Top 10 by rating', 'The highest scores in the collection', topRated().slice(0, 10).map((m, i) => card(m, { rank: i + 1 })))]
  const picks = recommend(state.movies, state.watchlist, 8)
  if (picks.length) rails.unshift(rail('Recommended for you', 'Scored from the genres and directors you saved', picks.map((p) => card(p.movie, { reason: p.reason }))))
  const nineties = byDecade(state.movies, 1990)
  if (nineties.length > 3) rails.push(rail('Nineties classics', 'A decade that keeps coming back', filterAndSort(nineties).map((m) => card(m))))
  const modern = state.movies.filter((m) => m.year >= 2000)
  if (modern.length > 3) rails.push(rail('This century', 'Newer favourites, latest first', filterAndSort(modern, { sort: 'year' }).map((m) => card(m))))
  $('rails').replaceChildren(...rails)
}

function renderFilters() {
  $('genres').replaceChildren(...['', ...genresOf(state.movies)].map((genre) =>
    button(`chip${state.genre === genre ? ' on' : ''}`, genre || 'All genres', () => { state.genre = genre; renderFilters(); renderGrid() },
      { 'aria-pressed': String(state.genre === genre) })))
  const decades = [...new Set(state.movies.map((m) => m.year && Math.floor(m.year / 10) * 10).filter(Boolean))].sort()
  $('decade').replaceChildren(el('option', { value: '', text: 'Any decade' }), ...decades.map((d) => el('option', { value: String(d), text: `${d}s` })))
  $('decade').value = state.decade
  $('length').hidden = !state.movies.some((m) => m.runtime)
  $('length').value = state.length
}

function emptyState(title, text, label, action) {
  const art = el('div', { class: 'reel', 'aria-hidden': 'true' })
  return el('div', { class: 'empty' }, art, el('h3', { text: title }), el('p', { class: 'muted', text }), button('btn primary', label, action))
}

function renderGrid() {
  const watching = state.view === 'watchlist'
  let list = watching ? state.watchlist : state.movies
  if (state.decade) list = byDecade(list, Number(state.decade))
  list = filterAndSort(list, state)
  $('heading').textContent = watching ? 'Your watchlist' : 'Browse the collection'
  $('count-line').textContent = `${list.length} film${list.length === 1 ? '' : 's'}`
  $('grid').replaceChildren(...list.map((m) => card(m)))
  $('empty').replaceChildren()
  $('list-tools').hidden = !watching
  $('export').disabled = $('share').disabled = !state.watchlist.length
  if (list.length) return
  $('empty').append(watching && !state.watchlist.length
    ? emptyState('Your watchlist is waiting', 'Save films with the + button and they will line up here.', 'Discover films', () => setView('discover'))
    : emptyState('No films match', 'Try another search, genre, decade or running time.', 'Clear filters', clearFilters))
}

function renderStats() {
  const s = watchStats(state.watchlist)
  $('stats').replaceChildren(...[[s.saved, 'Saved'], [s.watched, 'Watched'], [formatRuntime(s.minutesLeft) || '–', 'Still to watch'], [s.average ? s.average.toFixed(1) : '–', 'Average rating'], [s.topGenre || '–', 'Top genre']]
    .map(([value, label]) => el('div', { class: 'stat' }, el('strong', { text: String(value) }), el('span', { text: label }))))
}

function render() {
  const discovering = state.view === 'discover'
  $('count').textContent = state.watchlist.length
  $('hero').hidden = !discovering
  $('rails').hidden = !discovering
  $('reel-section').hidden = !discovering
  $('stats').hidden = discovering || !state.watchlist.length
  if (discovering) { renderHero(); renderRails() } else renderStats()
  renderGrid()
}

function clearFilters() {
  Object.assign(state, { genre: '', decade: '', search: '', length: '' })
  $('search').value = ''
  renderFilters()
  renderGrid()
}

// Re-rendering rails would jump them back to the start, so keep their positions.
function toggle(movie) {
  const positions = [...document.querySelectorAll('.rail')].map((r) => [r.querySelector('h2').textContent, r.querySelector('.track').scrollLeft])
  const before = document.querySelector('.track')?.getBoundingClientRect().top
  state.watchlist = toggleSaved(state.watchlist, movie)
  persist()
  render()
  for (const r of document.querySelectorAll('.rail')) {
    const saved = positions.find(([title]) => title === r.querySelector('h2').textContent)
    if (saved) r.querySelector('.track').scrollLeft = saved[1]
  }
  const after = document.querySelector('.track')?.getBoundingClientRect().top
  if (before !== undefined && after !== undefined) window.scrollBy(0, after - before)
  toast(isSaved(movie) ? `${movie.title} added to your watchlist` : `${movie.title} removed`)
  if ($('details').open) showDetails(movie)
}

let toastTimer
function toast(message) {
  $('toast').textContent = message
  $('toast').classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1800)
}

const detailCache = new Map()

async function liveDetails(movie) {
  if (!movie.id.startsWith('tmdb-')) return null
  if (!detailCache.has(movie.id)) {
    try {
      const data = await (await fetch(`/api/movies?id=${movie.id.slice(5)}`)).json()
      if (data.details) detailCache.set(movie.id, data.details)
    } catch { /* the dialog works without extra details */ }
  }
  return detailCache.get(movie.id) || null
}

function showDetails(movie, extra = detailCache.get(movie.id)) {
  const known = state.watchlist.find((m) => m.id === movie.id)
  const full = { ...movie, ...(extra && { runtime: extra.runtime, director: extra.director }) }
  const similar = recommend(state.movies, [full], 4)
  const hero = el('div', { class: 'details' },
    posterImage(movie, true),
    el('div', {},
      el('h2', { id: 'detailsTitle', text: movie.title }),
      el('p', { class: 'meta' }, stars(movie), el('span', { text: [movie.year, formatRuntime(full.runtime)].filter(Boolean).join(' · ') })),
      full.director && el('p', { class: 'meta' }, el('span', { text: 'Directed by' }), button('link', full.director, () => searchFor(full.director))),
      tags(movie),
      el('p', { text: movie.overview }),
      extra?.cast?.length && el('p', { class: 'muted', text: `With ${extra.cast.join(', ')}` }),
      el('div', { class: 'actions' },
        el('a', { class: 'btn primary', href: extra?.trailer || trailerUrl(movie), target: '_blank', rel: 'noopener', text: extra?.trailer ? 'Play trailer' : 'Find trailer' }),
        saveButton(full, true)),
      known && el('div', { class: 'journal' },
        el('label', { text: 'Your rating' }), myRating(movie.id),
        el('label', { for: 'note', text: 'Your note' }),
        noteField(known))))
  const more = similar.length ? el('div', { class: 'more' },
    el('h3', { text: 'More like this' }),
    el('div', { class: 'similar' }, ...similar.map(({ movie: m }) => {
      const b = button('mini', '', () => showDetails(m), { 'aria-label': m.title })
      b.append(posterImage(m, true), el('span', { text: m.title }))
      return b
    }))) : null
  $('detailsBody').replaceChildren(...[hero, more].filter(Boolean))
  if (!$('details').open) $('details').showModal()
  history.replaceState(null, '', `#film/${movie.id}`)
  $('details').dataset.film = movie.id
  if (!extra) liveDetails(movie).then((d) => { if (d && $('details').open && $('details').dataset.film === movie.id) showDetails(movie, d) })
}

function noteField(saved) {
  const field = el('textarea', { id: 'note', rows: '2', maxlength: '280', placeholder: 'What stayed with you? Saved in this browser.', oninput: (e) => {
    state.watchlist = setNote(state.watchlist, saved.id, e.target.value)
    persist()
  } })
  field.value = state.watchlist.find((m) => m.id === saved.id)?.note || ''
  return field
}

function searchFor(term) {
  $('details').close()
  if (state.view !== 'discover') setView('discover')
  state.search = term
  $('search').value = term
  Object.assign(state, { genre: '', decade: '', length: '' })
  renderFilters()
  renderGrid()
  $('browse').scrollIntoView()
}

function exportList() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state.watchlist, null, 2)], { type: 'application/json' }))
  el('a', { href: url, download: 'watchlist.json' }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function addFilms(films) {
  const fresh = films.filter((m) => !isSaved(m))
  state.watchlist = cleanWatchlist([...state.watchlist, ...fresh])
  persist()
  render()
  toast(fresh.length ? `Added ${fresh.length} film${fresh.length === 1 ? '' : 's'}` : 'Those films are already saved')
}

async function importList(file) {
  try {
    const list = cleanWatchlist(JSON.parse(await file.text()))
    if (!list.length) return toast('No films found in that file')
    addFilms(list)
  } catch {
    toast('That file is not a watchlist')
  }
}

async function shareList() {
  const ids = state.watchlist.filter((m) => CATALOG.some((c) => c.id === m.id)).map((m) => m.id)
  if (!ids.length) return toast('Only classics can be shared by link. Use Export for live films.')
  const url = `${location.origin}${location.pathname}#list=${ids.join(',')}`
  try {
    await navigator.clipboard.writeText(url)
    toast('Link copied')
  } catch {
    window.prompt('Copy this link', url)
  }
}

// #film/<id> opens a film; #list=a,b offers a shared watchlist.
function readLink() {
  const hash = decodeURIComponent(location.hash.slice(1))
  if (hash.startsWith('film/')) {
    const movie = [...state.movies, ...state.watchlist].find((m) => m.id === hash.slice(5))
    if (movie) showDetails(movie)
  } else if (hash.startsWith('list=')) {
    const films = hash.slice(5).split(',').map((id) => CATALOG.find((m) => m.id === id)).filter(Boolean)
    history.replaceState(null, '', location.pathname)
    if (!films.length) return
    $('shared').hidden = false
    $('shared').replaceChildren(
      el('p', { text: `Someone shared ${films.length} film${films.length === 1 ? '' : 's'} with you: ${films.map((m) => m.title).join(', ')}.` }),
      button('btn primary', 'Add to my watchlist', () => { $('shared').hidden = true; addFilms(films) }),
      button('btn ghost', 'Dismiss', () => { $('shared').hidden = true }))
  }
}

let searchTimer
function searchTmdb() {
  clearTimeout(searchTimer)
  const term = state.search.trim()
  if (state.source !== 'live' || term.length < 3 || state.view !== 'discover') return
  searchTimer = setTimeout(async () => {
    try {
      const data = await (await fetch(`/api/movies?q=${encodeURIComponent(term)}`)).json()
      if (term !== state.search.trim() || !data.movies?.length) return
      const have = new Set(live.map((m) => m.id))
      live.push(...data.movies.filter((m) => !have.has(m.id) && m.title.toLowerCase().includes(term.toLowerCase())))
      renderGrid()
    } catch { /* keep the local matches */ }
  }, 350)
}

function setView(view) {
  state.view = view
  for (const tab of document.querySelectorAll('[data-view]')) tab.classList.toggle('on', tab.dataset.view === view)
  window.scrollTo(0, 0)
  render()
}

async function setSource(source) {
  if (source === 'live' && !live) {
    try {
      const response = await fetch('/api/movies')
      const data = await response.json()
      if (data.source === 'tmdb' && data.movies.length) live = data.movies
    } catch { /* handled below */ }
    if (!live) return toast('Live list is unavailable right now')
  }
  Object.assign(state, { source, movies: source === 'live' ? live : CATALOG, spot: 0, genre: '', decade: '', length: '' })
  for (const b of document.querySelectorAll('[data-source]')) b.classList.toggle('on', b.dataset.source === source)
  renderFilters()
  render()
  reel?.setFilms(state.movies)
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme
  $('theme').textContent = theme === 'light' ? 'Dark' : 'Light'
  try { localStorage.setItem('movie-showcase:theme', theme) } catch { /* not persisted */ }
}

document.querySelectorAll('[data-view]').forEach((tab) => tab.addEventListener('click', () => setView(tab.dataset.view)))
document.querySelectorAll('[data-source]').forEach((b) => b.addEventListener('click', () => setSource(b.dataset.source)))
$('search').addEventListener('input', (e) => {
  state.search = e.target.value
  renderGrid()
  searchTmdb()
})
$('search').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('browse').scrollIntoView({ behavior: 'smooth' }) })
$('sort').addEventListener('change', (e) => { state.sort = e.target.value; renderGrid() })
$('decade').addEventListener('change', (e) => { state.decade = e.target.value; renderGrid() })
$('length').addEventListener('change', (e) => { state.length = e.target.value; renderGrid() })
$('export').addEventListener('click', exportList)
$('share').addEventListener('click', shareList)
$('import').addEventListener('click', () => $('file').click())
$('file').addEventListener('change', (e) => { if (e.target.files[0]) importList(e.target.files[0]); e.target.value = '' })
$('details').addEventListener('close', () => history.replaceState(null, '', location.pathname))
$('surprise').addEventListener('click', () => {
  const fitting = filterAndSort(state.movies, state)
  const pool = (fitting.length ? fitting : state.movies).filter((m) => !isSaved(m))
  const from = pool.length ? pool : state.movies
  showDetails(from[Math.floor(Math.random() * from.length)])
})
$('theme').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'))
$('details').addEventListener('click', (e) => { if (e.target === $('details')) $('details').close() })
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !$('details').open && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
    e.preventDefault()
    $('search').focus()
    $('browse').scrollIntoView({ behavior: 'smooth' })
  }
})

let theme = null
try { theme = localStorage.getItem('movie-showcase:theme') } catch { /* default */ }
setTheme(theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'))
renderFilters()
render()
readLink()
window.addEventListener('hashchange', readLink)

// three.js is only fetched once the reel is about to be seen.
new IntersectionObserver(async ([entry], observer) => {
  if (!entry.isIntersecting) return
  observer.disconnect()
  try {
    const { mountReel } = await import('./reel.js')
    reel = await mountReel($('reel'), { films: state.movies, onOpen: showDetails })
  } catch {
    $('reel').classList.add('flat')
    reel = flatReel($('reel'))
    reel.setFilms(state.movies)
  }
}, { rootMargin: '200px' }).observe($('reel'))

// Without WebGL or the library, the timeline is a plain scrolling row.
function flatReel(host) {
  return {
    setFilms(films) {
      host.replaceChildren(el('div', { class: 'strip' }, ...[...films].filter((m) => m.year).sort((a, b) => a.year - b.year).map((m) => {
        const frame = button('mini', '', () => showDetails(m), { 'aria-label': `${m.title}, ${m.year}` })
        frame.append(posterImage(m), el('span', { text: `${m.year} · ${m.title}` }))
        return frame
      })))
    },
  }
}

setInterval(() => {
  const busy = state.view !== 'discover' || $('details').open || $('hero').matches(':hover, :focus-within') || window.scrollY > 300
  if (!busy && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    state.spot += 1
    renderHero()
  }
}, 7000)
