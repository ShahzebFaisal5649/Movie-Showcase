import { el, link, state, emptyState, pageHead, countUp, today, onLeave } from '../core.js'
import { libraryStats } from '../logic.js'

const bars = (rows) => {
  const max = Math.max(...rows.map((r) => r[1]), 1)
  return el('ul', { class: 'hbars' }, rows.map(([label, n], i) => el('li', {}, el('span', { text: String(label) }), el('i', { style: `--w:${(n / max) * 100}%;--d:${i * 70}ms` }), el('b', { text: String(n) }))))
}
const panel = (title, ...content) => el('section', { class: 'panel reveal' }, el('h2', { text: title }), content)

export function stats() {
  const s = libraryStats(state.films, [...state.entries.values()], state.diary, today())
  const root = el('div', { class: 'wrap page' }, pageHead('Your viewing', 'Worked out from your diary and the films you marked as watched.'))
  if (!s.films) {
    root.append(emptyState('Nothing to count yet', 'Mark a film as watched or log a viewing and your figures appear here.', link('/browse', { class: 'btn primary', text: 'Find films' })))
    return root
  }
  root.append(el('div', { class: 'stats' },
    [[s.films, 'Films watched'], [s.minutes / 60, 'Hours', (n) => String(Math.round(n))], [s.thisYear, 'Diary entries this year'], [s.average, 'Average rating', (n) => (n ? n.toFixed(1) : 'None')]]
      .map(([value, label, format]) => el('div', { class: 'stat' }, countUp(value, format), el('span', { text: label })))))

  const shelf = el('div', { class: 'scene-shelf' })
  if (s.decades.length) {
    root.append(panel('The shelf', el('p', { class: 'muted', text: 'One stack of cans for each decade you have watched. Drag to turn.' }), shelf))
    import('../scenes/shelf.js').then(async ({ mountShelf }) => {
      if (!shelf.isConnected) return
      const dispose = await mountShelf(shelf, s.decades)
      if (shelf.isConnected) onLeave(dispose)
      else dispose()
    }).catch(() => {
      shelf.previousElementSibling.textContent = 'Films watched in each decade.'
      shelf.replaceChildren(bars(s.decades.map(([d, n]) => [`${d}s`, n])))
    })
  }

  const max = Math.max(...s.months.map((m) => m.count), 1)
  root.append(el('div', { class: 'panels' },
    panel('Last twelve months', el('div', { class: 'columns' }, s.months.map((m, i) =>
      el('div', { title: `${m.count} in ${m.key}` }, el('b', { text: m.count ? String(m.count) : '' }), el('i', { style: `--h:${(m.count / max) * 100}%;--d:${i * 50}ms` }), el('span', { text: m.label }))))),
    panel('Your ratings', bars(s.stars.map((n, i) => [`${i + 1} star${i ? 's' : ''}`, n]).reverse())),
    panel('Genres', bars(s.genres.slice(0, 6))),
    panel('Directors', bars(s.directors.slice(0, 6)))))
  return root
}
