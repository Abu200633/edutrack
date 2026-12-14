import { api } from './api-client.js'
import { isPortalRoute, mountPortal, uiIcon } from './portal.js'

const defaultRoutes = {
  student: 'student/student-dashboard',
  lecturer: 'lecturer/my-students',
  admin: 'admin/admin-dashboard',
}
const roleNames = { student: 'Student', lecturer: 'Lecturer', admin: 'Administrator' }
const app = document.querySelector('#app')
const dialog = document.querySelector('#message')
const messageContent = document.querySelector('#message-content')
let routes = []
let current
let selectedRole = 'student'
let pending
let unmountPortal
let session = { user: null }
let signingIn = false

function readStored(key, fallback) {
  try { return localStorage.getItem(key) ?? fallback }
  catch { return fallback }
}

function store(key, value) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Theme changes still apply when browser storage is unavailable.
  }
}

document.documentElement.dataset.theme = readStored('edutrack-theme', 'light')

function make(tag, text = '') {
  const element = document.createElement(tag)
  element.textContent = text
  return element
}

function showMessage(title, content) {
  document.querySelector('#message-title').textContent = title
  messageContent.replaceChildren(typeof content === 'string' ? make('p', content) : content)
  if (!dialog.open) dialog.showModal()
}

function linkTo(route) {
  const link = make('a', route.title)
  link.href = '#/' + route.path
  return link
}

function addSignInIcons() {
  const actions = {
    sidebar: 'panel-left', theme: 'moon', password: 'eye',
  }
  function putIcon(element, name) {
    const slot = element?.querySelector('.figma-asset')
    if (!slot) return
    slot.classList.add('has-icon')
    slot.innerHTML = uiIcon(name)
    element.dataset.hasIcon = ''
  }

  for (const element of app.querySelectorAll('[data-action]')) {
    const icon = actions[element.dataset.action]
    if (icon) putIcon(element, icon)
  }
  const actionIcons = [
    ['1:877', 'graduation-cap'], ['1:884', 'shield-check'], ['1:897', 'school'],
    ['1:923', 'lock'], ['1:946', 'mail'], ['1:958', 'key-round'],
    ['1:969', 'log-out'], ['1:975', 'info'],
  ]
  for (const [id, icon] of actionIcons) putIcon(app.querySelector(`[data-node-id="${id}"]`), icon)
  const image = app.querySelector('[data-name="CCS Campus secure academic portal"]')
  image?.classList.add('has-campus-photo')
  image?.setAttribute('role', 'img')
  image?.setAttribute('aria-label', 'Students collaborating in a campus classroom')
}

async function navigate() {
  pending?.abort()
  const request = new AbortController()
  pending = request
  const path = location.hash.slice(1).replace(/^\/+|\/+$/g, '')
  const requested = routes.find(route => route.path === path)
  const own = routes.find(route => route.path === defaultRoutes[session.user?.role])
  const signIn = routes.find(route => !route.path)
  const resolved = session.user ? (requested?.role === session.user.role ? requested : own) : signIn
  try {
    const custom = isPortalRoute(resolved)
    let html = ''
    if (!custom) {
      const screen = new URL('../backend/screen.php', import.meta.url)
      screen.searchParams.set('file', resolved.html.split('/').at(-1))
      const response = await fetch(screen, { signal: request.signal })
      if (!response.ok) throw new Error('Could not load this screen.')
      html = await response.text()
    }
    if (request.signal.aborted) return
    unmountPortal?.()
    unmountPortal = undefined
    current = resolved
    selectedRole = 'student'
    if (dialog.open) dialog.close()
    app.className = ''
    if (custom) {
      const cleanup = await mountPortal(app, resolved, routes, showMessage, session, request.signal)
      if (request.signal.aborted) { cleanup?.(); return }
      unmountPortal = cleanup
    } else {
      app.innerHTML = html
      addSignInIcons()
      const identifier = app.querySelector('#campus-id')
      const password = app.querySelector('#campus-password')
      identifier.placeholder = 'Campus email or ID'
      identifier.autocomplete = 'username'
      identifier.required = true
      identifier.maxLength = 160
      password.autocomplete = 'current-password'
      password.required = true
      password.maxLength = 128
      const message = make('p')
      message.className = 'login-status'
      message.setAttribute('role', 'alert')
      app.querySelector('form').append(message)
      if (requested?.role) selectRole(requested.role)
    }
    document.title = resolved.title + ' | EduTrack 3.0'
    if (session.user && path !== resolved.path) {
      history.replaceState(null, '', '#/' + resolved.path)
      if (requested?.role && requested.role !== session.user.role) {
        showMessage('Access restricted', 'This page belongs to a different role.')
      }
    }
    window.scrollTo(0, 0)
  } catch (error) {
    if (request.signal.aborted) return
    app.replaceChildren(make('p', error.message))
  }
}

