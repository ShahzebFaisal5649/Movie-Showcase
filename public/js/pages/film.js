import { el, link, button, state, api, keep, filmById, entryFor, card, posterImage, facts, scoreLine, tags, saveButton, stars, saveEntry, logViewing, needAccount, openModal, closeModal, confirmModal, form, field, today, niceDate, emptyState, toast, onLeave, onLibrary, icon, go } from '../core.js'
import { recommend, trailerUrl, formatRuntime } from '../logic.js'
import { newList } from './lists.js'
import { venueFields } from './library.js'
import { readPlan, savePlan } from './marathon.js'

export function logModal(film, after) {
  if (needAccount()) return
  openModal(`Log ${film.title}`, form('Add to diary', [
    field('Watched on', el('input', { name: 'watched_on', type: 'date', required: true, max: today(), value: today() })),
    field('Rating', el('select', { name: 'stars', value: '' }, el('option', { value: '', text: entryFor(film.id)?.stars ? 'Keep my rating' : 'No rating' }), [5, 4, 3, 2, 1].map((n) => el('option', { value: n, text: `${n} of 5` })))),
    venueFields(),
  ], async (data) => {
    await logViewing(film, { watched_on: data.watched_on, venue: data.venue, company: data.company, ...(data.stars && { stars: Number(data.stars) }) })
    closeModal()
    toast('Added to your diary')
    after?.()
  }))
}

async function listModal(film) {
  if (needAccount()) return
  try {
    const { mine } = await api('/lists')
    openModal('Add to a list', mine.length
      ? el('ul', { class: 'pick-list' }, mine.map((l) => el('li', {}, button('', `${l.title} · ${l.count}`, async () => {
        try {
          await api(`/lists/${l.id}/films`, { method: 'POST', body: { film_id: film.id } })
          closeModal()
          toast(`Added to ${l.title}`)
        } catch (e) { toast(e.message) }
      }))))
      : el('p', { class: 'muted', text: 'You have no lists yet.' }),
    el('div', { class: 'actions' }, button('btn primary', 'New list with this film', () => newList(film))))
  } catch (e) { toast(e.message) }
}

