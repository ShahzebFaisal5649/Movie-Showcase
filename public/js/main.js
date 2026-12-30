import { el, link, button, icon, state, api, go, setRender, leave, loadSession, emptyState, skeleton, filmById, openModal, closeModal } from './core.js'
import { landing } from './pages/landing.js'
import { signin, signup, recover } from './pages/auth.js'
import { discover } from './pages/discover.js'
import { browse } from './pages/browse.js'
import { filmPage } from './pages/film.js'
import { watchlist, diary } from './pages/library.js'
import { lists, listPage } from './pages/lists.js'
import { tonight } from './pages/tonight.js'
import { stats } from './pages/stats.js'
import { people, profile, notifications, shared } from './pages/social.js'
import { settings } from './pages/settings.js'
import { nights, nightPage } from './pages/nights.js'
import { marathon } from './pages/marathon.js'
import { reports } from './pages/reports.js'

// [pattern, page, title, needs an account]
const ROUTES = [
  [/^\/$/, () => (state.user ? discover() : landing()), ''],
  [/^\/discover$/, discover, 'Discover'],
  [/^\/browse$/, browse, 'Browse'],
  [/^\/film\/([^/]+)$/, filmPage, 'Film'],
  [/^\/watchlist$/, watchlist, 'Watchlist', true],
  [/^\/diary$/, diary, 'Diary', true],
  [/^\/lists$/, lists, 'Lists'],
  [/^\/list\/([^/]+)$/, listPage, 'List'],
  [/^\/tonight$/, tonight, 'Tonight'],
  [/^\/nights$/, nights, 'Film nights'],
  [/^\/night\/([^/]+)$/, nightPage, 'Film night'],
  [/^\/marathon$/, marathon, 'Marathon'],
  [/^\/stats$/, stats, 'Statistics', true],
  [/^\/people$/, people, 'People'],
  [/^\/u\/([^/]+)$/, profile, 'Profile'],
  [/^\/notifications$/, notifications, 'Notifications', true],
  [/^\/settings$/, settings, 'Settings', true],
  [/^\/reports$/, reports, 'Reported reviews', true],
  [/^\/shared$/, shared, 'Shared watchlist'],
  [/^\/signin$/, signin, 'Sign in'],
  [/^\/signup$/, signup, 'Create account'],
  [/^\/recover$/, recover, 'Reset password'],
]

const NAV = [['/discover', 'Discover', 'home'], ['/browse', 'Browse', 'grid'], ['/watchlist', 'Watchlist', 'bookmark'], ['/diary', 'Diary', 'book'], ['/lists', 'Lists', 'list'], ['/tonight', 'Tonight', 'dice'], ['/nights', 'Film nights', 'ticket'], ['/marathon', 'Marathon', 'clock'], ['/stats', 'Statistics', 'chart'], ['/people', 'People', 'people']]
const TABS = ['/discover', '/browse', '/watchlist', '/tonight']

const app = document.getElementById('app')
const view = el('main', { id: 'view', tabindex: '-1' })

