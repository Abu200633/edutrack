# EduTrack 3.0

Final PHP and MySQL/MariaDB edition. A clean database starts with one Administrator. Use User Management to add actual Lecturer and Student accounts.

## XAMPP setup

1. Extract the `edutrack` folder into `C:\xampp\htdocs\`. Start Apache and MySQL.
2. In phpMyAdmin, create a new database named `edutrack_final` with collation `utf8mb4_unicode_ci`. Select that database and import `database/edutrack.sql`.
3. Open `http://localhost/edutrack/`. Select Administrator and sign in as `admin@edutrack.example` or `CCS-ADM-001`. The initial password accompanies the ZIP in the delivery message.
4. Open **Account Security → Change password**, then sign in using the new password. Use **User Management** to create Lecturer and Student accounts with unique campus IDs and passwords.

The installer uses a fresh database name so local development or demonstration records stay in their existing database. For a clean result, import into an empty database. Reimporting the SQL keeps any existing accounts and rows.

## Hosting

- Requirements are PHP 8.1 or newer with PDO MySQL, Apache with `.htaccess` overrides enabled, MySQL 8 or MariaDB, and HTTPS for a public installation.
- Upload the project folder contents together so `frontend/` and `backend/` are siblings on the same origin. The root `index.php` opens the frontend. The browser calls `backend/api.php` and `backend/screen.php` using relative URLs.
- Use your hosting control panel to create and select your database, then import `database/edutrack.sql`. Copy `backend/private/config.local.example.php` to `config.local.php` in the same directory. Set your host's database name, user, password and port there. The defaults target local XAMPP.
- Keep the private and database access rules from the ZIP. The private configuration and SQL directory must be blocked from direct HTTP access. If your host is configured by a server control panel, apply equivalent deny rules there (Apache `.htaccess` files are included).

## Project folders

| Folder | Contents |
| --- | --- |
| `frontend/` | Sign-in entry, Student/Lecturer/Admin screens, CSS, JS and self-hosted icons |
| `backend/` | PHP API entry, role checks, sessions, data storage and private configuration |
| `database/` | SQL schema and one initial administrator password hash |

Sessions, attendance, accounts, and campus records persist in MySQL. Attendance is campus-wide for teaching staff and scoped to each student when they sign in. Publish only data that should be visible to users in this campus instance.