export async function filmPage(id) {
  const data = await api(`/films/${encodeURIComponent(id)}`)
  const film = keep(data.film)
  const extra = data.details
  const root = el('div', { class: 'wrap page' })

  const actions = el('div', {})
  const drawActions = () => {
    const e = entryFor(film.id)
    const toggle = (name, on, label, activeLabel, change) => {
      const b = button(`btn ghost${on ? ' on' : ''}`, '', () => saveEntry(film, change), { 'aria-pressed': String(!!on) })
      b.append(icon(name), on ? activeLabel : label)
      return b
    }
    const viewings = state.diary.filter((d) => d.film_id === film.id)
    const note = el('textarea', { id: 'note', rows: '3', maxlength: '500', placeholder: 'What stayed with you? Only you can see this.' })
    note.value = e?.note || ''
    actions.replaceChildren(
      el('div', { class: 'actions' },
        toggle('bookmark', e?.status === 'want', 'Want to watch', 'On your watchlist', { status: e?.status === 'want' ? null : 'want' }),
        toggle('check', e?.status === 'watched', 'Watched', 'Watched', { status: e?.status === 'watched' ? null : 'watched' }),
        toggle('heart', e?.favourite, 'Favourite', 'Favourite', { favourite: !e?.favourite }),
        button('btn ghost', 'Log a viewing', () => logModal(film)),
        button('btn ghost', 'Add to list', () => listModal(film))),
      el('div', { class: 'journal' },
        el('div', { class: 'rating-row' }, el('span', { text: 'Your rating' }), stars(e?.stars || 0, (n) => saveEntry(film, { stars: n }))),
        el('label', { for: 'note', text: 'Private note' }), note,
        el('div', { class: 'actions' }, button('btn ghost small', 'Save note', () => saveEntry(film, { note: note.value }, 'Note saved'))),
        viewings.length ? el('p', { class: 'muted', text: `Watched ${viewings.map((v) => niceDate(v.watched_on)).join(', ')}` }) : null))
  }
  drawActions()
  onLeave(onLibrary(drawActions))

  /* Reviews */
  const reviews = el('div', { class: 'reviews' })
  const loadReviews = async () => {
    const { reviews: list } = await api(`/films/${encodeURIComponent(film.id)}/reviews`)
    const mine = list.find((r) => r.mine)
    const write = () => {
      if (needAccount()) return
      const body = el('textarea', { name: 'body', rows: '6', required: true, maxlength: '2000' })
      body.value = mine?.body || ''
      openModal(mine ? 'Edit your review' : `Review ${film.title}`, form('Publish review', [
        field('Review', body, 'Public, under your name.'),
        el('label', { class: 'check' }, el('input', { type: 'checkbox', name: 'spoiler', ...(mine?.spoiler && { checked: true }) }), 'This gives away the story'),
      ], async (d) => {
        await api(`/films/${encodeURIComponent(film.id)}/review`, { method: 'PUT', body: { body: d.body, spoiler: !!d.spoiler } })
        keep(film)
        closeModal()
        await loadReviews()
      }))
    }
    const item = (r) => {
      const text = el('p', { class: 'review-body', text: r.body })
      const body = r.spoiler && !r.mine
        ? el('div', {}, button('btn ghost small', 'Contains spoilers. Show review', (ev) => ev.target.parentNode.replaceWith(text)))
        : text
      const act = async (path, payload, message) => {
        if (needAccount()) return
        try { await api(`/reviews/${r.id}${path}`, { method: 'POST', body: payload }); if (message) toast(message); await loadReviews() } catch (e) { toast(e.message) }
      }
      return el('article', { class: 'review' },
        el('header', {}, link(`/u/${r.handle}`, { class: 'who', text: r.name }), r.stars ? el('span', { class: 'score', text: '★'.repeat(r.stars) }) : null, el('time', { class: 'muted', text: niceDate(r.updated_at) })),
        body,
        el('footer', {}, r.mine
          ? [button('link', 'Edit', write), button('link', 'Delete', () => confirmModal('Delete your review?', 'This cannot be undone.', 'Delete review', async () => { await api(`/reviews/${r.id}`, { method: 'DELETE' }); await loadReviews() })), el('span', { class: 'muted', text: `${r.likes} found this useful` })]
          : [button(`link${r.liked ? ' on' : ''}`, `${r.liked ? 'Marked useful' : 'Useful'} · ${r.likes}`, () => act('/like', { on: !r.liked }), { 'aria-pressed': String(r.liked) }), button('link quiet', 'Report', () => act('/report', {}, 'Reported. It is now hidden for you.'))]))
    }
    reviews.replaceChildren(
      el('header', { class: 'section-head' }, el('h2', { text: 'Reviews' }), el('button', { type: 'button', class: 'btn ghost small', text: mine ? 'Edit your review' : 'Write a review', onclick: write })),
      ...(list.length ? list.map(item) : [el('p', { class: 'muted', text: 'No reviews yet. Yours would be the first.' })]))
  }
  loadReviews().catch((e) => reviews.replaceChildren(el('p', { class: 'muted', text: e.message })))

  const similar = recommend(state.films.filter((f) => f.source !== 'custom'), [film], 6)
  root.append(
    el('div', { class: 'details' },
      el('div', { class: 'tilt' }, posterImage(film, true)),
      el('div', {},
        el('h1', { text: film.title }),
        el('p', { class: 'meta' }, scoreLine(film), el('span', { text: [film.year, formatRuntime(film.runtime)].filter(Boolean).join(' · ') }),
          film.average && film.score != null ? el('span', { text: `Members ${Number(film.average).toFixed(1)}/5 from ${film.members}` }) : null),
        film.director && el('p', { class: 'meta' }, 'Directed by ', link(`/browse?q=${encodeURIComponent(film.director)}`, { text: film.director })),
        tags(film),
        el('p', { class: 'lead', text: film.overview }),
        extra?.cast?.length ? el('p', { class: 'muted', text: `With ${extra.cast.join(', ')}` }) : null,
        el('div', { class: 'actions' },
          el('a', { class: 'btn primary', href: extra?.trailer || trailerUrl(film), target: '_blank', rel: 'noopener', text: extra?.trailer ? 'Play trailer' : 'Find trailer' }),
          button('btn ghost', 'Share', async () => {
            try { await navigator.clipboard.writeText(location.href); toast('Link copied') } catch { window.prompt('Copy this link', location.href) }
          }),
          link(`/nights?film=${encodeURIComponent(film.id)}`, { class: 'btn ghost', text: 'Plan a film night' }),
          button('btn ghost', 'Add to marathon', () => {
            const plan = readPlan()
            if (!plan.films.includes(film.id)) plan.films = [...plan.films, film.id].slice(-8)
            savePlan(plan)
            go('/marathon')
          })),
        actions)),
    reviews)
  if (similar.length) root.append(el('section', { class: 'more' }, el('h2', { text: 'More like this' }), el('div', { class: 'grid' }, similar.map((s) => card(s.movie, { reason: s.reason })))))
  return root
}
