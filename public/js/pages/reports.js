import { el, link, button, state, api, pageHead, toast, confirmModal, emptyState, niceDate } from '../core.js'

export async function reports() {
  if (!state.user.is_admin) return el('div', { class: 'wrap page' }, emptyState('Administrators only', 'This page is for the site administrator.', link('/discover', { class: 'btn primary', text: 'Go to Discover' })))
  const list = el('div', { class: 'reviews' })
  const load = async () => {
    const { reviews } = await api('/admin/reports')
    const item = (r) => el('article', { class: 'review' },
      el('header', {}, link(`/film/${r.film_id}`, { class: 'who', text: r.title }), link(`/u/${r.handle}`, { class: 'muted', text: `by ${r.name}` }),
        el('time', { class: 'muted', text: niceDate(r.updated_at) }), el('span', { class: 'muted', text: `${r.reports} ${r.reports === 1 ? 'report' : 'reports'}` })),
      el('p', { class: 'review-body', text: r.body }),
      el('footer', {},
        button('link', 'Keep and clear reports', async () => {
          try { await api(`/admin/reports/${r.id}/keep`, { method: 'POST' }); toast('Review kept'); await load() } catch (e) { toast(e.message) }
        }),
        button('link quiet', 'Remove review', () => confirmModal('Remove this review?', 'This cannot be undone.', 'Remove review', async () => { await api(`/admin/reports/${r.id}`, { method: 'DELETE' }); await load() }))))
    list.replaceChildren(...(reviews.length ? reviews.map(item) : [el('p', { class: 'muted', text: 'No reported reviews.' })]))
  }
  await load()
  return el('div', { class: 'wrap page narrow' }, pageHead('Reported reviews', 'Three reports hide a review from others until you decide.'), list)
}
