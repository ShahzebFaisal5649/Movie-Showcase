// Film nights: the host sets a date and a shortlist; guests answer from the link, vote and choose a seat.
import { el, link, button, state, api, keep, filmById, posterImage, emptyState, pageHead, openModal, closeModal, confirmModal, form, field, go, needAccount, toast, niceDate, niceTime, download, copyLink, onLeave } from '../core.js'
import { icsFile, formatRuntime } from '../logic.js'
import { filmPicker } from './picker.js'
import { ROW_NAMES } from '../scenes/hall.js'

const ROWS = 4
const COLS = 8
const when = (iso) => `${niceDate(iso, { weekday: 'long', day: 'numeric', month: 'long' })}, ${niceTime(iso)}`
const localValue = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const store = (id) => `movie-showcase:night:${id}`
const readKey = (id) => { try { return localStorage.getItem(store(id)) || '' } catch { return '' } }
const writeKey = (id, key) => { try { localStorage.setItem(store(id), key) } catch { /* not remembered */ } }

export function nightForm(night, films, after) {
  if (needAccount()) return
  const chosen = films.slice(0, 6)
  const picker = filmPicker(chosen)
  const next = new Date()
  next.setDate(next.getDate() + ((5 - next.getDay() + 7) % 7 || 7))
  next.setHours(20, 0, 0, 0)
  openModal(night ? 'Edit film night' : 'Plan a film night', form(night ? 'Save changes' : 'Create and get the invite link', [
    field('What is the evening called', el('input', { name: 'title', required: true, maxlength: '80', value: night?.title || 'Friday film night' })),
    field('Date and time', el('input', { name: 'starts_at', type: 'datetime-local', required: true, value: localValue(night ? new Date(night.starts_at) : next) })),
    field('Where', el('input', { name: 'place', maxlength: '120', value: night?.place || '', placeholder: 'My flat, screen 2, the common room' })),
    field('Note to guests', el('textarea', { name: 'note', rows: '2', maxlength: '400', value: night?.note || '' })),
    el('div', { class: 'field' }, el('span', { text: 'Shortlist, up to six' }), picker.node),
  ], async (data) => {
    const body = { ...data, starts_at: data.starts_at ? new Date(data.starts_at).toISOString() : '', films: chosen }
    if (night) {
      await api(`/nights/${night.id}`, { method: 'PATCH', body })
      closeModal()
      after?.()
    } else {
      const { id } = await api('/nights', { method: 'POST', body })
      closeModal()
      go(`/night/${id}`)
    }
  }))
}

const ticket = (n) => link(`/night/${n.id}`, { class: `stub${Date.parse(n.starts_at) < Date.now() - 43200000 ? ' past' : ''}` },
  el('span', { class: 'stub-date' }, el('strong', { text: niceDate(n.starts_at, { day: 'numeric' }) }), el('small', { text: niceDate(n.starts_at, { month: 'short' }) })),
  el('span', { class: 'grow' }, el('strong', { text: n.title }),
    el('small', { class: 'muted', text: [niceTime(n.starts_at), n.place, n.mine ? 'You are hosting' : `Hosted by ${n.host}`, `${n.going} going`].filter(Boolean).join(' · ') })),
  el('span', { class: 'fan', 'aria-hidden': 'true' }, n.posters.filter(Boolean).map((p) => el('img', { src: p, alt: '', loading: 'lazy' }))))

export async function nights() {
  const wanted = new URLSearchParams(location.search).get('film')
  const nightsList = state.user ? (await api('/nights')).nights : []
  const upcoming = nightsList.filter((n) => Date.parse(n.starts_at) >= Date.now() - 43200000).reverse()
  const past = nightsList.filter((n) => !upcoming.includes(n))
  if (wanted && state.user) {
    history.replaceState(null, '', '/nights')
    setTimeout(() => nightForm(null, filmById(wanted) ? [wanted] : []), 0)
  }
  return el('div', { class: 'wrap page' },
    pageHead('Film nights', 'Pick a date and a shortlist, send one link, and everyone votes and takes a seat. No account needed to answer.',
      button('btn primary', 'Plan a film night', () => nightForm(null, []))),
    upcoming.length ? el('section', {}, el('h2', { text: 'Coming up' }), el('div', { class: 'stubs' }, upcoming.map(ticket))) : null,
    past.length ? el('section', {}, el('h2', { text: 'Past' }), el('div', { class: 'stubs' }, past.map(ticket))) : null,
    !nightsList.length ? emptyState(state.user ? 'No film nights yet' : 'Host your own', state.user ? 'Your first one takes about a minute.' : 'An account is needed to host. Guests only need the link you send them.',
      state.user ? button('btn primary', 'Plan a film night', () => nightForm(null, [])) : link('/signup?next=/nights', { class: 'btn primary', text: 'Create account' })) : null)
}

