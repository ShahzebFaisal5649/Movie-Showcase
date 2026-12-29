// Search box that collects films into an ordered shortlist.
import { el, button, state, filmById, posterImage, icon } from '../core.js'
import { formatRuntime } from '../logic.js'

export function filmPicker(chosen, { max = 6, onChange = () => {} } = {}) {
  const list = el('ol', { class: 'chosen' })
  const found = el('ul', { class: 'found' })
  const input = el('input', {
    type: 'search', placeholder: 'Add a film by title or director', 'aria-label': 'Add a film by title or director', autocomplete: 'off',
    oninput: () => search(),
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); found.querySelector('button')?.click() } },
  })
  const search = () => {
    const q = input.value.trim().toLowerCase()
    const matches = q ? state.films.filter((f) => !chosen.includes(f.id) && `${f.title} ${f.director || ''}`.toLowerCase().includes(q)).slice(0, 6) : []
    found.replaceChildren(...(matches.length ? matches.map((f) => el('li', {}, button('', `${f.title} · ${f.year || ''}`, () => add(f.id))))
      : q ? [el('li', { class: 'muted', text: 'No film by that name in the collection.' })] : []))
  }
  const change = () => { draw(); onChange() }
  const add = (id) => {
    if (chosen.includes(id) || chosen.length >= max) return
    chosen.push(id)
    input.value = ''
    search()
    change()
    input.focus()
  }
  const tool = (name, label, fn, disabled) => { const b = button('icon-btn', '', fn, { 'aria-label': label, ...(disabled && { disabled: true }) }); b.append(icon(name)); return b }
  const move = (i, by) => { chosen.splice(i + by, 0, ...chosen.splice(i, 1)); change() }
  function draw() {
    input.disabled = chosen.length >= max
    list.replaceChildren(...chosen.map((id, i) => {
      const f = filmById(id)
      return f && el('li', {}, el('span', { class: 'thumb' }, posterImage(f)),
        el('span', { class: 'grow' }, el('strong', { text: f.title }), el('small', { class: 'muted', text: [f.year, formatRuntime(f.runtime)].filter(Boolean).join(' · ') })),
        tool('up', `Move ${f.title} up`, () => move(i, -1), i === 0),
        tool('down', `Move ${f.title} down`, () => move(i, 1), i === chosen.length - 1),
        tool('close', `Remove ${f.title}`, () => { chosen.splice(i, 1); change() }))
    }).filter(Boolean))
  }
  draw()
  return { node: el('div', { class: 'picker' }, list, input, found), add, redraw: draw }
}
