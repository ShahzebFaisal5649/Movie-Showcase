import { el, link, state, posterImage, card, go, onLeave } from '../core.js'
import { filterAndSort, runningOrder, formatRuntime } from '../logic.js'

export function landing() {
  const films = filterAndSort(state.films.filter((f) => !f.source || f.source === 'catalog'))
  const stage = el('div', { class: 'scene-hero' })
  // Without WebGL the still of the auditorium behind the scene is what remains.
  const flat = () => { stage.replaceChildren(); stage.setAttribute('role', 'img'); stage.setAttribute('aria-label', 'A cinema auditorium with red velvet seats and curtains') ; stage.classList.add('flat') }

  /** Loads a scene into `host`, and takes it down with the page. */
  const mount = (host, load, fail) => load()
    .then((dispose) => { if (dispose) { if (host.isConnected) onLeave(dispose); else dispose() } })
    .catch(fail)

  mount(stage, async () => {
    const { mountHall } = await import('../scenes/hall.js')
    if (!stage.isConnected) return
    return (await mountHall(stage, { rows: 5, cols: 10, films: films.slice(0, 8), onScreen: (f) => f && go(`/film/${f.id}`) })).dispose
  }, flat)

  // The projector is further down, so it is only loaded when it comes close.
  const booth = el('div', { class: 'scene-booth' })
  const watcher = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return
    watcher.disconnect()
    mount(booth, async () => {
      const { mountBooth } = await import('../scenes/booth.js')
      return booth.isConnected ? mountBooth(booth) : null
    }, () => booth.remove())
  }, { rootMargin: '300px' })
  watcher.observe(booth)
  onLeave(() => watcher.disconnect())

  const feature = (eyebrow, title, text, visual, action) => el('section', { class: 'feature reveal' },
    el('div', {}, el('p', { class: 'eyebrow', text: eyebrow }), el('h2', { text: title }), el('p', { class: 'lead', text }), action), visual)

  const diary = el('ol', { class: 'mock diary-mock', 'aria-hidden': 'true' }, films.slice(0, 4).map((f, i) =>
    el('li', {}, posterImage(f), el('span', {}, el('strong', { text: f.title }), el('small', { text: `${f.year} · ${f.director}` })), el('b', { text: '★'.repeat(5 - (i % 2)) }))))
  const seats = el('div', { class: 'mock seats-mock', 'aria-hidden': 'true' }, el('p', { class: 'screen-mark', text: 'Screen' }),
    ['A', 'B', 'C', 'D'].map((row, r) => el('div', { class: 'seat-row' }, el('b', { text: row }), Array.from({ length: 8 }, (_, c) => el('span', { class: `${[10, 11, 12, 19, 20].includes(r * 8 + c) ? 'on' : ''}${c === 4 ? ' aisle' : ''}` })))))
  const night = new Date()
  night.setHours(18, 0, 0, 0)
  const bill = runningOrder(films.slice(0, 3), night)
  const clock = el('ol', { class: 'mock diary-mock', 'aria-hidden': 'true' }, bill.rows.map((r) =>
    el('li', {}, posterImage(r.film), el('span', {}, el('strong', { text: r.film.title }), el('small', { text: formatRuntime(r.film.runtime) })), el('b', { text: r.start.toTimeString().slice(0, 5) }))))

  return el('div', { class: 'landing' },
    el('section', { class: 'intro' },
      stage,
      el('div', { class: 'marquee' },
        el('div', {},
          el('h1', {}, 'Every film you love, ', el('em', { text: 'kept in one place.' })),
          el('p', { class: 'lead', text: 'Save what you want to watch, log what you have seen, and plan the next film night with seats and a vote.' })),
        el('div', { class: 'actions' },
          link('/signup', { class: 'btn primary big', text: 'Create free account' }),
          link('/discover', { class: 'btn ghost big', text: 'Look around first' })))),
    el('section', { class: 'rail reveal' },
      el('header', {}, el('div', {}, el('h2', { text: 'On the programme' }), el('p', { class: 'muted', text: `${films.length} films to start from, and you can add any other.` })), link('/browse', { class: 'link', text: 'See all films' })),
      el('div', { class: 'track' }, films.slice(0, 12).map((f) => card(f)))),
    feature('Film nights', 'Send one link, fill the room', 'Set a date and a shortlist. Friends vote and pick their seat from the link, without signing up.', seats, link('/nights', { class: 'btn ghost', text: 'See film nights' })),
    feature('Marathon planner', 'A double bill that ends on time', 'Put films in order and get start times, breaks and the hour you will finish. Add it to your calendar.', clock, link('/marathon', { class: 'btn ghost', text: 'Plan a marathon' })),
    feature('Diary and ratings', 'Remember what you thought', 'Log each viewing with its date, where you saw it and who with. Keep a ticket stub, set a goal for the year and see your figures.', diary),
    el('section', { class: 'booth reveal' },
      el('div', {}, el('h2', { text: 'Bring your history with you' }),
        el('p', { class: 'lead', text: 'Import the CSV files from a Letterboxd export. Your films, ratings and viewing dates move across, and you can export them again at any time.' }),
        el('div', { class: 'actions' }, link('/signup', { class: 'btn primary big', text: 'Create free account' }), link('/signin', { class: 'btn ghost big', text: 'Sign in' }))),
      booth))
}
