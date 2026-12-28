import { el, link, button, state, api, keep, card, posterImage, emptyState, pageHead, openModal, closeModal, confirmModal, form, field, go, needAccount, toast, icon } from '../core.js'

const fields = (list = {}) => [
  field('Title', el('input', { name: 'title', required: true, maxlength: '80', value: list.title || '' })),
  field('Description', el('textarea', { name: 'description', rows: '3', maxlength: '400', value: list.description || '' })),
  field('Who can see it', el('select', { name: 'visibility' }, [['public', 'Everyone'], ['link', 'Anyone with the link'], ['private', 'Only me']].map(([v, t]) => el('option', { value: v, text: t, ...(list.visibility === v && { selected: true }) })))),
]

export function newList(film) {
  if (needAccount()) return
  openModal('New list', form('Create list', fields(), async (data) => {
    const { id } = await api('/lists', { method: 'POST', body: data })
    if (film) await api(`/lists/${id}/films`, { method: 'POST', body: { film_id: film.id } })
    closeModal()
    go(`/list/${id}`)
  }))
}

export const listCard = (l) => link(`/list/${l.id}`, { class: 'list-card' },
  el('span', { class: 'fan' }, l.posters.filter(Boolean).map((p) => el('img', { src: p, alt: '', loading: 'lazy' }))),
  el('strong', { text: l.title }),
  el('small', { class: 'muted', text: [`${l.count} film${l.count === 1 ? '' : 's'}`, l.name && !l.mine && `by ${l.name}`, l.mine && l.visibility === 'private' && 'Private', l.mine && l.visibility === 'link' && 'Link only'].filter(Boolean).join(' · ') }))

export async function lists() {
  const data = await api('/lists')
  return el('div', { class: 'wrap page' },
    pageHead('Lists', 'Films in an order that means something to you.', button('btn primary', 'New list', () => newList())),
    state.user ? el('section', {}, el('h2', { text: 'Your lists' }),
      data.mine.length ? el('div', { class: 'list-grid' }, data.mine.map(listCard))
        : emptyState('No lists yet', 'A double bill, a director in order, films for a rainy day.', button('btn primary', 'Make your first list', () => newList()))) : null,
    el('section', {}, el('h2', { text: 'From other members' }),
      data.community.length ? el('div', { class: 'list-grid' }, data.community.map(listCard)) : el('p', { class: 'muted', text: 'No public lists from other members yet.' })))
}

export async function listPage(id) {
  const root = el('div', { class: 'wrap page' })
  const load = async () => {
    const { list, films } = await api(`/lists/${encodeURIComponent(id)}`)
    films.forEach(keep)
    const change = async (action) => { try { await action(); await load() } catch (e) { toast(e.message) } }
    const move = (i, by) => change(() => {
      const order = films.map((f) => f.id)
      order.splice(i + by, 0, ...order.splice(i, 1))
      return api(`/lists/${list.id}/order`, { method: 'PUT', body: { films: order } })
    })
    const tool = (name, label, fn, disabled) => { const b = button('icon-btn', '', fn, { 'aria-label': label, ...(disabled && { disabled: true }) }); b.append(icon(name)); return b }
    root.replaceChildren(
      pageHead(list.title, list.description,
        button('btn ghost', 'Copy link', async () => {
          if (list.visibility === 'private') return toast('This list is private. Change who can see it first.')
          try { await navigator.clipboard.writeText(location.href); toast('Link copied') } catch { window.prompt('Copy this link', location.href) }
        }),
        list.mine && button('btn ghost', 'Edit', () => openModal('Edit list', form('Save', fields(list), async (data) => {
          await api(`/lists/${list.id}`, { method: 'PATCH', body: data })
          closeModal()
          await load()
        }))),
        list.mine && button('btn ghost', 'Delete', () => confirmModal('Delete this list?', 'The films stay in your watchlist. The list itself cannot be recovered.', 'Delete list', async () => {
          await api(`/lists/${list.id}`, { method: 'DELETE' })
          go('/lists')
        }))),
      el('p', { class: 'meta' }, 'By ', link(`/u/${list.handle}`, { text: list.name }), el('span', { text: `${films.length} film${films.length === 1 ? '' : 's'}` })),
      films.length
        ? el('ol', { class: 'grid numbered' }, films.map((f, i) => el('li', {}, card(f, {
          rank: null,
          extra: list.mine ? el('div', { class: 'card-tools row' },
            el('b', { text: String(i + 1) }),
            tool('left', `Move ${f.title} earlier`, () => move(i, -1), i === 0),
            tool('right', `Move ${f.title} later`, () => move(i, 1), i === films.length - 1),
            tool('close', `Remove ${f.title} from list`, () => change(() => api(`/lists/${list.id}/films/${encodeURIComponent(f.id)}`, { method: 'DELETE' })))) : el('b', { text: `No. ${i + 1}` }),
        }))))
        : emptyState('This list is empty', list.mine ? 'Open any film and choose “Add to list”.' : 'Nothing has been added yet.', list.mine && link('/browse', { class: 'btn primary', text: 'Find films' })))
  }
  await load()
  return root
}
