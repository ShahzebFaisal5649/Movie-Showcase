// Plan a double bill or a marathon: running order with clock times. Works without an account.
import { el, link, button, state, api, myFilms, filmById, posterImage, emptyState, pageHead, needAccount, go, toast, today, niceDate, niceTime, download, copyLink } from '../core.js'
import { runningOrder, icsFile, formatRuntime } from '../logic.js'
import { filmPicker } from './picker.js'

const STORE = 'movie-showcase:marathon'
const MAX = 8

export const readPlan = () => {
  let saved = {}
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {} } catch { /* a new plan */ }
  return { films: Array.isArray(saved.films) ? saved.films : [], date: saved.date >= today() ? saved.date : today(), time: saved.time || '18:00', intro: saved.intro ?? 10, gap: saved.gap ?? 20 }
}
export const savePlan = (plan) => { try { localStorage.setItem(STORE, JSON.stringify(plan)) } catch { /* not kept */ } }

export function marathon() {
  const plan = readPlan()
  const shared = new URLSearchParams(location.search).get('films')
  if (shared) { plan.films = shared.split(','); history.replaceState(null, '', '/marathon') }
  plan.films = [...new Set(plan.films)].filter(filmById).slice(0, MAX)

  const sheet = el('div', { class: 'programme-sheet' })
  const draw = () => {
    savePlan(plan)
    const films = plan.films.map(filmById).filter(Boolean)
    if (!films.length) {
      sheet.replaceChildren(emptyState('No films yet', 'Add two for a double bill, or take a ready-made set below.'))
      return
    }
    const order = runningOrder(films, new Date(`${plan.date}T${plan.time || '18:00'}`), { intro: Number(plan.intro) || 0, gap: Number(plan.gap) || 0 })
    const nextDay = order.ends.toDateString() !== new Date(`${plan.date}T12:00`).toDateString()
    sheet.replaceChildren(
      el('header', {}, el('p', { class: 'eyebrow', text: films.length === 2 ? 'Double bill' : films.length > 2 ? 'Marathon' : 'Single feature' }),
        el('h2', { text: niceDate(plan.date, { weekday: 'long', day: 'numeric', month: 'long' }) }),
        el('p', { class: 'muted', text: `Doors ${plan.time}, ends ${niceTime(order.ends)}${nextDay ? ' the next day' : ''}. ${formatRuntime(order.minutes)} in the room.` })),
      el('ol', {}, order.rows.map((r) => el('li', {},
        el('time', {}, el('strong', { text: niceTime(r.start) }), el('small', { text: `to ${niceTime(r.end)}` })),
        el('span', { class: 'thumb' }, posterImage(r.film)),
        el('span', { class: 'grow' }, link(`/film/${r.film.id}`, { class: 'title', text: r.film.title }),
          el('small', { class: 'muted', text: `${r.assumed ? 'Length unknown, 2h 00m assumed' : formatRuntime(r.film.runtime)} · ${r.film.director || r.film.year || ''}` }))))),
      el('div', { class: 'actions no-print' },
        button('btn primary', 'Add to calendar', () => download('marathon.ics', 'text/calendar', icsFile(order.rows.map((r, i) => ({ uid: `${plan.date}-${i}-${r.film.id}`, start: r.start, end: r.end, title: r.film.title }))))),
        button('btn ghost', 'Copy link', () => copyLink(`${location.origin}/marathon?films=${plan.films.map(encodeURIComponent).join(',')}`)),
        button('btn ghost', 'Print', () => window.print()),
        button('btn ghost', 'Save as list', async () => {
          if (needAccount()) return
          try {
            const { id } = await api('/lists', { method: 'POST', body: { title: `Marathon, ${niceDate(plan.date)}`, description: 'A running order from the marathon planner.', visibility: 'link' } })
            for (const film_id of plan.films) await api(`/lists/${id}/films`, { method: 'POST', body: { film_id } })
            go(`/list/${id}`)
          } catch (e) { toast(e.message) }
        })))
  }

  const picker = filmPicker(plan.films, { max: MAX, onChange: draw })
  const input = (label, type, key, extra = {}) => el('label', { class: 'field' }, el('span', { text: label }),
    el('input', { type, value: plan[key], ...extra, onchange: (e) => { plan[key] = e.target.value || readPlan()[key]; draw() } }))
  const use = (films) => { plan.films.splice(0, plan.films.length, ...films.map((f) => f.id)); picker.redraw(); draw() }

  const catalogue = state.films.filter((f) => f.source === 'catalog')
  const directors = [...new Set(catalogue.map((f) => f.director).filter(Boolean))]
    .map((d) => [d, catalogue.filter((f) => f.director === d).sort((a, b) => a.year - b.year)]).filter(([, films]) => films.length >= 3).slice(0, 4)
  const waiting = myFilms().filter((f) => f.status === 'want')
  draw()

  return el('div', { class: 'wrap page' },
    pageHead('Marathon planner', 'A running order with real clock times, breaks included.'),
    el('div', { class: 'planner' },
      el('section', { class: 'panel no-print' }, el('h2', { text: 'Your films' }), picker.node,
        el('div', { class: 'pair' }, input('Date', 'date', 'date', { min: today() }), input('Doors open', 'time', 'time')),
        el('div', { class: 'pair' }, input('Minutes before the first film', 'number', 'intro', { min: '0', max: '90' }), input('Break between films', 'number', 'gap', { min: '0', max: '120' })),
        el('h3', { text: 'Ready-made sets' }),
        el('div', { class: 'chips wrapping' },
          waiting.length > 1 ? button('chip', 'From my watchlist', () => use(waiting.slice(0, 3))) : null,
          directors.map(([name, films]) => button('chip', name, () => use(films.slice(0, 3)))))),
      sheet))
}
