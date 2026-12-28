import { SAMPLE_MOVIES } from './lib/sample.js'
import { filterAndSort, genresOf, recommend, toggleSaved } from './lib/logic.js'

const $ = (id) => document.getElementById(id)
const STORE = 'movie-showcase:watchlist'
const state = { movies: [], watchlist: loadWatchlist(), view: 'discover', genre: '', search: '', sort: 'rating' }

function loadWatchlist() {
  try {
    const list = JSON.parse(localStorage.getItem(STORE))
    return Array.isArray(list) ? list.filter((m) => m && m.id && Array.isArray(m.genres)) : []
  } catch {
    return []
  }
}

// Builds elements with textContent only, so movie data is never parsed as HTML.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key === 'onclick') node.addEventListener('click', value)
    else if (key === 'class') node.className = value
    else if (key === 'text') node.textContent = value
    else node.setAttribute(key, value)
  }
  node.append(...children.filter(Boolean))
  return node
}

const isSaved = (movie) => state.watchlist.some((m) => m.id === movie.id)
const meta = (m) => [m.year, `★ ${m.rating.toFixed(1)}`].filter(Boolean).join(' · ')

function posterImage(movie) {
  if (!movie.poster) return el('div', { class: 'poster missing', text: movie.title })
  const img = el('img', { class: 'poster', src: movie.poster, alt: `Poster for ${movie.title}`, loading: 'lazy' })
  img.addEventListener('error', () => img.replaceWith(el('div', { class: 'poster missing', text: movie.title })))
  return img
}

function saveButton(movie, long = false) {
  const saved = isSaved(movie)
  return el('button', {
    type: 'button',
    class: `save${saved ? ' on' : ''}${long ? ' long' : ''}`,
    'aria-pressed': String(saved),
    'aria-label': `${saved ? 'Remove' : 'Add'} ${movie.title} ${saved ? 'from' : 'to'} watchlist`,
    text: long ? (saved ? '✓ In watchlist' : '+ Watchlist') : saved ? '✓' : '+',
    onclick: () => toggle(movie),
  })
}

function card(movie, reason) {
  return el('article', { class: 'card' },
    el('button', { type: 'button', class: 'open', 'aria-label': `Details for ${movie.title}`, onclick: () => showDetails(movie) }, posterImage(movie)),
    saveButton(movie),
    el('h3', { text: movie.title }),
    el('p', { class: 'muted', text: meta(movie) }),
    reason && el('p', { class: 'reason', text: reason }))
}

function renderHero() {
  const [top] = filterAndSort(state.movies, { sort: 'rating' })
  $('hero').replaceChildren(
    el('div', {},
      el('p', { class: 'eyebrow', text: 'Top rated tonight' }),
      el('h1', { text: top.title }),
      el('p', { class: 'muted', text: [meta(top), top.genres.join(', ')].join(' · ') }),
      el('p', { text: top.overview }),
      el('div', { class: 'actions' },
        el('button', { type: 'button', class: 'primary', text: 'More info', onclick: () => showDetails(top) }),
        saveButton(top, true))),
    posterImage(top))
}

function renderChips() {
  $('genres').replaceChildren(...['', ...genresOf(state.movies)].map((genre) =>
    el('button', {
      type: 'button', class: `chip${state.genre === genre ? ' on' : ''}`, 'aria-pressed': String(state.genre === genre),
      text: genre || 'All', onclick: () => { state.genre = genre; renderChips(); renderGrid() },
    })))
}

function renderGrid() {
  const watching = state.view === 'watchlist'
  const list = filterAndSort(watching ? state.watchlist : state.movies, state)
  $('grid').replaceChildren(...list.map((m) => card(m)))
  $('empty').hidden = list.length > 0
  $('empty').textContent = watching && !state.watchlist.length
    ? 'Your watchlist is empty. Press + on any film to save it.'
    : 'No films match. Try another search or genre.'
  $('heading').textContent = watching ? 'Your watchlist' : 'All films'
}

function renderRecommendations() {
  const picks = recommend(state.movies, state.watchlist)
  $('recs').hidden = !picks.length || state.view !== 'discover'
  $('recGrid').replaceChildren(...picks.map((p) => card(p.movie, p.reason)))
}

function render() {
  $('count').textContent = state.watchlist.length
  $('hero').hidden = state.view !== 'discover'
  renderHero()
  renderGrid()
  renderRecommendations()
}

function toggle(movie) {
  state.watchlist = toggleSaved(state.watchlist, movie)
  try { localStorage.setItem(STORE, JSON.stringify(state.watchlist)) } catch { /* storage blocked: keep in memory */ }
  render()
  if ($('details').open) showDetails(movie)
}

function showDetails(movie) {
  const similar = recommend(state.movies, [movie], 3)
  $('detailsBody').replaceChildren(
    posterImage(movie),
    el('div', {},
      el('h2', { id: 'detailsTitle', text: movie.title }),
      el('p', { class: 'muted', text: meta(movie) }),
      el('p', { class: 'muted', text: [movie.genres.join(', '), movie.director && `Directed by ${movie.director}`].filter(Boolean).join(' · ') }),
      el('p', { text: movie.overview }),
      saveButton(movie, true),
      similar.length ? el('h3', { text: 'More like this' }) : null,
      el('div', { class: 'similar' }, ...similar.map(({ movie: m }) =>
        el('button', { type: 'button', class: 'chip', text: m.title, onclick: () => showDetails(m) })))))
  if (!$('details').open) $('details').showModal()
}

function setView(view) {
  state.view = view
  for (const tab of document.querySelectorAll('[data-view]')) tab.classList.toggle('on', tab.dataset.view === view)
  render()
}

async function loadMovies() {
  try {
    const response = await fetch('/api/movies')
    if (!response.ok) throw new Error(response.status)
    const data = await response.json()
    if (data.source === 'tmdb' && data.movies.length) return { movies: data.movies, live: true }
    return { movies: SAMPLE_MOVIES, note: 'Showing the built-in sample films (all fictional).' }
  } catch {
    return { movies: SAMPLE_MOVIES, note: 'Live data is unavailable, showing the built-in sample films (all fictional).' }
  }
}

document.querySelectorAll('[data-view]').forEach((tab) => tab.addEventListener('click', () => setView(tab.dataset.view)))
$('search').addEventListener('input', (e) => { state.search = e.target.value; renderGrid() })
$('sort').addEventListener('change', (e) => { state.sort = e.target.value; renderGrid() })
$('surprise').addEventListener('click', () => {
  const pool = state.movies.filter((m) => !isSaved(m))
  const from = pool.length ? pool : state.movies
  showDetails(from[Math.floor(Math.random() * from.length)])
})
$('details').addEventListener('click', (e) => { if (e.target === $('details')) $('details').close() })

const { movies, live, note } = await loadMovies()
state.movies = movies
$('notice').textContent = live ? 'This product uses the TMDB API but is not endorsed or certified by TMDB.' : note
renderChips()
render()
