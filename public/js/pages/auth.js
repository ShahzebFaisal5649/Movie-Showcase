import { el, link, form, field, api, state, go, loadLibrary, loadFilms, openModal, closeModal, button, toast } from '../core.js'

const next = () => {
  const to = new URLSearchParams(location.search).get('next') || '/discover'
  // Only paths within this site.
  return /^\/(?![/\\])/.test(to) ? to : '/discover'
}

async function signedIn(user, to) {
  state.user = user
  await Promise.all([loadFilms(), loadLibrary()])
  go(to, { replace: true })
}

export function showRecovery(code) {
  openModal('Save your recovery code',
    el('p', { text: 'This is the only way to reset a forgotten password. It is shown once.' }),
    el('p', { class: 'code', text: code }),
    el('div', { class: 'actions' },
      button('btn primary', 'I have saved it', closeModal),
      button('btn ghost', 'Copy', () => navigator.clipboard?.writeText(code).then(() => toast('Code copied'), () => toast('Select the code and copy it')))))
}

const input = (name, type, autocomplete, extra = {}) => el('input', { name, type, autocomplete, required: true, ...extra })
const password = (autocomplete = 'current-password') => input('password', 'password', autocomplete, { minlength: '8' })

function sheet(title, text, body, foot) {
  return el('div', { class: 'auth' },
    el('div', { class: 'auth-card' }, el('h1', { text: title }), el('p', { class: 'muted', text }), body, el('p', { class: 'auth-foot' }, foot)))
}

export function signin() {
  return sheet('Welcome back', 'Sign in to your watchlist and diary.',
    form('Sign in', [field('Email', input('email', 'email', 'email')), field('Password', password())], async (data) => {
      const { user } = await api('/signin', { method: 'POST', body: data })
      await signedIn(user, next())
    }, [link('/recover', { class: 'link', text: 'Forgot password?' })]),
    ['New here? ', link(`/signup${location.search}`, { text: 'Create an account' })])
}

export function signup() {
  return sheet('Create your account', 'Free. No card, no newsletters.',
    form('Create account', [
      field('Your name', input('name', 'text', 'name', { maxlength: '60' })),
      field('Username', input('handle', 'text', 'username', { maxlength: '24' }), 'Letters, numbers and underscores. This is your public profile address.'),
      field('Email', input('email', 'email', 'email')),
      field('Password', password('new-password'), 'At least 8 characters.'),
    ], async (data) => {
      const { user, recovery } = await api('/signup', { method: 'POST', body: data })
      await signedIn(user, next())
      showRecovery(recovery)
    }),
    ['Already have an account? ', link(`/signin${location.search}`, { text: 'Sign in' })])
}

export function recover() {
  return sheet('Reset your password', 'Use the recovery code you saved when you created the account.',
    form('Set new password', [
      field('Email', input('email', 'email', 'email')),
      field('Recovery code', input('code', 'text', 'off')),
      field('New password', password('new-password')),
    ], async (data) => {
      const { user, recovery } = await api('/recover', { method: 'POST', body: data })
      await signedIn(user, '/discover')
      showRecovery(recovery)
    }),
    [link('/signin', { text: 'Back to sign in' })])
}
