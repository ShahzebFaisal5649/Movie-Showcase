import { el, link, button, state, api, form, field, openModal, closeModal, emptyState, pageHead, countUp, today, onLeave, download, filmById, loadPoster, toast, go, loadLibrary } from '../core.js'
import { libraryStats, goalPace, formatRuntime } from '../logic.js'

const bars = (rows) => {
  const max = Math.max(...rows.map((r) => r[1]), 1)
  return el('ul', { class: 'hbars' }, rows.map(([label, n], i) => el('li', {}, el('span', { text: String(label) }), el('i', { style: `--w:${(n / max) * 100}%;--d:${i * 70}ms` }), el('b', { text: String(n) }))))
}
const panel = (title, ...content) => el('section', { class: 'panel reveal' }, el('h2', { text: title }), content)

function editGoal(year) {
  openModal(`Films to watch in ${year}`, form('Save goal', [
    field('Goal', el('input', { name: 'target', type: 'number', min: '0', max: '1000', inputmode: 'numeric', required: true, value: state.goals[year] || 52 }), 'Every diary entry counts. Enter 0 to remove the goal.'),
  ], async (data) => {
    await api('/goal', { method: 'PUT', body: { year, target: Number(data.target) } })
    await loadLibrary()
    closeModal()
    go('/stats', { replace: true })
  }))
}

function goalPanel(year, count) {
  const target = state.goals[year]
  if (!target) return el('section', { class: 'goal' }, el('div', {}, el('h2', { text: `Set a goal for ${year}` }), el('p', { class: 'muted', text: 'Choose how many films you want to see and follow your pace.' })), button('btn primary', 'Set a goal', () => editGoal(year)))
  const p = goalPace(target, count, today())
  const pace = !p.left ? 'Goal reached.' : p.ahead > 0 ? `${p.ahead} ahead of schedule.` : p.daysLeft <= 14 ? `${p.left} to go with ${p.daysLeft} day${p.daysLeft === 1 ? '' : 's'} left in the year.` : p.ahead < 0 ? `${-p.ahead} behind. About ${p.perWeek.toFixed(1)} a week gets you there.` : 'Right on schedule.'
  return el('section', { class: 'goal' },
    el('div', {}, el('h2', { text: `${count} of ${target} films in ${year}` }), el('p', { class: 'muted', text: pace }),
      el('div', { class: 'meter big', role: 'progressbar', 'aria-valuenow': String(count), 'aria-valuemin': '0', 'aria-valuemax': String(target), 'aria-label': 'Goal progress' }, el('i', { style: `--w:${p.share * 100}%` }))),
    button('btn ghost', 'Change goal', () => editGoal(year)))
}

/** The year on one poster-sized image: the figures and the best-rated films. */
async function yearCard(year) {
  const rows = state.diary.filter((v) => v.watched_on.startsWith(String(year)))
  const films = [...new Set(rows.map((v) => v.film_id))].map(filmById).filter(Boolean)
  const stars = (f) => state.entries.get(f.id)?.stars || 0
  const best = [...films].sort((a, b) => stars(b) - stars(a) || b.rating - a.rating).slice(0, 6)
  const minutes = rows.reduce((n, v) => n + (filmById(v.film_id)?.runtime || 0), 0)
  await document.fonts?.ready
  const images = await Promise.all(best.map((f) => loadPoster(f.poster)))
  const c = document.createElement('canvas')
  c.width = 1080
  c.height = 1350
  const g = c.getContext('2d')
  g.fillStyle = '#160a0c'
  g.fillRect(0, 0, 1080, 1350)
  g.fillStyle = '#7a1020'
  g.fillRect(40, 40, 1000, 250)
  g.fillStyle = '#fff4d6'
  g.textAlign = 'center'
  for (let x = 62; x < 1040; x += 40) for (const y of [60, 270]) { g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill() }
  g.font = '400 140px "Bebas Neue", Impact, sans-serif'
  g.fillText(`MY ${year} IN FILM`, 540, 215)
  const figures = [[String(rows.length), 'viewings'], [String(films.length), 'films'], [formatRuntime(minutes) || '0h', 'in the dark']]
  figures.forEach(([n, label], i) => {
    g.font = '700 70px "Bodoni Moda", Georgia, serif'
    g.fillText(n, 200 + i * 340, 400)
    g.font = '500 30px "Instrument Sans", system-ui, sans-serif'
    g.fillText(label, 200 + i * 340, 450)
  })
  best.forEach((f, i) => {
    const x = 85 + (i % 3) * 320, y = 510 + Math.floor(i / 3) * 405
    g.fillStyle = '#2e1618'
    g.fillRect(x, y, 270, 390)
    if (images[i]) g.drawImage(images[i], x, y, 270, 390)
    else { g.fillStyle = '#fff4d6'; g.font = '500 26px "Bodoni Moda", Georgia, serif'; g.fillText(f.title.slice(0, 22), x + 135, y + 195) }
  })
  g.fillStyle = '#e8d3b4'
  g.font = '500 24px "Instrument Sans", system-ui, sans-serif'
  g.fillText('Cinematic Showcase · posters from TMDB', 540, 1338)
  c.toBlob((blob) => download(`my-${year}-in-film.png`, 'image/png', blob))
}

export function stats() {
  const s = libraryStats(state.films, [...state.entries.values()], state.diary, today())
  const root = el('div', { class: 'wrap page' }, pageHead('Your viewing', 'Worked out from your diary and the films you marked as watched.'))
  const year = Number(today().slice(0, 4))
  root.append(goalPanel(year, s.thisYear))
  if (s.thisYear) root.append(el('p', { class: 'actions' }, button('btn ghost', `Download my ${year} poster`, () => yearCard(year).catch(() => toast('The image could not be made')))))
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
      shelf.className = ''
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