const theme = (() => {
  const apply = (value) => {
    document.documentElement.dataset.theme = value
    try { localStorage.setItem('movie-showcase:theme', value) } catch { /* not remembered */ }
  }
  let saved = null
  try { saved = localStorage.getItem('movie-showcase:theme') } catch { /* default */ }
  apply(saved || 'dark') // a cinema is dark unless the visitor chooses the matinee look
  return { toggle: () => apply(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light') }
})()

const brand = () => link('/', { class: 'brand' }, el('i'), el('b', { text: 'Cinematic' }), el('span', { text: 'Showcase' }))
const navLink = ([href, label, name]) => link(href, { class: 'nav-link', ...(location.pathname === href && { 'aria-current': 'page' }) }, icon(name), el('span', { text: label }))

async function signOut() {
  try { await api('/signout', { method: 'POST' }) } finally {
    state.user = null
    state.unread = 0
    await loadSession()
    go('/')
  }
}

function moreMenu() {
  openModal('Menu', el('nav', { class: 'menu', onclick: (e) => { if (e.target.closest('a, button')) closeModal() } },
    NAV.filter((n) => !TABS.includes(n[0])).map(navLink),
    state.user
      ? [navLink(['/settings', 'Settings', 'people']), button('nav-link', 'Sign out', signOut)]
      : [link('/signin', { class: 'nav-link', text: 'Sign in' }), link('/signup', { class: 'nav-link', text: 'Create account' })],
    button('nav-link', 'Light or dark', theme.toggle)))
}

/* Command palette: films, pages and members from one box. */
function palette() {
  const results = el('ul', { class: 'palette-list', role: 'listbox', 'aria-label': 'Results' })
  let options = []
  let active = 0
  let timer
  const choose = (o) => { closeModal(); go(o.href) }
  const mark = () => [...results.children].forEach((li, i) => li.firstChild.classList.toggle('on', i === active))
  const draw = (items) => {
    options = items
    active = 0
    results.replaceChildren(...(items.length ? items.map((o) => el('li', { role: 'option' }, button('', '', () => choose(o)))) : [el('li', { class: 'muted', text: 'Nothing found' })]))
    items.forEach((o, i) => results.children[i].firstChild.append(el('strong', { text: o.label }), el('small', { text: o.hint })))
    mark()
  }
  const search = async (term) => {
    const q = term.trim().toLowerCase()
    const pages = NAV.filter((n) => !q || n[1].toLowerCase().includes(q)).map(([href, label]) => ({ href, label, hint: 'Page' }))
    const films = q ? state.films.filter((f) => `${f.title} ${f.director || ''}`.toLowerCase().includes(q))
      .sort((a, b) => b.title.toLowerCase().replace(/^the /, '').startsWith(q) - a.title.toLowerCase().replace(/^the /, '').startsWith(q)).slice(0, 7).map((f) => ({ href: `/film/${f.id}`, label: f.title, hint: String(f.year || 'Film') })) : []
    draw([...films, ...pages.slice(0, q ? 3 : 8)])
    clearTimeout(timer)
    if (q.length < 2) return
    timer = setTimeout(async () => {
      try {
        const { people: found } = await api(`/people?q=${encodeURIComponent(q)}`)
        if (input.value.trim().toLowerCase() === q && found.length) draw([...options, ...found.slice(0, 4).map((p) => ({ href: `/u/${p.handle}`, label: p.name, hint: 'Member' }))])
      } catch { /* films and pages still work */ }
    }, 250)
  }
  const input = el('input', {
    type: 'search', placeholder: 'Film, director, page or member', 'aria-label': 'Search everything', autocomplete: 'off',
    oninput: () => search(input.value),
    onkeydown: (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        if (options.length) active = (active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
        mark()
        results.children[active]?.scrollIntoView({ block: 'nearest' })
      } else if (e.key === 'Enter' && options[active]) { e.preventDefault(); choose(options[active]) }
    },
  })
  openModal('Search', input, results)
  search('')
  input.focus()
}

function shell(path) {
  const searchButton = button('search-button', '', palette, { 'aria-label': 'Search' })
  searchButton.append(icon('search'), el('span', { text: 'Search' }), el('kbd', { text: 'Ctrl K' }))
  const themeButton = button('btn ghost small theme', 'Light / dark', theme.toggle)
  if (!state.user && path === '/') {
    return [el('header', { class: 'top public' }, brand(), el('div', { class: 'tools' }, themeButton, link('/signin', { class: 'link', text: 'Sign in' }), link('/signup', { class: 'btn primary small', text: 'Create account' }))), view, footer()]
  }
  const bell = link('/notifications', { class: 'icon-btn bell', 'aria-label': `Notifications${state.unread ? `, ${state.unread} unread` : ''}` }, icon('bell'), state.unread ? el('b', { text: String(state.unread) }) : null)
  const more = button('nav-link', '', moreMenu, { 'aria-label': 'More' })
  more.append(icon('more'), el('span', { text: 'More' }))
  return [
    el('div', { class: 'shell' },
      el('aside', { class: 'side' }, brand(), el('nav', { 'aria-label': 'Main' }, NAV.map(navLink)),
        el('div', { class: 'side-foot' }, themeButton, state.user ? button('link', 'Sign out', signOut) : null)),
      el('div', { class: 'main' },
        el('header', { class: 'top' }, brand(), searchButton, el('div', { class: 'tools' },
          state.user ? [bell, link('/settings', { class: 'avatar', 'aria-label': 'Account settings', text: state.user.name.slice(0, 1).toUpperCase() })]
            : [link('/signin', { class: 'link', text: 'Sign in' }), link('/signup', { class: 'btn primary small', text: 'Join' })])),
        view, footer()),
      el('nav', { class: 'tabbar', 'aria-label': 'Main' }, NAV.filter((n) => TABS.includes(n[0])).map(navLink), more))]
}

function footer() {
  return el('footer', { class: 'foot' },
    el('div', {},
      el('a', { href: 'https://www.themoviedb.org/', class: 'tmdb' }, el('img', { src: '/assets/tmdb.svg', alt: 'The Movie Database (TMDB)', width: '130', height: '17' })),
      el('p', {}, 'This product uses the TMDB API but is not endorsed or certified by TMDB. Posters come from TMDB; collection scores are fixed figures, not live ratings.'),
      el('p', {}, '3D textures, theatre lighting and projector model: ', el('a', { href: 'https://polyhaven.com/license', text: 'Poly Haven, CC0' }), '.')))
}

// Sections fade up as they come into view.
const reveal = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target) }
}, { rootMargin: '0px 0px 12% 0px' })
new MutationObserver(() => view.querySelectorAll('.reveal:not(.in)').forEach((n) => reveal.observe(n))).observe(view, { childList: true, subtree: true })

