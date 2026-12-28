import { el, link, button, state, api, myFilms, card, stars, saveEntry, emptyState, pageHead, posterImage, niceDate, today, confirmModal, loadLibrary, loadFilms, toast, onLibrary, onLeave, keep, filmById, countUp, icon } from '../core.js'
import { filterAndSort, libraryStats, formatRuntime, toCsv } from '../logic.js'
import { select } from './browse.js'

const view = { tab: 'want', sort: 'added', search: '' }
const OLD_STORE = 'movie-showcase:watchlist'

function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  el('a', { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const exportData = () => myFilms().map((f) => ({
  id: f.id, title: f.title, year: f.year, runtime: f.runtime, genres: f.genres, director: f.director, poster: f.poster, overview: f.overview,
  status: f.status, stars: f.stars, favourite: f.favourite, note: f.note,
  viewings: state.diary.filter((d) => d.film_id === f.id).map((d) => d.watched_on),
}))

export async function importFilms(films) {
  const { added, skipped } = await api('/import', { method: 'POST', body: { films } })
  await loadFilms()
  await loadLibrary()
  toast(`Added ${added} film${added === 1 ? '' : 's'}${skipped ? `, ${skipped} already there or unreadable` : ''}`)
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
    type: 'file', accept: 'application/json,.json', hidden: true, 'aria-label': 'Import file',
    onchange: async () => {
      const picked = file.files[0]
      file.value = ''
      if (!picked) return
      try {
        if (picked.size > 400000) return toast('That file is too large')
        let films
        try { films = JSON.parse(await picked.text()) } catch { return toast('That file is not a watchlist') }
        if (!Array.isArray(films)) return toast('That file is not a watchlist')
        await importFilms(films)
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
      button('btn ghost', 'Import', () => file.click()), file),
    deviceBanner(draw), stats, tabs,
    el('div', { class: 'controls' },
      el('input', { type: 'search', placeholder: 'Search your films', 'aria-label': 'Search your films', value: view.search, oninput: (e) => { view.search = e.target.value; draw() } }),
      select('Sort', view.sort, [['added', 'Recently changed'], ['mine', 'Your rating'], ['rating', 'Highest rated'], ['year', 'Newest'], ['title', 'Title A to Z'], ['shortest', 'Shortest first']], (v) => { view.sort = v; draw() })),
    body)
}

export function diary() {
  const body = el('div', {})
  const draw = () => {
    if (!state.diary.length) {
      body.replaceChildren(emptyState('No viewings logged', 'Open a film and choose “Log a viewing” to start your diary.', link('/browse', { class: 'btn primary', text: 'Find a film' })))
      return
    }
    const months = new Map()
    for (const v of state.diary) {
      const key = v.watched_on.slice(0, 7)
      months.set(key, [...(months.get(key) || []), v])
    }
    body.replaceChildren(...[...months].map(([month, rows]) => el('section', { class: 'month reveal in' },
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
          el('div', {}, link(`/film/${film.id}`, { class: 'title', text: film.title }), el('small', { class: 'muted', text: [film.year, v.rewatch && 'Rewatch'].filter(Boolean).join(' · ') })),
          el('span', { class: 'score', text: mine?.stars ? '★'.repeat(mine.stars) : '' }),
          remove)
      })))))
  }
  draw()
  return el('div', { class: 'wrap page narrow' }, pageHead('Diary', 'Every viewing, newest first.'), body)
}
