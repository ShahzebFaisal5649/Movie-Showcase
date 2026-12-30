// Shared state, API client and DOM helpers. Text is always set with textContent, never parsed as HTML.
import { ranking, formatRuntime } from './logic.js'

export const state = { user: null, unread: 0, films: [], tmdb: false, entries: new Map(), diary: [], goals: {} }

export async function api(path, { method = 'GET', body, headers } = {}) {
  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { 'X-Requested-With': 'showcase', ...(body && { 'Content-Type': 'application/json' }), ...headers },
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new Error('You appear to be offline. Check your connection and try again.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error || 'Something went wrong. Please try again.')
    error.status = response.status
    if (response.status === 401 && state.user) { state.user = null; go(`/signin?next=${encodeURIComponent(location.pathname)}`) }
    throw error
  }
  return data
}

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value == null) continue
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value)
    else if (key === 'class') node.className = value
    else if (key === 'text') node.textContent = value
    else if (key === 'value') node.value = value
    else node.setAttribute(key, value === true ? '' : value)
  }
  node.append(...children.flat().filter((c) => c || c === 0))
  return node
}

export const button = (cls, text, onclick, extra = {}) => el('button', { type: 'button', class: cls, text, onclick, ...extra })
export const link = (href, props = {}, ...children) => el('a', { href, ...props }, ...children)

const PATHS = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  bookmark: 'M6 3h12v18l-6-4-6 4z', book: 'M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  dice: 'M4 4h16v16H4zM9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', people: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 11a3 3 0 100-6M18 15a6 6 0 014 6',
  ticket: 'M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4zM14 7v10', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5', bell: 'M6 16V10a6 6 0 1112 0v6l2 2H4zM10 21h4', plus: 'M12 5v14M5 12h14', check: 'M4 12l5 5L20 6',
  heart: 'M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7', close: 'M6 6l12 12M18 6L6 18', more: 'M5 12h.01M12 12h.01M19 12h.01',
}
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', 'icon')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', PATHS[name])
  svg.append(path)
  return svg
}

let toastTimer
export function toast(message) {
  const box = document.getElementById('toast')
  // Inside an open dialog the page-level toast would be hidden behind it.
  const modal = document.getElementById('modal')
  ;(modal.open ? modal : document.body).append(box)
  box.textContent = message
  box.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => box.classList.remove('show'), 2400)
}

export function openModal(title, ...content) {
  const modal = document.getElementById('modal')
  const toastBox = document.getElementById('toast')
  if (toastBox.parentNode === modal) document.body.append(toastBox)
  modal.replaceChildren(
    button('close', '', () => modal.close(), { 'aria-label': 'Close' }),
    el('h2', { id: 'modal-title', text: title }), ...content.filter(Boolean))
  modal.firstChild.append(icon('close'))
  modal.setAttribute('aria-labelledby', 'modal-title')
  if (!modal.open) modal.showModal()
  return modal
}
export const closeModal = () => document.getElementById('modal').close()

export function confirmModal(title, text, label, action) {
  openModal(title, el('p', { class: 'muted', text }), el('div', { class: 'actions' },
    button('btn danger', label, async () => { try { await action(); closeModal() } catch (e) { toast(e.message) } }),
    button('btn ghost', 'Cancel', closeModal)))
}

export const field = (label, input, hint) => el('label', { class: 'field' }, el('span', { text: label }), input, hint && el('small', { text: hint }))

/** A form that shows the server's message inline and cannot be double submitted. */
export function form(submitLabel, fields, onSubmit, extra = []) {
  const error = el('p', { class: 'form-error', role: 'alert', hidden: true })
  const submit = el('button', { type: 'submit', class: 'btn primary', text: submitLabel })
  return el('form', {
    class: 'form', novalidate: true,
    onsubmit: async (event) => {
      event.preventDefault()
      error.hidden = true
      submit.disabled = true
      try { await onSubmit(Object.fromEntries(new FormData(event.target)), event.target) } catch (e) {
        error.textContent = e.message
        error.hidden = false
      }
      submit.disabled = false
    },
  }, ...fields, error, el('div', { class: 'actions' }, submit, ...extra))
}

