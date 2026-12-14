-- Select the new EduTrack database before importing.
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    campus_id VARCHAR(40) NOT NULL UNIQUE,
    email VARCHAR(160) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    department VARCHAR(100) NOT NULL DEFAULT '',
    role ENUM('student','lecturer','admin') NOT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    password_hash VARCHAR(255) NOT NULL,
    created_at BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    KEY sessions_expiry (expires_at),
    CONSTRAINT sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS portal_state (
    owner INT UNSIGNED NOT NULL,
    state_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    payload LONGTEXT NOT NULL CHECK (JSON_VALID(payload)),
    version INT UNSIGNED NOT NULL DEFAULT 1,
    PRIMARY KEY (owner, state_key)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS attendance (
    student_id INT UNSIGNED NOT NULL,
    lesson_date DATE NOT NULL,
    status ENUM('Present','Absent','Late','Excused') NOT NULL,
    note VARCHAR(500) NOT NULL DEFAULT '',
    recorded_by INT UNSIGNED NOT NULL,
    updated_at BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (student_id, lesson_date),
    CONSTRAINT attendance_student FOREIGN KEY (student_id) REFERENCES users(id),
    CONSTRAINT attendance_staff FOREIGN KEY (recorded_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS access_log (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    action VARCHAR(40) NOT NULL,
    occurred_at BIGINT UNSIGNED NOT NULL,
    CONSTRAINT access_log_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_limits (
    limit_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    window_start BIGINT UNSIGNED NOT NULL,
    attempts INT UNSIGNED NOT NULL,
    KEY limits_window (window_start)
) ENGINE=InnoDB;

INSERT INTO users(campus_id,email,name,department,role,password_hash,created_at) VALUES
('CCS-ADM-001','admin@edutrack.example','Campus Administrator','Campus Administration','admin','$2y$12$uquqNrbKGg3lc9XnoRK9.Ow2dPOg22uRDtHP24vXDOg7soDndtXVO',UNIX_TIMESTAMP())
ON DUPLICATE KEY UPDATE id=id;
