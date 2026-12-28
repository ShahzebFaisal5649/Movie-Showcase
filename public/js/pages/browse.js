import { el, button, link, state, card, keep, api, myFilms, emptyState, pageHead, openModal, closeModal, form, field, go, needAccount, loadFilms, toast, onLibrary, onLeave, skeleton } from '../core.js'
import { filterAndSort, genresOf } from '../logic.js'

const filters = { search: '', genre: '', decade: '', length: '', sort: 'rating', source: 'collection' }
let live = null

export const select = (label, value, options, onchange) => {
  const node = el('select', { 'aria-label': label, onchange: () => onchange(node.value) }, options.map(([v, text]) => el('option', { value: v, text })))
  node.value = value
  return node
}

export function addFilmModal(prefill = '') {
  if (needAccount()) return
  const genres = genresOf(state.films)
  openModal('Add a film', el('p', { class: 'muted', text: 'For anything the collection is missing. Films you add are visible to you, and to others only inside lists you share.' }),
    form('Add film', [
      field('Title', el('input', { name: 'title', required: true, maxlength: '140', value: prefill })),
      el('div', { class: 'pair' },
        field('Year', el('input', { name: 'year', type: 'number', min: '1888', inputmode: 'numeric' })),
        field('Minutes', el('input', { name: 'runtime', type: 'number', min: '1', max: '900', inputmode: 'numeric' }))),
      field('Director', el('input', { name: 'director', maxlength: '80' })),
      field('Genre', el('select', { name: 'genre' }, el('option', { value: '', text: 'Choose' }), genres.map((g) => el('option', { value: g, text: g })))),
      field('Synopsis', el('textarea', { name: 'overview', rows: '3', maxlength: '600' })),
    ], async ({ genre, ...data }) => {
      const { id } = await api('/films', { method: 'POST', body: { ...data, genres: genre ? [genre] : [] } })
      await loadFilms()
      closeModal()
      go(`/film/${id}`)
    }))
}

export function browse() {
  const query = new URLSearchParams(location.search)
  if (query.has('genre') || query.has('q')) Object.assign(filters, { genre: query.get('genre') || '', search: query.get('q') || '', decade: '', length: '', source: 'collection' })
  const grid = el('div', { class: 'grid' })
  const empty = el('div', {})
  const count = el('p', { class: 'muted', 'aria-live': 'polite' })

  const draw = () => {
    const pool = filters.source === 'tmdb' ? live || [] : state.films
    const list = filterAndSort(pool, filters)
    count.textContent = `${list.length} film${list.length === 1 ? '' : 's'}`
    grid.replaceChildren(...list.map((m) => card(m)))
    empty.replaceChildren()
    if (!list.length) empty.append(emptyState('No films match', 'Try another search, genre, decade or running time.',
      button('btn primary', 'Clear filters', () => { Object.assign(filters, { search: '', genre: '', decade: '', length: '' }); go('/browse') }),
      filters.search && button('btn ghost', `Add “${filters.search.slice(0, 40)}”`, () => addFilmModal(filters.search))))
  }

  // With TMDB connected, typing also searches beyond the collection.
  let timer
  const searchTmdb = () => {
    clearTimeout(timer)
    const term = filters.search.trim()
    if (filters.source !== 'tmdb' || term.length < 3) return
    timer = setTimeout(async () => {
      try {
        const data = await api(`/tmdb?q=${encodeURIComponent(term)}`)
        for (const m of data.movies) { const film = keep(m); if (!live.includes(film)) live.push(film) }
        draw()
      } catch (e) { toast(e.message) }
    }, 350)
  }
  onLeave(() => clearTimeout(timer))

  const source = state.tmdb && el('div', { class: 'segment', role: 'group', 'aria-label': 'Film source' },
    [['collection', 'Collection'], ['tmdb', 'Live TMDB']].map(([key, text]) => button(filters.source === key ? 'on' : '', text, async (e) => {
      if (key === 'tmdb' && !live) {
        grid.replaceChildren(...skeleton().children)
        try { live = (await api('/tmdb')).movies.map(keep) } catch (error) { toast(error.message); return draw() }
      }
      filters.source = key
      for (const b of e.target.parentNode.children) b.classList.toggle('on', b === e.target)
      draw()
    })))

  const genres = el('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by genre' })
  const drawGenres = () => genres.replaceChildren(...['', ...genresOf(state.films)].map((g) =>
    button(`chip${filters.genre === g ? ' on' : ''}`, g || 'All genres', () => { filters.genre = g; drawGenres(); draw() }, { 'aria-pressed': String(filters.genre === g) })))
  const decades = [...new Set(state.films.map((m) => m.year && Math.floor(m.year / 10) * 10).filter(Boolean))].sort()

  drawGenres()
  draw()
  onLeave(onLibrary(draw))

  return el('div', { class: 'wrap page' },
    pageHead('Browse films', 'Search by title or director.', source, button('btn ghost', 'Add a film', () => addFilmModal())),
    el('div', { class: 'controls' },
      el('input', { type: 'search', placeholder: 'Search title or director', 'aria-label': 'Search films', value: filters.search, oninput: (e) => { filters.search = e.target.value; draw(); searchTmdb() } }),
      select('Filter by decade', filters.decade, [['', 'Any decade'], ...decades.map((d) => [String(d), `${d}s`])], (v) => { filters.decade = v; draw() }),
      select('Filter by running time', filters.length, [['', 'Any length'], ['120', 'Up to 2 hours'], ['150', 'Up to 2h 30m'], ['180', 'Up to 3 hours']], (v) => { filters.length = v; draw() }),
      select('Sort films', filters.sort, [['rating', 'Highest rated'], ['year', 'Newest'], ['oldest', 'Oldest'], ['title', 'Title A to Z'], ['shortest', 'Shortest first']], (v) => { filters.sort = v; draw() })),
    genres, count, grid, empty)
}
