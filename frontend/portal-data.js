const table = (columns, create) => ({ type: 'table', columns, create })
const calendar = creation => ({ type: 'calendar', creation })
const library = creation => ({ type: 'library', creation })
const timetable = creation => ({ type: 'timetable', creation })
const settings = (fields = []) => ({ type: 'settings', fields })
const announcements = create => ({ type: 'feed', create })
const notifications = { type: 'feed', notifications: true }
const profile = { type: 'profile' }
const reports = { type: 'reports' }

const modules = ['Module', 'Code', 'Lecturer', 'Status']
const assignments = ['Assignment', 'Module', 'Deadline', 'Status']
const submissions = ['Student', 'Assignment', 'Received', 'Status']
const exams = ['Examination', 'Date', 'Venue', 'Status']
const grades = ['Student Campus ID', 'Module', 'Marks', 'Status']

const students = {
  'student-dashboard': { type: 'dashboard' },
  'my-subjects': table(modules),
  attendance: { type: 'attendance' },
  assignments: table(assignments),
  'digital-library': library(false),
  'class-timetable': timetable(false),
  'marks-and-results': table(grades),
  'student-profile': profile,
  'smart-calendar': calendar(false),
  announcements: announcements(),
  settings: settings([['Assignment reminders', true], ['Weekly summary', false]]),
  examinations: table(exams),
  notifications,
}

const lecturers = {
  'my-students': { type: 'roster' },
  'my-subjects': table(modules),
  attendance: { type: 'attendance' },
  assignments: table(assignments),
  'student-submissions': table(submissions),
  'digital-library': library(false),
  'teaching-timetable': timetable(false),
  examinations: table(exams),
  'smart-calendar': calendar(false),
  'marks-and-results': table(grades),
  announcements: announcements('New announcement'),
  notifications,
  'lecturer-profile': profile,
  'lecturer-settings': settings([['Submission reminders', true], ['Weekly teaching summary', false]]),
  'academic-reports': reports,
}

const admins = {
  'admin-dashboard': { type: 'dashboard' },
  'user-management': { type: 'accounts' },
  'student-management': { type: 'accounts', accountKind: 'student' },
  'lecturer-management': { type: 'accounts', accountKind: 'lecturer' },
  'module-management': table(modules, 'Add module'),
  'attendance-management': { type: 'attendance' },
  'assignment-management': table(assignments, 'Create assignment'),
  'submission-management': table(submissions, 'Record submission'),
  'digital-library': library(true),
  'timetable-management': timetable(true),
  'smart-calendar': calendar(true),
  'examination-management': table(exams, 'Schedule exam'),
  'marks-and-results': table(grades, 'Record marks'),
  'achievement-management': table(['Award', 'Recipient', 'Date', 'Status'], 'Add achievement'),
  'announcement-management': announcements('New announcement'),
  'notification-management': { ...notifications, create: 'New notification' },
  'reports-and-analytics': reports,
  'activity-logs': { type: 'log' },
  'login-history': { type: 'log' },
  'database-backup': { type: 'backup' },
  'class-settings': settings([['Show class announcements', true], ['Enable attendance reminders', true]]),
  'system-settings': settings([['Show campus notices', true], ['Enable maintenance banner', false]]),
  'administrator-profile': profile,
  'account-security': { type: 'security' },
  'logout-confirmation': { type: 'logout' },
}
const galleryRoutes = {
  'class-memories': 'gallery',
  'create-new-album': 'album-editor',
  'edit-album': 'album-editor',
  'album-details': 'album',
  'upload-photos': 'photo-upload',
  'manage-my-photos': 'photo-list',
  'edit-photo-details': 'photo-editor',
  'full-screen-photo-viewer': 'viewer',
  'slideshow-mode': 'slideshow',
  'class-memories-slideshow': 'slideshow',
  'my-uploads-and-drafts': 'drafts',
  'confirmation-and-feedback-modals': 'confirmation',
}
const roleConfigurations = { admin: admins, student: students, lecturer: lecturers }
export function screenConfig(path) {
  const [role, slug] = path.split('/')
  return roleConfigurations[role]?.[slug] ?? (galleryRoutes[slug] ? { type: galleryRoutes[slug] } : null)
}
