import { el, link, state, posterImage, card, go, onLeave } from '../core.js'
import { filterAndSort } from '../logic.js'

export function landing() {
  const films = filterAndSort(state.films.filter((f) => !f.source || f.source === 'catalog'))
  const stage = el('div', { class: 'scene-hero' })
  const wall = el('div', { class: 'wall', 'aria-hidden': 'true' }, films.slice(1, 6).map((f) => posterImage(f, true)))

  import('../scenes/projector.js')
    .then(({ mountProjector }) => stage.isConnected && mountProjector(stage, films, (f) => go(`/film/${f.id}`)))
    .then((dispose) => { if (dispose) { if (stage.isConnected) onLeave(dispose); else dispose() } })
    .catch(() => { stage.classList.add('flat'); stage.replaceChildren(wall) })

  const feature = (eyebrow, title, text, visual) => el('section', { class: 'feature reveal' },
    el('div', {}, el('p', { class: 'eyebrow', text: eyebrow }), el('h2', { text: title }), el('p', { class: 'lead', text })), visual)

  const diary = el('ol', { class: 'mock diary-mock', 'aria-hidden': 'true' }, films.slice(0, 4).map((f, i) =>
    el('li', {}, posterImage(f), el('span', {}, el('strong', { text: f.title }), el('small', { text: `${f.year} · ${f.director}` })), el('b', { text: '★'.repeat(5 - (i % 2)) }))))
  const bars = el('div', { class: 'mock bars-mock', 'aria-hidden': 'true' }, [3, 5, 4, 8, 6, 9, 7, 11, 9, 12, 10, 14].map((n, i) => el('i', { style: `--h:${(n / 14) * 100}%;--d:${i * 60}ms` })))
  const stack = el('div', { class: 'mock stack-mock', 'aria-hidden': 'true' }, films.slice(6, 10).map((f) => posterImage(f)))

  return el('div', { class: 'landing' },
    el('section', { class: 'intro' },
      el('div', { class: 'intro-copy' },
        el('h1', {}, 'Every film you love, ', el('em', { text: 'kept in one place.' })),
        el('p', { class: 'lead', text: 'Save what you want to watch, log what you have seen, rate it, write about it and let the collection help you choose tonight’s film.' }),
        el('div', { class: 'actions' },
          link('/signup', { class: 'btn primary big', text: 'Create free account' }),
          link('/discover', { class: 'btn ghost big', text: 'Look around first' }))),
      stage),
    el('section', { class: 'rail reveal' },
      el('header', {}, el('div', {}, el('h2', { text: 'On the programme' }), el('p', { class: 'muted', text: `${films.length} films to start from, and you can add any other.` })), link('/browse', { class: 'link', text: 'See all films' })),
      el('div', { class: 'track' }, films.slice(0, 12).map((f) => card(f)))),
    feature('Diary and ratings', 'Remember what you thought', 'Log each viewing with its date, give it up to five stars and keep a private note. Rewatches are counted.', diary),
    feature('Your year in film', 'See how you actually watch', 'Hours watched, the decades and directors you return to and the month you watched the most, worked out from your own diary.', bars),
    feature('Lists and people', 'Share a programme of your own', 'Put films in order, publish the list or send a private link, follow people whose taste you trust and read their reviews.', stack),
    el('section', { class: 'closing reveal' }, el('h2', { text: 'Start your watchlist' }),
      el('p', { class: 'muted', text: 'Free to use. You can export your films or delete your account at any time.' }),
      el('div', { class: 'actions' }, link('/signup', { class: 'btn primary big', text: 'Create free account' }), link('/signin', { class: 'btn ghost big', text: 'Sign in' }))))
}