export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
export const niceDate = (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('en-GB', options)

/* ---------- Data ---------- */

export const prepare = (film) => ({ ...film, genres: film.genres || [], rating: ranking(film) })
export const filmById = (id) => state.films.find((f) => f.id === id)
export const entryFor = (id) => state.entries.get(id)

/** Saved films joined with this person's entry, most recently changed first. */
export const myFilms = () => [...state.entries.values()]
  .map((e) => { const f = filmById(e.film_id); return f && { ...f, ...e, id: f.id } })
  .filter(Boolean)

export async function loadFilms() {
  const data = await api('/films')
  state.films = data.films.map(prepare)
  state.tmdb = data.tmdb
}

export async function loadLibrary() {
  if (!state.user) { state.entries = new Map(); state.diary = []; state.goals = {}; return }
  const data = await api('/library')
  state.entries = new Map(data.entries.map((e) => [e.film_id, e]))
  state.diary = data.diary
  state.goals = data.goals || {}
}

export async function loadSession() {
  const data = await api('/me')
  state.user = data.user
  state.unread = data.unread || 0
  await Promise.all([loadFilms(), loadLibrary()])
}

/** Remember a film that arrived from TMDB or a list so every page can show it. */
export function keep(film) {
  const found = filmById(film.id)
  if (found) return found
  const ready = prepare(film)
  state.films.push(ready)
  return ready
}

export function needAccount() {
  if (state.user) return false
  openModal('Keep your own film diary', el('p', { class: 'muted', text: 'A free account saves your watchlist, ratings, notes and lists, on any device.' }),
    el('div', { class: 'actions' },
      button('btn primary', 'Create account', () => { closeModal(); go(`/signup?next=${encodeURIComponent(location.pathname)}`) }),
      button('btn ghost', 'Sign in', () => { closeModal(); go(`/signin?next=${encodeURIComponent(location.pathname)}`) })))
  return true
}

const listeners = new Set()
export const onLibrary = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
const changed = () => { for (const fn of listeners) fn() }

export async function saveEntry(film, change, message) {
  if (needAccount()) return false
  try {
    const { entry } = await api(`/library/${encodeURIComponent(film.id)}`, { method: 'PUT', body: change })
    if (entry) state.entries.set(film.id, entry)
    else state.entries.delete(film.id)
    keep(film)
    changed()
    if (message) toast(message)
    return true
  } catch (e) {
    toast(e.message)
    return false
  }
}

export async function logViewing(film, body) {
  await api('/diary', { method: 'POST', body: { film_id: film.id, ...body } })
  await loadLibrary()
  keep(film)
  changed()
}

/* ---------- Navigation ---------- */

let render = () => {}
export const setRender = (fn) => { render = fn }
export function go(path, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', path)
  render()
}

// Each page registers what must be torn down (3D scenes, timers) when it is left.
const cleanups = []
export const onLeave = (fn) => cleanups.push(fn)
export const leave = () => { while (cleanups.length) cleanups.pop()() }

/* ---------- Film components ---------- */

// A designed title card is always there; the artwork fades in over it, so a slow or failed
// download never leaves a blank box.
export function posterImage(film, eager) {
  const box = el('div', { class: 'poster', role: 'img', 'aria-label': film.poster ? `Poster for ${film.title}` : film.title },
    el('span', { class: 'title-card', 'aria-hidden': 'true' }, el('strong', { text: film.title }), el('span', { text: film.year || '' })))
  if (!film.poster) return box
  const img = el('img', { alt: '', decoding: 'async', loading: eager ? 'eager' : 'lazy' })
  img.addEventListener('load', () => box.classList.add('loaded'))
  img.addEventListener('error', () => img.remove())
  if (film.poster.includes('/w500/')) {
    img.sizes = eager ? '(max-width: 600px) 60vw, 320px' : 'auto, 220px'
    img.srcset = [185, 342, 500].map((w) => `${film.poster.replace('/w500/', `/w${w}/`)} ${w}w`).join(', ')
  }
  img.src = film.poster
  box.append(img)
  return box
}

export function scoreLine(film) {
  if (film.score != null) return el('span', { class: 'score', text: `★ ${Number(film.score).toFixed(1)}`, title: film.source === 'tmdb' ? 'TMDB score out of 10' : 'Collection score out of 10' })
  if (film.average) return el('span', { class: 'score', text: `★ ${film.average.toFixed(1)}/5`, title: `Average of ${film.members} member rating${film.members === 1 ? '' : 's'}` })
  return el('span', { class: 'muted', text: 'Not rated yet' })
}

export const facts = (film) => [film.year, formatRuntime(film.runtime), film.director].filter(Boolean).join(' · ')
export const tags = (film) => el('div', { class: 'tags' }, film.genres.slice(0, 4).map((g) => link(`/browse?genre=${encodeURIComponent(g)}`, { class: 'tag', text: g })))

export function saveButton(film, long = false) {
  const node = button('', '', async () => {
    const e = entryFor(film.id)
    if (e?.status) await saveEntry(film, { status: null }, `${film.title} removed from your watchlist`)
    else await saveEntry(film, { status: 'want' }, `${film.title} added to your watchlist`)
    paint()
  })
  const paint = () => {
    const status = entryFor(film.id)?.status
    node.className = `${long ? 'btn ghost' : 'save'}${status ? ' on' : ''}`
    node.setAttribute('aria-pressed', String(!!status))
    node.setAttribute('aria-label', `${status ? 'Remove' : 'Add'} ${film.title} ${status ? 'from' : 'to'} watchlist`)
    node.replaceChildren(icon(status ? 'check' : 'plus'), ...(long ? [status === 'watched' ? 'Watched' : status ? 'On your watchlist' : 'Add to watchlist'] : []))
  }
  paint()
  return node
}

export function card(film, { reason, rank, extra } = {}) {
  const open = link(`/film/${encodeURIComponent(film.id)}`, { class: 'open', 'aria-label': `${film.title}${film.year ? `, ${film.year}` : ''}` },
    posterImage(film),
    el('span', { class: 'overlay', 'aria-hidden': 'true' }, el('strong', { text: film.title }), film.director && el('em', { text: film.director }), el('span', { class: 'plot', text: film.overview })))
  const mine = entryFor(film.id)
  return el('article', { class: `card${rank ? ' ranked' : ''}` },
    rank && el('span', { class: 'rank', 'aria-hidden': 'true', text: String(rank) }),
    el('div', { class: 'frame' }, open, saveButton(film)),
    el('h3', { text: film.title }),
    el('p', { class: 'meta' }, el('span', { text: String(film.year || '') }), scoreLine(film), mine?.stars ? el('span', { class: 'yours', text: `You ${mine.stars}/5` }) : null),
    reason && el('p', { class: 'reason', text: reason }),
    extra)
}

export function rail(title, subtitle, cards, more) {
  const track = el('div', { class: 'track' }, cards)
  const slide = (dir) => track.scrollBy({ left: dir * track.clientWidth * 0.8, behavior: 'smooth' })
  const arrow = (dir, name, word) => { const b = button('arrow', '', () => slide(dir), { 'aria-label': `Scroll ${title} ${word}` }); b.append(icon(name)); return b }
  return el('section', { class: 'rail reveal' },
    el('header', {},
      el('div', {}, el('h2', { text: title }), el('p', { class: 'muted', text: subtitle })),
      el('div', { class: 'arrows' }, more, arrow(-1, 'left', 'left'), arrow(1, 'right', 'right'))),
    track)
}

export function stars(value, onPick, label = 'Your rating') {
  const row = el('div', { class: 'stars', role: 'group', 'aria-label': label })
  const draw = (current) => row.replaceChildren(...[1, 2, 3, 4, 5].map((n) => button(n <= current ? 'on' : '', '★', async () => {
    const next = current === n ? 0 : n
    if (await onPick(next) !== false) { draw(next); row.children[n - 1].focus() }
  }, { 'aria-label': `${n} of 5 stars`, 'aria-pressed': String(current === n) })))
  draw(value)
  return row
}

export function download(name, type, data) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }))
  el('a', { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function copyLink(url, message = 'Link copied') {
  try { await navigator.clipboard.writeText(url); toast(message) } catch { window.prompt('Copy this link', url) }
}

export const niceTime = (date) => new Date(date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

/** A poster for drawing on a canvas. A separate URL, because the copy <img> cached has no CORS headers. */
export const loadPoster = (url) => new Promise((done) => {
  if (!url) return done(null)
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => done(img)
  img.onerror = () => done(null)
  img.src = `${url}?canvas`
})

export const emptyState = (title, text, ...actions) => el('div', { class: 'empty' },
  el('div', { class: 'spool', 'aria-hidden': 'true' }), el('h3', { text: title }), el('p', { class: 'muted', text }), el('div', { class: 'actions' }, actions))

export const pageHead = (title, text, ...actions) => el('header', { class: 'page-head' },
  el('div', {}, el('h1', { text: title }), text && el('p', { class: 'muted', text })), el('div', { class: 'actions' }, actions))

export const skeleton = (n = 8) => el('div', { class: 'grid', 'aria-hidden': 'true' }, Array.from({ length: n }, () => el('div', { class: 'skeleton' })))

export function countUp(value, format = (n) => String(Math.round(n))) {
  const node = el('strong', { text: format(value) })
  if (!value || matchMedia('(prefers-reduced-motion: reduce)').matches) return node
  const start = performance.now()
  const step = (now) => {
    const t = Math.min(1, (now - start) / 900)
    node.textContent = format(value * (1 - (1 - t) ** 3))
    if (t < 1) requestAnimationFrame(step)
  }
  node.textContent = format(0)
  requestAnimationFrame(step)
  return node
}

/** A fanned stack of small posters. One that cannot load leaves a plain card, not a broken image. */
export const fan = (posters, props = {}) => el('span', { class: 'fan', ...props }, posters.filter(Boolean).map((src) => {
  const img = el('img', { src: src.replace('/w500/', '/w185/'), alt: '', loading: 'lazy' })
  img.addEventListener('error', () => img.replaceWith(el('i')))
  return img
}))
