import { el, link, button, state, myFilms, posterImage, facts, scoreLine, tags, saveButton, emptyState, pageHead, onLeave } from '../core.js'
import { tonightPool, genresOf } from '../logic.js'
import { select } from './browse.js'

export function tonight() {
  const choice = { from: myFilms().some((f) => f.status === 'want') ? 'want' : 'all', genre: '', length: '' }
  const host = el('div', { class: 'scene-drum' })
  const result = el('div', { class: 'pick', 'aria-live': 'polite' })
  const count = el('p', { class: 'muted' })
  let drum = null
  let shown = []
  let spinning = false

  const pool = () => {
    const films = choice.from === 'want' ? myFilms().filter((f) => f.status === 'want')
      : state.films.filter((f) => f.source !== 'custom' && state.entries.get(f.id)?.status !== 'watched')
    return tonightPool(films, choice)
  }
  const shuffle = (list) => list.map((f) => [Math.random(), f]).sort((a, b) => a[0] - b[0]).map(([, f]) => f)

  const spin = button('btn primary big', 'Pick a film', async () => {
    if (spinning || !shown.length) return
    const all = pool()
    if (!all.length) return
    const film = all[Math.floor(Math.random() * all.length)]
    if (!shown.includes(film)) shown[Math.floor(Math.random() * shown.length)] = film
    spinning = true
    spin.disabled = true
    result.replaceChildren()
    if (drum) { drum.setFilms(shown); await drum.spinTo(shown.indexOf(film)) }
    spinning = false
    spin.disabled = false
    result.replaceChildren(el('div', { class: 'pick-card fade' }, posterImage(film, true), el('div', {},
      el('p', { class: 'eyebrow', text: 'Tonight' }), el('h2', { text: film.title }),
      el('p', { class: 'meta' }, scoreLine(film), el('span', { text: facts(film) })), tags(film), el('p', { text: film.overview }),
      el('div', { class: 'actions' }, link(`/film/${film.id}`, { class: 'btn primary', text: 'Open film' }), saveButton(film, true)))))
    result.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  })

  const refresh = () => {
    const all = pool()
    shown = shuffle(all).slice(0, 14)
    count.textContent = all.length ? `${all.length} film${all.length === 1 ? '' : 's'} to choose from` : ''
    spin.disabled = !all.length
    drum?.setFilms(shown)
    host.hidden = !all.length
    result.replaceChildren(all.length ? '' : emptyState('Nothing fits', choice.from === 'want' ? 'Nothing on your watchlist matches. Try the whole collection.' : 'Try a longer running time or another genre.'))
  }

  import('../scenes/drum.js').then(async ({ mountDrum }) => {
    if (!host.isConnected) return
    drum = await mountDrum(host)
    if (!host.isConnected) return drum.dispose()
    onLeave(drum.dispose)
    drum.setFilms(shown)
  }).catch(() => host.remove())
  refresh()

  return el('div', { class: 'wrap page' },
    pageHead('Tonight', 'Say how long you have and what you are in the mood for.'),
    el('div', { class: 'controls' },
      select('Choose from', choice.from, [['want', 'My watchlist'], ['all', 'Films I have not watched']], (v) => { choice.from = v; refresh() }),
      select('Mood', '', [['', 'Any genre'], ...genresOf(state.films).map((g) => [g, g])], (v) => { choice.genre = v; refresh() }),
      select('Time available', '', [['', 'Any length'], ['100', 'Under 1h 40m'], ['120', 'Up to 2 hours'], ['150', 'Up to 2h 30m'], ['180', 'Up to 3 hours']], (v) => { choice.length = v; refresh() })),
    count, host, el('div', { class: 'spin-row' }, spin), result)
}
