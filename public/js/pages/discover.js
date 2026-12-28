import { el, link, button, state, myFilms, card, rail, posterImage, facts, scoreLine, tags, saveButton, go, onLeave, onLibrary, icon } from '../core.js'
import { filterAndSort, recommend, byDecade, trailerUrl } from '../logic.js'

export function discover() {
  const films = state.films.filter((f) => f.source !== 'custom')
  const spotlight = filterAndSort(films).slice(0, 5)
  let spot = 0
  const hero = el('section', { class: 'hero', 'aria-label': 'Spotlight' })
  const draw = () => {
    const m = spotlight[spot]
    if (!m) return
    hero.replaceChildren(el('div', { class: 'hero-inner fade' },
      el('div', { class: 'hero-copy' },
        el('p', { class: 'eyebrow', text: `Now showing · ranked No. ${spot + 1}` }),
        el('h1', { text: m.title }),
        el('p', { class: 'meta' }, scoreLine(m), el('span', { text: facts(m) })),
        tags(m),
        el('p', { class: 'lead', text: m.overview }),
        el('div', { class: 'actions' },
          el('a', { class: 'btn primary', href: trailerUrl(m), target: '_blank', rel: 'noopener', text: 'Watch trailer' }),
          link(`/film/${m.id}`, { class: 'btn ghost', text: 'More info' }),
          saveButton(m, true))),
      link(`/film/${m.id}`, { class: 'hero-poster', 'aria-label': `Open ${m.title}` }, posterImage(m, true)),
      el('ol', { class: 'programme', 'aria-label': 'Spotlight films' }, spotlight.map((s, i) =>
        el('li', {}, button(i === spot ? 'on' : '', s.title, () => { spot = i; draw() }, { 'aria-current': String(i === spot) }))))))
  }
  draw()
  const timer = setInterval(() => {
    if (window.scrollY > 300 || hero.matches(':hover, :focus-within') || document.getElementById('modal').open || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    spot = (spot + 1) % spotlight.length
    draw()
  }, 8000)
  onLeave(() => clearInterval(timer))

  const rails = el('div', {})
  const drawRails = () => {
    const positions = [...rails.querySelectorAll('.track')].map((t) => t.scrollLeft)
    const saved = myFilms()
    const out = []
    const picks = recommend(films, saved, 10)
    if (picks.length) out.push(rail('Recommended for you', 'Scored from the genres and directors you saved', picks.map((p) => card(p.movie, { reason: p.reason }))))
    const next = saved.filter((f) => f.status === 'want')
    if (next.length) out.push(rail('Up next on your watchlist', `${next.length} waiting`, next.slice(0, 12).map((f) => card(f)), link('/watchlist', { class: 'link', text: 'View all' })))
    out.push(rail('Top 10 by rating', 'The highest scores in the collection', filterAndSort(films).slice(0, 10).map((m, i) => card(m, { rank: i + 1 }))))
    const modern = films.filter((m) => m.year >= 2010)
    if (modern.length > 3) out.push(rail('Since 2010', 'Newer favourites, latest first', filterAndSort(modern, { sort: 'year' }).map((m) => card(m))))
    const nineties = byDecade(films, 1990)
    if (nineties.length > 3) out.push(rail('Nineties classics', 'A decade that keeps coming back', filterAndSort(nineties).map((m) => card(m))))
    const old = films.filter((m) => m.year < 1985)
    if (old.length > 3) out.push(rail('Before 1985', 'The films the others learned from', filterAndSort(old, { sort: 'oldest' }).map((m) => card(m))))
    rails.replaceChildren(...out)
    rails.querySelectorAll('.rail').forEach((r) => r.classList.add('in'))
    rails.querySelectorAll('.track').forEach((t, i) => { t.scrollLeft = positions[i] || 0 })
  }
  drawRails()
  onLeave(onLibrary(drawRails))

  const host = el('div', { id: 'reel' }, el('p', { class: 'reel-wait', text: 'Loading the reel' }))
  const reelFilms = filterAndSort(films).slice(0, 40)
  const open = (f) => go(`/film/${f.id}`)
  // Without WebGL or the library, the timeline is a plain scrolling row.
  const flat = () => {
    host.className = 'flat'
    host.replaceChildren(el('div', { class: 'strip' }, [...reelFilms].sort((a, b) => a.year - b.year).map((m) =>
      link(`/film/${m.id}`, { class: 'mini' }, posterImage(m), el('span', { text: `${m.year} · ${m.title}` })))))
  }
  // three.js is only fetched once the reel is about to be seen.
  const watcher = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return
    watcher.disconnect()
    try {
      const { mountReel } = await import('../scenes/reel.js')
      if (!host.isConnected) return
      const reel = await mountReel(host, { films: reelFilms, onOpen: open })
      if (host.isConnected) onLeave(reel.dispose)
      else reel.dispose()
    } catch { flat() }
  }, { rootMargin: '200px' })
  watcher.observe(host)
  onLeave(() => watcher.disconnect())

  const quick = el('div', { class: 'quick' },
    link('/tonight', { class: 'quick-link' }, icon('dice'), el('span', {}, el('strong', { text: 'What shall we watch tonight?' }), el('small', { text: 'Pick a mood and a running time' }))),
    link('/browse', { class: 'quick-link' }, icon('grid'), el('span', {}, el('strong', { text: `Browse ${films.length} films` }), el('small', { text: 'Search, filter, or add one that is missing' }))))

  return el('div', {}, hero,
    el('div', { class: 'wrap' }, quick),
    el('section', { class: 'reel-section', 'aria-labelledby': 'reel-title' },
      el('header', {}, el('h2', { id: 'reel-title', text: 'The reel' }), el('p', { class: 'muted', text: 'The collection in release order. Drag the film, use the arrows, or select a frame.' })), host),
    el('div', { class: 'wrap' }, rails))
}
