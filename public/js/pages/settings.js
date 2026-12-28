import { el, link, button, state, api, form, field, pageHead, toast, go, loadSession } from '../core.js'
import { exportData } from './library.js'

export function settings() {
  const u = state.user
  const bio = el('textarea', { name: 'bio', rows: '3', maxlength: '240' })
  bio.value = u.bio
  const panel = (title, ...content) => el('section', { class: 'panel' }, el('h2', { text: title }), content)
  return el('div', { class: 'wrap page narrow' }, pageHead('Settings', u.email, link(`/u/${u.handle}`, { class: 'btn ghost', text: 'View profile' })),
    panel('Profile', form('Save profile', [
      field('Name', el('input', { name: 'name', required: true, maxlength: '60', value: u.name })),
      field('Username', el('input', { name: 'handle', required: true, maxlength: '24', value: u.handle })),
      field('About', bio),
      el('label', { class: 'check' }, el('input', { type: 'checkbox', name: 'is_public', ...(u.is_public && { checked: true }) }), 'Show my profile, films, ratings and reviews to others. Notes are always private.'),
    ], async (data) => {
      const { user } = await api('/me', { method: 'PATCH', body: { ...data, is_public: !!data.is_public } })
      state.user = user
      toast('Profile saved')
      go('/settings', { replace: true })
    })),
    panel('Password', form('Change password', [
      field('Current password', el('input', { name: 'current', type: 'password', autocomplete: 'current-password' })),
      field('New password', el('input', { name: 'password', type: 'password', autocomplete: 'new-password' }), 'Other devices are signed out.'),
    ], async (data, node) => {
      await api('/password', { method: 'POST', body: data })
      node.reset()
      toast('Password changed')
    })),
    panel('Your data', el('p', { class: 'muted', text: 'Download everything on your watchlist, including ratings, notes and viewing dates.' }),
      button('btn ghost', 'Download my films', () => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(exportData(), null, 2)], { type: 'application/json' }))
        el('a', { href: url, download: 'watchlist.json' }).click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      })),
    panel('Delete account', el('p', { class: 'muted', text: 'Removes your account, films, diary, reviews and lists. This cannot be undone.' }),
      form('Delete my account', [field('Password', el('input', { name: 'password', type: 'password', autocomplete: 'current-password' }))], async (data) => {
        await api('/account/delete', { method: 'POST', body: data })
        state.user = null
        await loadSession()
        go('/')
        toast('Your account was deleted')
      })))
}