// The frame (sidebar, top bar, footer) is only rebuilt when the person or the unread count changes.
let frameKey = ''
function mountShell(path) {
  const key = [!state.user && path === '/', state.user?.name, state.unread].join('|')
  if (key !== frameKey || !view.isConnected) {
    frameKey = key
    app.replaceChildren(...shell(path))
  }
  for (const a of app.querySelectorAll('a.nav-link')) a.toggleAttribute('aria-current', a.pathname === location.pathname)
}
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

let turn = 0
async function render() {
  const mine = ++turn
  const path = location.pathname.replace(/(.)\/$/, '$1')
  closeModal()
  const found = ROUTES.find(([pattern]) => pattern.test(path))
  if (found?.[3] && !state.user) return go(`/signin?next=${encodeURIComponent(path)}`, { replace: true })
  if (view.hasChildNodes()) {
    view.classList.add('leaving')
    await pause(130)
    if (mine !== turn) return
  }
  leave()
  mountShell(path)
  // A skeleton only when the next page is actually slow, so quick changes never flash.
  const slow = setTimeout(() => {
    view.replaceChildren(el('div', { class: 'wrap page' }, skeleton(10)))
    view.classList.remove('leaving')
  }, 220)
  document.title = found?.[2] ? `${found[2]} · Cinematic Showcase` : 'Cinematic Showcase'
  window.scrollTo({ top: 0, behavior: 'instant' })
  document.body.classList.toggle('home', !state.user && path === '/')
  let page
  try {
    if (!found) page = el('div', { class: 'wrap page' }, emptyState('Page not found', 'That address does not lead anywhere.', link('/', { class: 'btn primary', text: 'Go home' })))
    else {
      const param = path.match(found[0])[1]
      page = await found[1](param === undefined ? undefined : decodeURIComponent(param))
    }
  } catch (e) {
    page = el('div', { class: 'wrap page' }, emptyState(e.status === 404 ? 'Not found' : 'This page could not load', e.message,
      button('btn primary', 'Try again', render), link('/discover', { class: 'btn ghost', text: 'Go to Discover' })))
  }
  clearTimeout(slow)
  if (mine !== turn) return
  view.replaceChildren(page)
  view.classList.remove('enter', 'leaving')
  void view.offsetWidth
  view.classList.add('enter')
  if (filmById(path.split('/')[2])) document.title = `${filmById(path.split('/')[2]).title} · Cinematic Showcase`
}
setRender(render)

// Same-origin links change pages without reloading.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]')
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.hasAttribute('download') || a.origin !== location.origin) return
  if (a.getAttribute('href') === '#view') { e.preventDefault(); view.focus(); return }
  e.preventDefault()
  go(a.pathname + a.search)
})
window.addEventListener('popstate', render)
document.addEventListener('keydown', (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)
  if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
    e.preventDefault()
    palette()
  }
})
document.getElementById('modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal() })

// Links made by the earlier version of the site.
const hash = location.hash.slice(1)
if (hash.startsWith('film/')) history.replaceState(null, '', `/film/${hash.slice(5)}`)
else if (hash.startsWith('list=')) history.replaceState(null, '', `/shared?films=${hash.slice(5)}`)

async function start() {
  try {
    await loadSession()
    render()
  } catch (e) {
    app.replaceChildren(el('div', { class: 'wrap page' }, emptyState('Cinematic Showcase is not available', e.message, button('btn primary', 'Try again', start))))
  }
}
start()
