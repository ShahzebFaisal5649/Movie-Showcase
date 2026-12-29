import { el, link, button, state, api, keep, card, posterImage, emptyState, pageHead, niceDate, needAccount, toast, go, saveEntry, loadSession } from '../core.js'
import { tasteMatch } from '../logic.js'
import { listCard } from './lists.js'

const initials = (name) => el('span', { class: 'avatar', 'aria-hidden': 'true', text: name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() })

function followButton(handle, following, after) {
  const b = button(`btn small ${following ? 'ghost on' : 'primary'}`, following ? 'Following' : 'Follow', async () => {
    if (needAccount()) return
    b.disabled = true
    try {
      await api(`/users/${handle}/follow`, { method: 'POST', body: { on: !following } })
      following = !following
      b.className = `btn small ${following ? 'ghost on' : 'primary'}`
      b.textContent = following ? 'Following' : 'Follow'
      after?.()
    } catch (e) { toast(e.message) }
    b.disabled = false
  })
  return b
}

const VERB = { watched: 'watched', review: 'reviewed', list: 'updated the list' }

export async function people() {
  const results = el('div', { class: 'people' })
  const feed = el('div', { class: 'feed' })
  const loadPeople = async (q = '') => {
    const data = await api(`/people?q=${encodeURIComponent(q)}`)
    results.replaceChildren(...(data.people.length ? data.people.map((p) => el('article', { class: 'person' },
      initials(p.name), el('div', {}, link(`/u/${p.handle}`, { class: 'title', text: p.name }), el('small', { class: 'muted', text: `@${p.handle} · ${p.watched} watched · ${p.followers} follower${p.followers === 1 ? '' : 's'}` })),
      followButton(p.handle, p.following, loadFeed))) : [el('p', { class: 'muted', text: q ? 'Nobody matches that name.' : 'No other public members yet. Share your profile to bring friends along.' })]))
  }
  const loadFeed = async () => {
    if (!state.user) return feed.replaceChildren(el('p', { class: 'muted', text: 'Sign in to follow people and see what they watch.' }))
    const { items } = await api('/feed')
    feed.replaceChildren(...(items.length ? items.map((i) => el('article', { class: 'activity' },
      i.poster ? link(`/film/${i.film_id}`, { class: 'thumb', tabindex: '-1', 'aria-hidden': 'true' }, posterImage(i)) : initials(i.name),
      el('div', {}, el('p', {}, link(`/u/${i.handle}`, { class: 'who', text: i.name }), ` ${VERB[i.kind]} `, link(i.list_id ? `/list/${i.list_id}` : `/film/${i.film_id}`, { text: i.title }), i.stars ? el('span', { class: 'score', text: ` ${'★'.repeat(i.stars)}` }) : null),
        i.text ? el('p', { class: 'muted', text: i.text }) : null, el('small', { class: 'muted', text: niceDate(i.at) })))) : [emptyState('A quiet feed', 'Follow a few members and their viewings, reviews and lists show up here.')]))
  }
  let timer
  await Promise.all([loadPeople(), loadFeed()])
  return el('div', { class: 'wrap page' }, pageHead('People', 'Follow members whose taste you trust.'),
    el('div', { class: 'split' },
      el('section', {}, el('h2', { text: 'Following' }), feed),
      el('section', {}, el('h2', { text: 'Find members' }),
        el('input', { type: 'search', placeholder: 'Name or username', 'aria-label': 'Search members', oninput: (e) => { clearTimeout(timer); timer = setTimeout(() => loadPeople(e.target.value).catch((x) => toast(x.message)), 250) } }),
        results)))
}

