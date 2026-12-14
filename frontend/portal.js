import { api, loadState } from './api-client.js'
import { screenConfig } from './portal-data.js'

const homes = { student: 'student-dashboard', lecturer: 'my-students', admin: 'admin-dashboard' }
const roleLabels = { student: 'Student', lecturer: 'Lecturer', admin: 'Administrator' }
const galleryView = [
  'gallery', 'album', 'album-editor', 'photo-list', 'photo-upload',
  'photo-editor', 'viewer', 'slideshow', 'drafts', 'confirmation',
]
const iconByTitle = [
  [/dashboard/i, 'layout-dashboard'], [/people|user management|student management|my students|lecturer management/i, 'users'],
  [/profile/i, 'circle-user-round'], [/subject|module/i, 'book-open'], [/attendance/i, 'clipboard-check'],
  [/assignments?/i, 'notebook-pen'], [/submissions?/i, 'inbox'], [/library/i, 'library-big'],
  [/timetable/i, 'clock'], [/calendar|exam/i, 'calendar-days'], [/marks|reports/i, 'chart-no-axes-combined'],
  [/achievement/i, 'trophy'], [/album|photo|memories|slideshow/i, 'images'], [/announce/i, 'megaphone'],
  [/notif/i, 'bell'], [/activity/i, 'activity'], [/history/i, 'history'], [/backup/i, 'database'],
  [/security/i, 'shield-check'], [/settings/i, 'settings'], [/logout/i, 'log-out'],
]
const categoryByTitle = [
  ['Academics', /user management|student management|lecturer management|module|subject|attendance|assignment|submission|library/i],
  ['Schedule & results', /timetable|calendar|exam|marks|reports|achievement/i],
  ['Campus life', /memories|announce|notification/i],
]

const portalConfig = screenConfig
export const isPortalRoute = route => Boolean(route?.role && portalConfig(route.path))
export const uiIcon = name => `<svg class="ui-icon" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><use href="assets/icons.svg#${name}"></use></svg>`
export const pageIcon = title => iconByTitle.find(([pattern]) => pattern.test(title))?.[1] ?? 'file-text'
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
))
const initials = value => value.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
const statusTone = value => /pending|review|late|draft|progress|unread/i.test(value) ? 'amber'
  : /failed|archived/i.test(value) ? 'red'
    : /active|scheduled|published|complete|success|on track|graded/i.test(value) ? 'green' : 'neutral'
const pill = label => `<span class="portal-pill ${statusTone(label)}">${esc(label)}</span>`
const today = () => new Date().toLocaleDateString('en-GB', { month: 'short', day: 'numeric' })
const button = (text, action, symbol = '', primary = false) => `<button type="button" class="portal-button${primary ? ' primary' : ''}" data-portal-action="${action}">${symbol ? uiIcon(symbol) : ''}${esc(text)}</button>`
const anchor = (text, path, symbol = '', primary = false) => `<a class="portal-button${primary ? ' primary' : ''}" href="#/${esc(path)}">${symbol ? uiIcon(symbol) : ''}${esc(text)}</a>`
const toolbar = content => `<div class="portal-toolbar">${content}</div>`
const panel = (title, content, extra = '') => `<section class="portal-panel${extra ? ' ' + extra : ''}">${title ? `<h2>${esc(title)}</h2>` : ''}${content}</section>`
const input = (name, label, value = '', options = {}) => `<label class="portal-field">${esc(label)}${options.area
  ? `<textarea name="${name}" rows="4" required>${esc(value)}</textarea>`
  : `<input name="${name}" type="${options.type ?? 'text'}" ${options.type === 'password' ? (options.current ? 'autocomplete="current-password" maxlength="128"' : 'autocomplete="new-password" minlength="12" maxlength="128"') : options.campusId ? 'autocomplete="off" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{2,39}" maxlength="40"' : ''} value="${esc(value)}" ${options.optional ? '' : 'required'}>`}</label>`
const div = html => Object.assign(document.createElement('div'), { innerHTML: html })