function selectRole(role) {
  selectedRole = role
  for (const button of app.querySelectorAll('[data-role-option]')) {
    button.setAttribute('aria-pressed', String(button.dataset.roleOption === role))
  }
  app.querySelector('[type="submit"] p').textContent = 'Sign In as ' + roleNames[role]
}

function handleAction(element) {
  switch (element.dataset.action) {
    case 'theme': {
      const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
      document.documentElement.dataset.theme = theme
      store('edutrack-theme', theme)
      break
    }
    case 'sidebar': {
      const mobile = matchMedia('(max-width: 760px)').matches
      const changed = app.classList.toggle(mobile ? 'sidebar-open' : 'sidebar-closed')
      element.setAttribute('aria-expanded', String(mobile ? changed : !changed))
      break
    }
    case 'password': {
      const field = app.querySelector('#campus-password')
      const visible = field.type === 'password'
      field.type = visible ? 'text' : 'password'
      element.setAttribute('aria-pressed', String(visible))
      element.setAttribute('aria-label', visible ? 'Hide password' : 'Show password')
      const icon = element.querySelector('.figma-asset.has-icon')
      if (icon) icon.innerHTML = uiIcon(visible ? 'eye-off' : 'eye')
      break
    }
    case 'notifications':
      location.hash = '#/' + current.role + (current.role === 'admin' ? '/notification-management' : '/notifications')
      break
    case 'sign-out':
      break
    case 'signin-help': {
      const title = element.textContent.trim()
      const content = {
        'Forgot password?': 'Contact your campus administrator to reset your account password.',
        'Privacy Policy': 'This portal stores campus account details, sign-in activity and academic records. Contact your administrator for questions about your school’s handling of these records.',
        'Terms of Use': 'Use your assigned campus account and keep your password private. Your campus administrator manages account access.',
      }
      showMessage(title, content[title] ?? 'Contact your campus administrator for account access.')
      break
    }
  }
}

async function signOut() {
  try {
    await api('logout', { method: 'POST', body: {}, quiet: true })
    session = { ...session, user: null }
    history.replaceState(null, '', '#/')
    await navigate()
  } catch (error) {
    if (error.status === 401) return openSignIn()
    showMessage('Sign out failed', error.message)
  }
}

function openSignIn() {
  if (!session.user) return
  session = { ...session, user: null }
  history.replaceState(null, '', '#/')
  void navigate()
}

window.addEventListener('edutrack-session-expired', openSignIn)
window.addEventListener('edutrack-password-changed', openSignIn)

app.addEventListener('click', event => {
  const item = event.target.closest('[data-role-option], [data-action]')
  if (!item) return
  if (item.dataset.action === 'sign-out') {
    event.preventDefault()
    void signOut()
    return
  }
  if (item.dataset.roleOption && !signingIn) selectRole(item.dataset.roleOption)
  if (item.dataset.action) handleAction(item)
})

app.addEventListener('submit', async event => {
  if (current?.role) return
  event.preventDefault()
  if (signingIn) return
  const form = event.target
  const status = form.querySelector('.login-status')
  const button = form.querySelector('button[type="submit"]')
  signingIn = true
  button.disabled = true
  status.textContent = ''
  try {
    session = await api('login', { method: 'POST', quiet: true, body: {
      identifier: form.elements['campus-id'].value,
      password: form.elements['campus-password'].value,
      role: selectedRole,
      remember: form.elements.remember.checked,
    } })
    history.replaceState(null, '', '#/' + defaultRoutes[session.user.role])
    await navigate()
  } catch (error) {
    status.textContent = error.message
  } finally {
    signingIn = false
    button.disabled = false
  }
})

app.addEventListener('keydown', event => {
  if (event.target.id !== 'global-search' || event.key !== 'Enter') return
  event.preventDefault()
  const query = event.target.value.trim().toLowerCase()
  if (!query) return
  const matches = routes.filter(route => route.role === current.role && route.title.toLowerCase().includes(query))
  if (matches.length === 1) {
    location.hash = '#/' + matches[0].path
  } else if (matches.length > 1) {
    const list = make('ul')
    for (const route of matches) {
      const item = make('li')
      item.append(linkTo(route))
      list.append(item)
    }
    showMessage('Search results', list)
  } else {
    showMessage('Search results', 'No screens match that search.')
  }
})

window.addEventListener('hashchange', navigate)

try {
  const response = await fetch('screens/routes.json')
  if (!response.ok) throw new Error('Could not load the screen list.')
  routes = await response.json()
  session = await api('session')
  await navigate()
} catch (error) {
  app.replaceChildren(make('p', error.message))
}