export async function profile(handle) {
  const data = await api(`/users/${encodeURIComponent(handle)}`)
  const { user } = data
  const films = data.films.map((f) => ({ ...keep(f), theirStars: f.stars, favourite: f.favourite, status: f.status }))
  const watched = films.filter((f) => f.status === 'watched')
  const match = state.user && !user.mine ? tasteMatch(films, state.entries) : null
  const first = user.name.split(' ')[0]
  const taste = match && films.length ? el('section', { class: 'taste' },
    el('div', { class: 'taste-score' }, el('strong', { text: match.score == null ? '?' : `${match.score}%` }), el('span', { class: 'muted', text: 'taste match' })),
    el('div', {}, el('h2', { text: `You and ${first}` }),
      el('p', { class: 'muted', text: match.score == null ? `${match.shared} film${match.shared === 1 ? '' : 's'} in common. A score appears once you have both rated three of the same films.` : `${match.shared} films in common, ${match.rated} rated by both of you.` }),
      match.apart.length ? el('ul', { class: 'apart' }, match.apart.map((a) => el('li', {}, link(`/film/${a.film.id}`, { text: a.film.title }), el('span', { class: 'muted', text: ` ${first} ${a.theirs}/5, you ${a.yours}/5` })))) : null)) : null
  const section = (title, list) => list.length ? el('section', {}, el('h2', { text: title }),
    el('div', { class: 'grid' }, list.slice(0, 24).map((f) => card(f, { reason: f.theirStars ? `${user.mine ? 'You' : user.name.split(' ')[0]}: ${'★'.repeat(f.theirStars)}` : null })))) : null
  return el('div', { class: 'wrap page' },
    el('header', { class: 'profile' }, initials(user.name),
      el('div', {}, el('h1', { text: user.name }), el('p', { class: 'muted', text: `@${user.handle} · member since ${niceDate(user.created_at, { month: 'long', year: 'numeric' })}` }),
        user.bio ? el('p', { text: user.bio }) : null,
        el('p', { class: 'meta' }, el('span', { text: `${watched.length} watched` }), el('span', { text: `${data.followers} follower${data.followers === 1 ? '' : 's'}` }), el('span', { text: `${data.following} following` })),
      ),
      el('div', { class: 'actions' }, user.mine ? link('/settings', { class: 'btn ghost', text: 'Edit profile' }) : followButton(user.handle, data.followed),
        button('btn ghost', 'Copy profile link', async () => { try { await navigator.clipboard.writeText(location.href); toast('Link copied') } catch { window.prompt('Copy this link', location.href) } }))),
    user.mine && !user.is_public ? el('p', { class: 'notice', text: 'Your profile is private. Only you can see this page.' }) : null,
    taste,
    match ? section(`${first} rated highly, new to you`, match.toSee) : null,
    section('Favourites', films.filter((f) => f.favourite)),
    section('Recently watched', watched),
    section('Wants to watch', films.filter((f) => f.status === 'want')),
    data.lists.length ? el('section', {}, el('h2', { text: 'Public lists' }), el('div', { class: 'list-grid' }, data.lists.map(listCard))) : null,
    !films.length && !data.lists.length ? emptyState('Nothing shared yet', user.mine ? 'Films you save appear here.' : 'This member has not saved any films yet.') : null)
}

const NOTICE = { follow: () => 'started following you', like: (n) => `found your review of ${n.title || 'a film'} useful` }

export async function notifications() {
  const { items } = await api('/notifications')
  if (items.some((n) => !n.seen)) await api('/notifications/read', { method: 'POST', body: {} })
  state.unread = 0
  return el('div', { class: 'wrap page narrow' }, pageHead('Notifications'),
    items.length ? el('ul', { class: 'notices' }, items.map((n) => el('li', { class: n.seen ? '' : 'new' }, initials(n.name),
      el('div', {}, el('p', {}, link(`/u/${n.handle}`, { class: 'who', text: n.name }), ' ', n.kind === 'like' ? link(`/film/${n.ref}`, { text: NOTICE.like(n) }) : NOTICE.follow()), el('small', { class: 'muted', text: niceDate(n.created_at) })))))
      : emptyState('No notifications', 'New followers and people who found your reviews useful appear here.', link('/people', { class: 'btn primary', text: 'Find members' })))
}

export async function shared() {
  const ids = (new URLSearchParams(location.search).get('films') || '').split(',').filter(Boolean).slice(0, 100)
  const films = (await Promise.all(ids.map((id) => state.films.find((f) => f.id === id) || api(`/films/${encodeURIComponent(id)}`).then((d) => keep(d.film)).catch(() => null)))).filter(Boolean)
  return el('div', { class: 'wrap page' },
    pageHead('A shared watchlist', films.length ? `Someone sent you ${films.length} film${films.length === 1 ? '' : 's'}.` : 'This link has no films that can be shown.',
      films.length && button('btn primary', 'Add all to my watchlist', async (e) => {
        if (needAccount()) return
        e.target.disabled = true
        let added = 0
        for (const f of films) if (!state.entries.has(f.id) && await saveEntry(f, { status: 'want' })) added++
        toast(added ? `Added ${added} film${added === 1 ? '' : 's'}` : 'Those films are already saved')
        go('/watchlist')
      })),
    el('div', { class: 'grid' }, films.map((f) => card(f))))
}