function csvDownload(name, columns, values) {
  const escapeCell = value => {
    const text = String(value ?? '')
    const safe = /^[=+\-@\t\r\n]/.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  const content = [columns, ...values].map(row => row.map(escapeCell).join(',')).join('\r\n')
  download(name + '.csv', content, 'text/csv;charset=utf-8')
}

function download(file, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  Object.assign(document.createElement('a'), { href: url, download: file }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function sidebar(route, routes) {
  const groups = new Map([
    ['Overview', []], ['Academics', []], ['Schedule & results', []], ['Campus life', []], ['Account', []],
  ])
  for (const item of routes.filter(item => item.role === route.role)) {
    const config = portalConfig(item.path)
    if (galleryView.includes(config?.type) && config.type !== 'gallery') continue
    if (config?.type === 'logout') continue
    const group = homes[route.role] === item.path.split('/')[1] ? 'Overview'
      : categoryByTitle.find(([, pattern]) => pattern.test(item.title))?.[0] ?? 'Account'
    groups.get(group).push(item)
  }
  const link = item => `<a href="#/${esc(item.path)}" ${item.path === route.path ? 'aria-current="page"' : ''}>${uiIcon(pageIcon(item.title))}${esc(item.title)}</a>`
  return `<aside data-sidebar class="portal-sidebar"><a class="portal-brand" href="#/${route.role}/${homes[route.role]}"><span>${uiIcon('graduation-cap')}</span><div><b>EduTrack 3.0</b><small>CCS Campus · ${roleLabels[route.role]}</small></div></a>
    <nav aria-label="${roleLabels[route.role]} navigation">${[...groups].filter(([, items]) => items.length).map(([name, items]) => `<section><h2>${name}</h2>${items.map(link).join('')}</section>`).join('')}</nav>
    <a class="portal-logout" href="${route.role === 'admin' ? '#/admin/logout-confirmation' : '#/'}" ${route.role === 'admin' ? '' : 'data-action="sign-out"'}>${uiIcon('log-out')} Sign out</a></aside>`
}

function header(route, name) {
  return `<header class="portal-topbar"><div class="portal-breadcrumb">
    <button type="button" class="portal-icon-button" aria-label="Toggle sidebar" data-action="sidebar">${uiIcon('panel-left')}</button>
    <span>${roleLabels[route.role]}</span>${uiIcon('chevron-right')}<b>${esc(route.title)}</b></div>
    <div class="portal-top-actions"><label class="portal-search">${uiIcon('search')}<input id="global-search" type="search" aria-label="Search portal pages" placeholder="Search pages…"></label>
    <button type="button" class="portal-icon-button" data-action="notifications" aria-label="Notifications">${uiIcon('bell')}</button>
    <button type="button" class="portal-icon-button" data-action="theme" aria-label="Toggle color theme">${uiIcon('moon')}</button>
    <span class="portal-avatar" aria-label="${esc(name)}">${initials(name)}</span></div>
  </header>`
}

function textByType(type) {
  return {
    accounts: 'Create campus accounts and manage roles, status and password resets.',
    roster: 'View active student accounts in the campus roster.',
    attendance: 'View or record attendance for a campus session.',
    gallery: 'Browse albums and revisit campus events.',
    album: 'Browse photos in this campus album.',
    'photo-upload': 'Add JPG, PNG or WebP photos to your album.',
    'album-editor': 'Set the album title and add a description for your class.',
    'photo-editor': 'Update the title and caption for the selected photo.',
    'photo-list': 'Review the photos and captions in your albums.',
    drafts: 'Review saved albums and local uploads.',
    confirmation: 'Review the selected album before confirming.',
    reports: 'Review academic performance and export a CSV summary.',
    settings: 'Manage preferences for this portal.',
    calendar: 'Browse scheduled campus events by month.',
    timetable: 'Review classes, session times and room assignments.',
    library: 'Find study resources by module.',
    profile: 'View and update your campus display details.',
    backup: 'Export attendance and shared portal records as JSON.',
    logout: 'End your current EduTrack session.',
    subjects: 'Review your enrolled modules and academic progress.',
  }[type]
}

function tableHTML(columns, values, writable = false, showActions = true) {
  return `<div class="portal-table-scroll"><table class="portal-table"><thead><tr>${columns.map(column => `<th scope="col">${esc(column)}</th>`).join('')}${showActions ? '<th scope="col">Actions</th>' : ''}</tr></thead>
    <tbody>${values.map((values, index) => `<tr data-record="${index}">${values.map((value, position) => `<td>${/^(status|outcome)$/i.test(columns[position]) ? pill(value) : esc(value)}</td>`).join('')}
      ${showActions ? `<td>${button(writable ? 'Edit' : 'Details', 'record', writable ? 'pencil' : 'eye')}</td>` : ''}</tr>`).join('')}</tbody></table></div>
    <p class="portal-empty" data-no-results ${values.length ? 'hidden' : ''}>${values.length ? 'No records match your search.' : 'No records yet.'}</p>`
}

function filters(columns, values, exportAction = 'export') {
  const statusIndex = columns.findIndex(column => /^(status|outcome)$/i.test(column))
  const statuses = statusIndex === -1 ? [] : Array.from(new Set(values.map(row => row[statusIndex])))
  return toolbar(`<label class="portal-search">${uiIcon('search')}<input type="search" data-record-search aria-label="Search records" placeholder="Search records…"></label>${statuses.length
    ? `<select data-status-filter aria-label="Filter status"><option value="">All statuses</option>${statuses.map(status => `<option>${esc(status)}</option>`).join('')}</select>` : ''}${button('Export CSV', exportAction, 'file-down')}`)
}

function picture(image, className = '') {
  if (!image) return ''
  if (typeof image === 'string') return `<img class="portal-photo ${className}" src="${esc(image)}" alt="" loading="lazy">`
  return `<div class="portal-photo portal-empty-cover ${className}" aria-hidden="true">${uiIcon('images')}</div>`
}

function calendarDays(date, events) {
  const year = date.getFullYear()
  const month = date.getMonth()
  const first = new Date(year, month, 1).getDay()
  const count = new Date(year, month + 1, 0).getDate()
  return `<div class="portal-calendar">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => `<b>${day}</b>`).join('')}${'<span aria-hidden="true"></span>'.repeat(first)}
    ${Array.from({ length: count }, (_, index) => {
      const day = index + 1
      const items = events.filter(event => event.date === `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
      return `<div class="portal-day"><span>${day}</span>${items.map(event => `<strong>${esc(event.title)}</strong>`).join('')}</div>`
    }).join('')}</div>`
}

export async function mountPortal(root, route, routes, showMessage, { user }, signal) {
  const config = portalConfig(route.path)
  const [role, slug] = route.path.split('/')
  const prefix = role + '/'
  const key = route.path
  const profileKey = prefix + { student: 'student-profile', lecturer: 'lecturer-profile', admin: 'administrator-profile' }[role]
  const tableColumns = {
    timetable: ['Day', 'Time', 'Class', 'Room'],
    accounts: ['Name', 'Campus ID', 'Campus email', 'Role', 'Status'],
    roster: ['Student', 'Campus ID', 'Programme'],
    log: ['Name', 'Action', 'Time (UTC)'],
  }[config.type] ?? config.columns
  const catalogueKey = {
    'my-subjects': 'modules', 'module-management': 'modules',
    assignments: 'assignments', 'assignment-management': 'assignments',
    examinations: 'exams', 'examination-management': 'exams',
    'marks-and-results': 'grades',
  }[slug]
  const submissionKey = ['student-submissions', 'submission-management'].includes(slug) ? 'submissions' : null
  const tableKey = catalogueKey || submissionKey || (config.type === 'timetable' ? 'timetable' : config.create && config.type === 'table' ? key : null)
  const feedKey = config.type === 'library' ? 'resources'
    : config.notifications ? 'notifications' : config.type === 'feed' ? 'announcements' : null
  const eventsKey = config.type === 'calendar' ? 'events' : null
  const gallery = galleryView.includes(config.type)
  const { read, write } = await loadState([
    profileKey, tableKey, feedKey, eventsKey, gallery ? 'albums' : null,
    gallery ? 'photo-selection' : null, config.type === 'settings' ? key : null,
    config.type === 'dashboard' && role === 'student' ? 'assignments' : null,
    config.type === 'reports' ? 'grades' : null, config.notifications ? 'notification-reads' : null,
  ], signal)
  let tableValues = read(tableKey, [])
  let feedItems = read(feedKey, [])
  let readNotices = new Set(read('notification-reads', []))
  let albumList = read('albums', [])
  const selected = read('photo-selection', { album: '', index: 0 })
  let selectedAlbum = albumList.find(album => album.id === selected.album) ?? albumList[0]
  let photoIndex = selected.index
  const currentDate = new Date().toISOString().slice(0, 10)
  let attendanceDate = currentDate
  let attendanceRows = []
  let accounts = []
  if (config.type === 'accounts' || (config.type === 'dashboard' && role === 'admin')) {
    accounts = (await api('users', { signal })).users.filter(account => !config.accountKind || account.role === config.accountKind)
    tableValues = accounts.map(accountRow)
  }
  if (config.type === 'roster') {
    const { records } = await api('class/roster', { signal })
    tableValues = records.map(record => [record.name, record.campusId, record.department || '—'])
  }
  if (config.type === 'log') {
    const { records } = await api('access-log', { signal })
    tableValues = records.filter(record => slug !== 'login-history' || record.action === 'sign-in')
      .map(record => [record.name || '—', record.action, record.time])
  }
  if (config.type === 'attendance' || (config.type === 'dashboard' && role === 'student')) {
    const result = await api('attendance?date=' + attendanceDate, { signal })
    attendanceRows = result.records
    if (result.date) attendanceDate = result.date
  }
  if (signal.aborted) return
  let month = new Date()
  let slideTimer
  let events = read(eventsKey, [])
  const canEditTable = Boolean(tableKey && (role === 'admin' && (config.create || config.creation)))
  const { campusId, department } = user
  const person = read(profileKey, { name: user.name }).name
  root.innerHTML = `<div class="portal" data-screen="${esc(route.path)}">${sidebar(route, routes)}<div class="portal-shell">${header(route, person)}<main class="portal-main"><div class="portal-intro"><div class="portal-page-icon">${uiIcon(pageIcon(route.title))}</div><div><h1>${esc(route.title)}</h1>${textByType(config.type) ? `<p>${esc(textByType(config.type))}</p>` : ''}</div></div><div data-portal-content></div></main></div></div>`
  const content = root.querySelector('[data-portal-content]')
  const pageTitle = () => route.title

  let saving = false
  async function remember(storageKey, data) {
    try {
      await write(storageKey, data)
      return !signal.aborted
    } catch (error) {
      if (!signal.aborted) showMessage('Could not save', error.message)
      return false
    }
  }

  function editDialog(title, fields, save) {
    const body = div(`<form class="portal-form">${fields}<p data-form-error role="alert"></p><div class="portal-toolbar"><button type="submit" class="portal-button primary">${uiIcon('check')} Save changes</button></div></form>`)
    body.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault()
      const form = event.currentTarget
      const submit = form.querySelector('[type="submit"]')
      const failure = form.querySelector('[data-form-error]')
      if (submit.disabled) return
      submit.disabled = true
      failure.textContent = ''
      try {
        if (await save(new FormData(form))) {
          body.closest('dialog')?.close()
          render()
        }
      } catch (error) {
        failure.textContent = error.message
      } finally {
        submit.disabled = false
      }
    })
    showMessage(title, body)
  }

  const routeTo = target => { location.hash = '#/' + prefix + target }
  const managePhotos = () => anchor('Manage photos', prefix + 'manage-my-photos', 'images')
  async function albumSave(records) {
    if (!await remember('albums', records)) return false
    albumList = records
    return true
  }

  async function setAlbum(id, target = 'album-details', index = 0) {
    if (await remember('photo-selection', { album: id, index })) routeTo(target)
  }

  function albumPhotos(album) {
    return (album?.photos ?? []).filter(photo => photo && typeof photo === 'object' && typeof photo.source === 'string')
  }

  function media(record, className = '') {
    return picture(record?.source || record, className)
  }

  function chosenPhoto() {
    const photos = albumPhotos(selectedAlbum)
    return photos[Math.min(photoIndex, photos.length - 1)]
  }

  function photoGrid(photos, action = 'open-photo') {
    return photos.length ? `<div class="portal-card-grid">${photos.map((record, index) => `<article class="portal-panel portal-media-card" data-photo="${index}">
      ${media(record)}<div><h3>${esc(record.title)}</h3><p>${esc(record.caption)}</p>${button(action === 'edit-photo' ? 'Edit details' : 'View photo', action, action === 'edit-photo' ? 'pencil' : 'eye')}</div></article>`).join('')}</div>`
      : panel('No photos yet', role === 'lecturer' ? anchor('Upload photos', prefix + 'upload-photos', 'upload') : '<p>This album has no photos.</p>')
  }

  function renderGallery() {
    const albums = albumList.map(album => `<article class="portal-panel portal-media-card" data-album="${esc(album.id)}">${media({ cover: album.cover, source: albumPhotos(album)[0]?.source })}<div><h3>${esc(album.title)}</h3><p>${esc(album.description)}</p>
      <small>${album.photos.length} ${album.photos.length === 1 ? 'photo' : 'photos'}</small>${button('Open album', 'open-album', 'folder-open')}</div></article>`).join('')
    return (role === 'lecturer' ? toolbar(anchor('Create album', prefix + 'create-new-album', 'plus', true) + anchor('My uploads & drafts', prefix + 'my-uploads-and-drafts', 'cloud-upload')) : '')
      + (albums ? `<section class="portal-card-grid" aria-label="Albums">${albums}</section>` : panel('No albums yet', '<p>Albums will appear here after they are created.</p>'))
  }

  function renderFeed() {
    const isLibrary = config.type === 'library'
    const create = config.create || (config.creation ? 'Add resource' : '')
    const unread = item => config.notifications && item.id && !readNotices.has(item.id)
    const hasUnread = feedItems.some(unread)
    const showTools = create || hasUnread
    return (showTools ? toolbar((create ? button(create, 'new-feed', 'plus', true) : '') + (hasUnread ? button('Mark all read', 'read-all', 'check') : '')) : '')
      + (!feedItems.length ? panel('', '<p>No records have been published here yet.</p>') : '')
      + `<section class="portal-feed" aria-label="${esc(pageTitle())}">${feedItems.map((item, index) => `<article class="portal-panel portal-feed-item" data-feed="${index}">
        <span class="portal-feed-icon">${uiIcon(isLibrary ? 'book-open' : config.notifications ? 'bell' : 'megaphone')}</span>
        <div><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p><small>${esc(item.date)}</small></div>
        ${pill(config.notifications ? (unread(item) ? 'Unread' : 'Read') : item.status)}${isLibrary ? button('Download', 'download-resource', 'download') : unread(item) ? button('Mark read', 'read-one', 'check') : ''}</article>`).join('')}</section>`
  }

  function renderDashboard() {
    if (role === 'admin') {
      const stats = [
        ['Active students', accounts.filter(a => a.role === 'student' && a.active).length, 'student-management', 'users'],
        ['Active lecturers', accounts.filter(a => a.role === 'lecturer' && a.active).length, 'lecturer-management', 'graduation-cap'],
        ['Active administrators', accounts.filter(a => a.role === 'admin' && a.active).length, 'user-management', 'shield-check'],
      ]
      return `<div class="portal-card-grid">${stats.map(([title, total, path, icon]) => panel(title,
        `<p class="portal-stat">${total}</p>` + anchor('View accounts', prefix + path, icon))).join('')}</div>`
    }
    return `<div class="portal-card-grid">${panel('Attendance',
      `<p class="portal-stat">${attendanceRows.length}</p><p>Recorded sessions</p>` + anchor('View attendance', prefix + 'attendance', 'clipboard-check'))}
      ${panel('Assignments', `<p class="portal-stat">${read('assignments', []).length}</p><p>Available assignments</p>` + anchor('View assignments', prefix + 'assignments', 'notebook-pen'))}</div>`
  }

  function renderReports() {
    const records = read('grades', [])
    return panel('Academic reports',
      toolbar(anchor('Attendance', prefix + (role === 'admin' ? 'attendance-management' : 'attendance'), 'clipboard-check')
        + anchor('Marks and results', prefix + 'marks-and-results', 'chart-no-axes-combined')
        + (records.length ? button('Export marks CSV', 'export-report', 'file-down') : ''))
      + (records.length ? `<p>${records.length} grade records available to export.</p>` : '<p>No grade records have been entered yet.</p>'))
  }

  function accountRow(account) {
    return [account.name, account.campusId, account.email, roleLabels[account.role], account.active ? 'Active' : 'Disabled']
  }

  function attendanceView() {
    if (role === 'student') {
      const rows = attendanceRows.map(record => [record.date, record.status, record.note || '—'])
      return rows.length ? panel('Your attendance', tableHTML(['Session date', 'Status', 'Remarks'], rows, false, false))
        : panel('Your attendance', '<p>No sessions have been recorded for this account yet.</p>')
    }
    const statuses = ['Present', 'Absent', 'Late', 'Excused']
    return panel('Session roster', `<div class="portal-toolbar"><label class="portal-field">Session date<input type="date" data-session-date value="${esc(attendanceDate)}"></label>${attendanceRows.length ? button('Mark all present', 'mark-present', 'clipboard-check') + button('Save attendance', 'save-attendance', 'check', true) : ''}</div>
      <div class="portal-table-scroll"><table class="portal-table"><thead><tr><th>Student</th><th>Campus ID</th><th>Status</th><th>Remarks</th></tr></thead><tbody>
      ${attendanceRows.map(row => `<tr data-student="${row.id}"><td>${esc(row.name)}</td><td>${esc(row.campusId)}</td><td><select aria-label="Attendance for ${esc(row.name)}"><option value="">Choose status</option>${statuses.map(status => `<option ${row.status === status ? 'selected' : ''}>${status}</option>`).join('')}</select></td><td><input class="attendance-remark" aria-label="Remarks for ${esc(row.name)}" maxlength="500" value="${esc(row.note)}"></td></tr>`).join('')}
      </tbody></table></div>${attendanceRows.length ? '' : '<p>No active students are assigned to the campus roster.</p>'}`)
  }

  function render() {
    let html = ''
    switch (config.type) {
      case 'dashboard':
        html = renderDashboard()
        break
      case 'attendance':
        html = attendanceView()
        break
      case 'accounts':
        html = toolbar(button(config.accountKind ? 'Add ' + config.accountKind : 'Add user', 'new-account', 'plus', true))
          + panel('', filters(tableColumns, tableValues) + tableHTML(tableColumns, tableValues, true))
        break
      case 'roster':
      case 'log':
      case 'table':
      case 'timetable': {
        const create = config.create || (canEditTable ? 'Add class session' : '')
        html = (create ? toolbar(button(create, 'new-record', 'plus', true)) : '') + panel('', filters(tableColumns, tableValues) + tableHTML(tableColumns, tableValues, canEditTable))
        break
      }
      case 'feed':
      case 'library':
        html = renderFeed()
        break
      case 'gallery':
        html = renderGallery()
        break
      case 'album': {
        const tools = selectedAlbum
          ? toolbar(anchor('All albums', prefix + 'class-memories', 'chevron-left') + (role === 'lecturer'
            ? anchor('Edit album', prefix + 'edit-album', 'pencil') + anchor('Upload photos', prefix + 'upload-photos', 'upload', true)
              + managePhotos() + anchor('Delete album', prefix + 'confirmation-and-feedback-modals', 'x') : ''))
          : toolbar(anchor('All albums', prefix + 'class-memories', 'chevron-left'))
        html = tools + (selectedAlbum ? panel(selectedAlbum.title, `<p>${esc(selectedAlbum.description)}</p>`) + photoGrid(albumPhotos(selectedAlbum)) : panel('Album unavailable', '<p>Open another album to continue.</p>'))
        break
      }
      case 'album-editor': {
        const editing = slug === 'edit-album' && selectedAlbum
        html = panel(editing ? 'Album information' : 'New album', `<form class="portal-form" data-portal-form="album">${input('title', 'Album title', editing?.title)}${input('description', 'Description', editing?.description, { area: true })}<button class="portal-button primary" type="submit">${editing ? 'Save album' : 'Create album'}</button></form>`)
        break
      }
      case 'photo-list':
      case 'drafts':
        html = toolbar(anchor('Back to albums', prefix + 'class-memories', 'chevron-left') + (selectedAlbum ? anchor('Upload photos', prefix + 'upload-photos', 'upload', true) : ''))
          + (config.type === 'drafts' ? renderGallery() : photoGrid(albumPhotos(selectedAlbum), 'edit-photo'))
        break
      case 'photo-upload':
        html = selectedAlbum ? panel(selectedAlbum.title, `<form class="portal-form" data-portal-form="upload"><label class="portal-field portal-upload">${uiIcon('cloud-upload')} Photos <input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple required></label><p>Up to three photos per upload, 1 MB each. Photos are saved to the campus gallery.</p><button class="portal-button primary" type="submit">Add photos</button></form>`) : panel('Create an album first', anchor('Create album', prefix + 'create-new-album', 'plus', true))
        break
      case 'photo-editor': {
        const photo = chosenPhoto()
        html = photo ? panel('Photo details', `<form class="portal-form" data-portal-form="photo">${media(photo)}${input('title', 'Title', photo.title)}${input('caption', 'Caption', photo.caption, { area: true })}<button class="portal-button primary" type="submit">Save details</button></form>`) : panel('Photo unavailable', managePhotos())
        break
      }
      case 'viewer':
      case 'slideshow': {
        const photo = chosenPhoto()
        const slidePath = role === 'lecturer' ? 'slideshow-mode' : 'class-memories-slideshow'
        const controls = anchor('Back to album', prefix + 'album-details', 'chevron-left')
          + button('Previous', 'previous-photo', 'chevron-left') + button('Next', 'next-photo', 'chevron-right')
          + (config.type === 'slideshow' ? button(slideTimer ? 'Pause' : 'Play', 'play', slideTimer ? 'pause' : 'play') : anchor('Slideshow', prefix + slidePath, 'play'))
        html = photo ? toolbar(controls) + panel('', `<figure class="portal-viewer">${media(photo)}<figcaption><h2>${esc(photo.title)}</h2><p>${esc(photo.caption)}</p><small>${Math.min(photoIndex + 1, albumPhotos(selectedAlbum).length)} / ${albumPhotos(selectedAlbum).length}</small></figcaption></figure>`) : panel('Photo unavailable', anchor('Back to albums', prefix + 'class-memories', 'chevron-left'))
        break
      }
      case 'confirmation':
        html = panel('Delete this album?', `<p>${selectedAlbum ? `Remove “${esc(selectedAlbum.title)}” from the campus gallery.` : 'There is no selected album.'}</p>` + toolbar(anchor('Cancel', prefix + 'album-details') + (selectedAlbum ? button('Delete album', 'delete-album', 'x', true) : '')))
        break
      case 'profile': {
        const saved = read(key, { name: person, department })
        html = panel('Profile information', `<div class="portal-profile"><span class="portal-avatar">${esc(initials(saved.name))}</span><div><h3>${esc(saved.name)}</h3><p>${esc(campusId)} · ${roleLabels[role]}</p></div></div><form class="portal-form" data-portal-form="profile">${input('name', 'Display name', saved.name)}${input('department', 'Department or programme', saved.department)}<div class="portal-toolbar"><button class="portal-button primary">Save profile</button>${button('Change password', 'password', 'key-round')}</div></form>`)
        break
      }
      case 'security':
        html = panel('Account security', toolbar(button('Change password', 'password', 'key-round')
          + anchor('Login history', prefix + 'login-history', 'history')))
        break
      case 'settings': {
        const saved = read(key, {})
        html = panel('Preferences', `<form class="portal-form" data-portal-form="settings">${config.fields.map(([name, value], index) => `<label class="portal-switch">${esc(name)}<input type="checkbox" name="pref-${index}" ${(saved[index] ?? value) ? 'checked' : ''}></label>`).join('')}<button class="portal-button primary">Save preferences</button></form>`)
        break
      }
      case 'calendar': {
        const label = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(month)
        html = panel(label, toolbar(button('Previous month', 'previous-month', 'chevron-left') + button('Next month', 'next-month', 'chevron-right') + (config.creation ? button('Add event', 'new-event', 'plus', true) : '')) + calendarDays(month, events))
        break
      }
      case 'reports':
        html = renderReports()
        break
      case 'backup':
        html = panel('Download local backup', '<p>The file includes shared portal records and attendance. Account credentials are excluded.</p>' + toolbar(button('Download JSON', 'backup', 'download', true)))
        break
      case 'logout':
        html = panel('Sign out?', '<p>You can sign in again using your campus credentials.</p>' + toolbar(anchor('Stay signed in', 'admin/admin-dashboard') + '<a class="portal-button primary" href="#/" data-action="sign-out">Sign out</a>'))
        break
    }
    content.innerHTML = html
  }

  function accountDialog(account) {
    const roleOptions = Object.entries(roleLabels).map(([value, title]) => `<option value="${value}" ${value === (account?.role ?? config.accountKind) ? 'selected' : ''}>${title}</option>`).join('')
    const fields = input('name', 'Name', account?.name) + input('campusId', 'Campus ID', account?.campusId, { campusId: true })
      + input('email', 'Campus email', account?.email, { type: 'email' })
      + input('department', 'Programme or department', account?.department, { optional: true })
      + `<label class="portal-field">Role<select name="role" aria-label="Role">${roleOptions}</select></label>`
      + (account ? `<label class="portal-switch">Account active<input type="checkbox" name="active" ${account.active ? 'checked' : ''}></label>` : '')
      + input('password', account ? 'New password (optional)' : 'Initial password', '', { type: 'password', optional: Boolean(account) })
    return editDialog(account ? 'Edit account' : 'Create account', fields, async data => {
      const payload = Object.fromEntries(data)
      if (account) payload.active = data.has('active')
      const result = await api(account ? 'users/' + account.id : 'users', {
        method: account ? 'PATCH' : 'POST', body: payload,
      })
      accounts = accounts.filter(item => item.id !== result.user.id)
      if (!config.accountKind || result.user.role === config.accountKind) accounts.push(result.user)
      accounts.sort((a, b) => a.name.localeCompare(b.name))
      tableValues = accounts.map(accountRow)
      return true
    })
  }

  function passwordDialog() {
    const fields = input('currentPassword', 'Current password', '', { type: 'password', current: true })
      + input('newPassword', 'New password (12 characters minimum)', '', { type: 'password' })
    return editDialog('Change your password', fields, async data => {
      await api('password', { method: 'POST', body: Object.fromEntries(data) })
      window.dispatchEvent(new Event('edutrack-password-changed'))
      return true
    })
  }

  async function saveAttendance(control) {
    const rows = Array.from(content.querySelectorAll('[data-student]'))
    const records = rows.map(row => ({
      id: Number(row.dataset.student),
      status: row.querySelector('select').value,
      note: row.querySelector('input').value,
    })).filter(row => row.status)
    if (!records.length) return showMessage('Attendance', 'Choose a status for at least one student.')
    control.disabled = true
    const date = attendanceDate
    try {
      const saved = await api('attendance', { method: 'PUT', body: { date, records }, signal })
      if (!signal.aborted && date === attendanceDate) {
        attendanceRows = saved.records
        render()
        showMessage('Attendance saved', 'The attendance records are saved to the campus database.')
      }
    } catch (error) {
      if (!signal.aborted) showMessage('Attendance could not be saved', error.message)
    } finally {
      control.disabled = false
    }
  }

  function shownRecords() {
    return Array.from(content.querySelectorAll('[data-record]')).filter(row => !row.hidden).map(row => tableValues[Number(row.dataset.record)])
  }

  function filterRecords() {
    const query = content.querySelector('[data-record-search]').value.trim().toLowerCase()
    const filter = content.querySelector('[data-status-filter]')?.value
    const statusAt = tableColumns.findIndex(column => /^(status|outcome)$/i.test(column))
    for (const row of content.querySelectorAll('[data-record]')) {
      const record = tableValues[Number(row.dataset.record)]
      row.hidden = !record.join(' ').toLowerCase().includes(query) || Boolean(filter && record[statusAt] !== filter)
    }
    content.querySelector('[data-no-results]').hidden = shownRecords().length > 0
  }

  function recordDialog(index) {
    const current = tableValues[index]
    if (current && !canEditTable) {
      const details = tableColumns.map((title, i) => `<dt>${esc(title)}</dt><dd>${esc(current[i])}</dd>`).join('')
      showMessage(current[0], div(`<dl class="portal-details">${details}</dl>`))
      return
    }
    return editDialog(current ? 'Edit record' : 'New record', tableColumns.map((title, i) => input('column-' + i, title, current?.[i])).join(''), async data => {
      const next = [...tableValues]
      const values = tableColumns.map((_, i) => data.get('column-' + i).trim())
      if (values.some(value => !value)) return false
      if (current) next[index] = values
      else next.push(values)
      if (!await remember(tableKey, next)) return false
      tableValues = next
      return true
    })
  }

  async function saveFeed(next) {
    if (await remember(feedKey, next)) {
      feedItems = next
      render()
      return true
    }
    return false
  }

  async function markNoticesRead(items) {
    const next = new Set(readNotices)
    for (const item of items) if (item?.id) next.add(item.id)
    if (await remember('notification-reads', [...next].slice(-300))) {
      readNotices = next
      render()
    }
  }

  function nextPhoto(step) {
    const count = albumPhotos(selectedAlbum).length
    if (count) {
      photoIndex = (photoIndex + step + count) % count
      render()
    }
  }

  function readImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.addEventListener('load', () => resolve(reader.result))
      reader.addEventListener('error', reject)
      reader.readAsDataURL(file)
    })
  }

  async function saveForm(form) {
    const data = new FormData(form)
    let message = ''
    switch (form.dataset.portalForm) {
      case 'profile': {
        const name = data.get('name').trim()
        const next = { name, department: data.get('department').trim() }
        if (!name || !next.department) return
        if (!await remember(key, next)) return
        message = 'Profile saved.'
        break
      }
      case 'settings':
        if (!await remember(key, config.fields.map((_, index) => data.has('pref-' + index)))) return
        message = 'Preferences saved.'
        break
      case 'album': {
        const title = data.get('title').trim()
        const description = data.get('description').trim()
        if (!title || !description) return
        const editing = slug === 'edit-album' && selectedAlbum
        const album = editing ? { ...selectedAlbum, title, description } : { id: crypto.randomUUID(), title, description, cover: 2, photos: [] }
        const next = editing ? albumList.map(item => item.id === album.id ? album : item) : [...albumList, album]
        if (await albumSave(next)) await setAlbum(album.id)
        return
      }
      case 'photo': {
        const title = data.get('title').trim()
        const caption = data.get('caption').trim()
        if (!title || !caption) return
        const photos = albumPhotos(selectedAlbum).map((photo, index) => index === photoIndex ? { ...photo, title, caption } : photo)
        if (await albumSave(albumList.map(album => album.id === selectedAlbum.id ? { ...album, photos } : album))) routeTo('manage-my-photos')
        return
      }
      case 'upload': {
        const files = data.getAll('images')
        const valid = files.length <= 3 && files.every(file => file.size > 0 && file.size <= 1024 ** 2 && /^image\/(jpeg|png|webp)$/.test(file.type))
        if (!valid) {
          showMessage('Upload could not start', 'Choose up to three JPG, PNG or WebP files, each up to 1 MB.')
          return
        }
        const submit = form.querySelector('button[type="submit"]')
        submit.disabled = true
        try {
          const uploads = await Promise.all(files.map(async file => ({ title: file.name, caption: 'Uploaded campus photo', source: await readImage(file) })))
          if (!root.contains(form)) return
          if (await albumSave(albumList.map(album => album.id === selectedAlbum.id ? { ...album, photos: [...album.photos, ...uploads] } : album))) routeTo('album-details')
        } catch {
          showMessage('Upload failed', 'The browser could not read one of the selected files.')
        } finally {
          submit.disabled = false
        }
        return
      }
    }
    render()
    if (message) showMessage(pageTitle(), message)
  }

  content.addEventListener('input', event => { if (event.target.matches('[data-record-search]')) filterRecords() })
  content.addEventListener('change', async event => {
    if (event.target.matches('[data-status-filter]')) filterRecords()
    if (event.target.matches('[data-session-date]')) {
      try {
        const date = event.target.value
        if (!date) return
        const result = await api('attendance?date=' + date, { signal })
        if (event.target.value !== date || !content.contains(event.target)) return
        attendanceDate = result.date
        attendanceRows = result.records
        render()
      } catch (error) {
        if (!signal.aborted) showMessage('Could not load attendance', error.message)
      }
    }
  })
  content.addEventListener('submit', event => {
    event.preventDefault()
    event.stopPropagation()
    if (saving) return
    saving = true
    const submit = event.target.querySelector('button[type="submit"], button:not([type])')
    if (submit) submit.disabled = true
    void saveForm(event.target).finally(() => {
      saving = false
      if (submit) submit.disabled = false
    })
  })

  content.addEventListener('click', async event => {
    const control = event.target.closest('[data-portal-action]')
    if (!control) return
    const action = control.dataset.portalAction
    const feedIndex = Number(control.closest('[data-feed]')?.dataset.feed)
    switch (action) {
      case 'record': {
        const index = Number(control.closest('[data-record]').dataset.record)
        return config.type === 'accounts' ? accountDialog(accounts[index]) : recordDialog(index)
      }
      case 'new-account': return accountDialog()
      case 'password': return passwordDialog()
      case 'mark-present':
        for (const select of content.querySelectorAll('[data-student] select')) select.value = 'Present'
        return
      case 'save-attendance': return saveAttendance(control)
      case 'new-record': return recordDialog()
      case 'export': return csvDownload(slug, tableColumns, shownRecords())
      case 'export-report': return csvDownload(slug, ['Student Campus ID', 'Module', 'Marks', 'Status'], read('grades', []))
      case 'read-all': return markNoticesRead(feedItems)
      case 'read-one': return markNoticesRead([feedItems[feedIndex]])
      case 'download-resource': {
        const item = feedItems[feedIndex]
        return download(item.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.txt', item.title + '\n\n' + item.description + '\n\n' + item.date, 'text/plain;charset=utf-8')
      }
      case 'new-feed':
        return editDialog(config.create || 'Add resource', input('title', 'Title') + input('description', 'Description', '', { area: true }), data => {
          const title = data.get('title').trim()
          const description = data.get('description').trim()
          return title && description && saveFeed([{ ...(config.notifications ? { id: crypto.randomUUID() } : {}), title, description, date: today(), status: 'Published' }, ...feedItems])
        })
      case 'open-album': {
        const id = control.closest('[data-album]').dataset.album
        if (role === 'admin') {
          const album = albumList.find(item => item.id === id)
          return showMessage(album.title, div(`<p>${esc(album.description)}</p>${media(albumPhotos(album)[0] ?? { cover: album.cover })}`))
        }
        return setAlbum(id)
      }
      case 'open-photo':
      case 'edit-photo':
        if (selectedAlbum) return setAlbum(selectedAlbum.id, action === 'open-photo' ? 'full-screen-photo-viewer' : 'edit-photo-details', Number(control.closest('[data-photo]').dataset.photo))
        break
      case 'previous-photo': return nextPhoto(-1)
      case 'next-photo': return nextPhoto(1)
      case 'play':
        if (slideTimer) {
          clearInterval(slideTimer)
          slideTimer = undefined
        } else {
          slideTimer = setInterval(() => nextPhoto(1), 3500)
        }
        return render()
      case 'delete-album':
        if (await albumSave(albumList.filter(album => album.id !== selectedAlbum.id))) routeTo('class-memories')
        break
      case 'previous-month':
      case 'next-month':
        month = new Date(month.getFullYear(), month.getMonth() + (action === 'next-month' ? 1 : -1), 1)
        return render()
      case 'new-event':
        return editDialog('New calendar event', input('title', 'Event title') + input('date', 'Date', '', { type: 'date' }), async data => {
          const next = [...events, { title: data.get('title').trim(), date: data.get('date') }]
          if (!next.at(-1).title || !await remember(eventsKey, next)) return false
          events = next
          const [year, monthNumber] = data.get('date').split('-').map(Number)
          month = new Date(year, monthNumber - 1, 1)
          return true
        })
      case 'backup': {
        try {
          const snapshot = await api('backup', { signal })
          return download('edutrack-portal-backup.json', JSON.stringify(snapshot, null, 2), 'application/json')
        } catch (error) {
          if (!signal.aborted) showMessage('Backup failed', error.message)
        }
        break
      }
    }
  })
  render()
  return () => clearInterval(slideTimer)
}