export async function nightPage(id) {
  const header = () => ({ 'X-Guest-Key': readKey(id) })
  let data = await api(`/nights/${encodeURIComponent(id)}`, { headers: header() })
  data.films.forEach(keep)
  const root = el('div', { class: 'wrap page' })
  const headBox = el('div', {}), listBox = el('div', {}), guestBox = el('div', {}), planBox = el('div', { class: 'seat-plan' }), formBox = el('div', {})
  const hallHost = el('div', { class: 'night-hall' })
  let hall = null
  const me = () => data.guests.find((g) => g.mine)
  let seat = me()?.seat || null
  const past = () => Date.parse(data.night.starts_at) < Date.now() - 43200000

  const taken = () => data.guests.filter((g) => g.seat && !g.mine).map((g) => ({ seat: g.seat, name: g.name }))
  const pick = (chosen) => {
    if (past()) return
    const holder = taken().find((t) => t.seat === chosen)
    if (holder) return toast(`${chosen} is taken by ${holder.name}`)
    seat = seat === chosen ? null : chosen
    drawSeats()
  }
  const drawSeats = () => {
    hall?.setSeats(taken(), seat)
    const by = new Map(taken().map((t) => [t.seat, t.name]))
    planBox.replaceChildren(el('p', { class: 'screen-mark', text: 'Screen' }), ...Array.from({ length: ROWS }, (_, r) => el('div', { class: 'seat-row' }, el('b', { text: ROW_NAMES[r] }),
      ...Array.from({ length: COLS }, (_, c) => {
        const code = `${ROW_NAMES[r]}${c + 1}`
        const who = by.get(code)
        return button(`${who ? 'taken' : ''}${seat === code ? ' on' : ''}${c === COLS / 2 ? ' aisle' : ''}`, who ? who.slice(0, 1).toUpperCase() : String(c + 1), () => pick(code),
          { 'aria-label': who ? `Seat ${code}, taken by ${who}` : `Seat ${code}`, 'aria-pressed': String(seat === code), title: who || code })
      }))), el('p', { class: 'muted seat-note', 'aria-live': 'polite', text: seat ? `Your seat is ${seat}. Send your answer to keep it.` : 'Choose a seat on the plan or in the picture.' }))
  }

  const reload = async (next) => {
    data = next || await api(`/nights/${encodeURIComponent(id)}`, { headers: header() })
    data.films.forEach(keep)
    seat = me()?.seat || null
    draw()
  }
  const patch = async (body) => { try { await reload(await api(`/nights/${id}`, { method: 'PATCH', body })) } catch (e) { toast(e.message) } }

  function calendar() {
    const n = data.night
    const film = data.films.find((f) => f.id === n.picked_film)
    const start = new Date(n.starts_at)
    download('film-night.ics', 'text/calendar', icsFile([{
      uid: n.id, start, end: new Date(start.getTime() + ((film?.runtime || 150) + 30) * 60000), title: film ? `${n.title}: ${film.title}` : n.title,
      place: n.place, details: `${n.note ? `${n.note}\n` : ''}${location.href}`,
    }]))
  }

  const countdown = el('p', { class: 'countdown' })
  const tick = () => {
    const left = Date.parse(data.night.starts_at) - Date.now()
    const d = Math.floor(left / 86400000), h = Math.floor(left / 3600000) % 24, m = Math.floor(left / 60000) % 60
    countdown.textContent = left > 0 ? `Curtain up in ${d ? `${d} day${d === 1 ? '' : 's'} ` : ''}${h} h ${m} min` : past() ? 'This night has been.' : 'It is showing now.'
  }
  const timer = setInterval(tick, 30000)
  onLeave(() => clearInterval(timer))

  function draw() {
    const n = data.night
    tick()
    headBox.replaceChildren(
      pageHead(n.title, [when(n.starts_at), n.place, `Hosted by ${n.host}`].filter(Boolean).join(' · '),
        button('btn primary', 'Copy invite link', () => copyLink(location.href, 'Invite link copied')),
        button('btn ghost', 'Add to calendar', calendar),
        n.mine && button('btn ghost', 'Edit', () => nightForm(n, data.films.map((f) => f.id), () => reload())),
        n.mine && button('btn ghost', 'Cancel night', () => confirmModal('Cancel this film night?', 'The invite link stops working and the replies are removed.', 'Cancel the night', async () => {
          await api(`/nights/${n.id}`, { method: 'DELETE' })
          go('/nights')
        }))),
      countdown, n.note ? el('p', { class: 'lead', text: n.note }) : '')

    const top = Math.max(0, ...data.films.map((f) => f.votes))
    const picked = data.films.find((f) => f.id === n.picked_film)
    listBox.replaceChildren(el('h2', { text: picked ? 'Tonight’s programme' : 'The shortlist' }),
      el('div', { class: 'ballot' }, data.films.map((f) => el('article', { class: `ballot-film${n.picked_film === f.id ? ' picked' : ''}` },
        link(`/film/${f.id}`, { class: 'ballot-poster', 'aria-label': f.title }, posterImage(f)),
        el('div', {}, el('h3', { text: f.title }), el('p', { class: 'muted', text: [f.year, formatRuntime(f.runtime)].filter(Boolean).join(' · ') }),
          el('div', { class: 'meter', role: 'img', 'aria-label': `${f.votes} vote${f.votes === 1 ? '' : 's'}` }, el('i', { style: `--w:${top ? (f.votes / top) * 100 : 0}%` })),
          el('p', { class: 'votes', text: `${f.votes} vote${f.votes === 1 ? '' : 's'}${n.picked_film === f.id ? ' · chosen' : ''}` }),
          n.mine ? button('link', n.picked_film === f.id ? 'Undo choice' : 'Choose this one', () => patch({ picked_film: n.picked_film === f.id ? null : f.id })) : null)))))
    hall?.show(picked || data.films[0], n.title)

    const word = { yes: 'Going', maybe: 'Maybe', no: 'Cannot come' }
    guestBox.replaceChildren(el('h2', { text: `Guests · ${data.guests.filter((g) => g.status === 'yes').length} going` }),
      data.guests.length ? el('ul', { class: 'guests' }, data.guests.map((g) => el('li', {},
        el('span', { class: 'avatar', 'aria-hidden': 'true', text: g.name.slice(0, 1).toUpperCase() }),
        el('span', { class: 'grow' }, el('strong', { text: g.mine ? `${g.name} (you)` : g.name }), el('small', { class: 'muted', text: [word[g.status], g.seat && `seat ${g.seat}`].filter(Boolean).join(' · ') })),
        n.mine || g.mine ? button('link quiet', 'Remove', async () => {
          try { await reload(await api(`/nights/${n.id}/guests/${g.id}`, { method: 'DELETE', headers: header() })) } catch (e) { toast(e.message) }
        }, { 'aria-label': `Remove ${g.name}` }) : null)))
        : el('p', { class: 'muted', text: 'No replies yet. Send the invite link.' }))

    const mine = me()
    const answer = el('select', { name: 'status' }, [['yes', 'I am coming'], ['maybe', 'Maybe'], ['no', 'I cannot come']].map(([v, t]) => el('option', { value: v, text: t })))
    answer.value = mine?.status || 'yes'
    const vote = el('select', { name: 'vote' }, el('option', { value: '', text: 'No preference' }), data.films.map((f) => el('option', { value: f.id, text: f.title })))
    vote.value = mine?.vote || ''
    formBox.replaceChildren(past() ? el('p', { class: 'muted', text: 'Replies are closed.' }) : el('div', { class: 'panel' },
      el('h2', { text: mine ? 'Your answer' : 'Are you coming?' }),
      form(mine ? 'Update my answer' : 'Send my answer', [
        field('Your name', el('input', { name: 'name', required: true, minlength: '2', maxlength: '40', value: mine?.name || state.user?.name || '' })),
        el('div', { class: 'pair' }, field('Answer', answer), field('Vote for', vote)),
      ], async (values) => {
        const result = await api(`/nights/${n.id}/rsvp`, { method: 'POST', headers: header(), body: { ...values, seat } })
        if (result.key) writeKey(n.id, result.key)
        await reload(result)
        toast('Answer saved')
      })))
    drawSeats()
  }

  root.append(headBox, listBox,
    el('section', {}, el('h2', { text: 'Seats' }), hallHost, el('div', { class: 'split night-split' }, planBox, el('div', {}, formBox, guestBox))))
  draw()

  import('../scenes/hall.js').then(async ({ mountHall }) => {
    if (!hallHost.isConnected) return
    const film = data.films.find((f) => f.id === data.night.picked_film) || data.films[0]
    hall = await mountHall(hallHost, { rows: ROWS, cols: COLS, films: film ? [film] : [], title: data.night.title, onSeat: pick })
    if (!hallHost.isConnected) return hall.dispose()
    onLeave(hall.dispose)
    drawSeats()
  }).catch(() => hallHost.remove())
  return root
}
