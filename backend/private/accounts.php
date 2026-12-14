<?php
declare(strict_types=1);

function passwordInput(string $password): string
{
    // Bcrypt accepts up to 72 bytes. Prehash to a fixed 64-byte string.
    return base64_encode(hash('sha384', $password, true));
}

function newPasswordHash(mixed $password): string
{
    expect(is_string($password) && strlen($password) >= 12 && strlen($password) <= 128,
        400, 'Use a password of 12 to 128 bytes.');
    return password_hash(passwordInput($password), PASSWORD_BCRYPT, ['cost' => 12]);
}

function verifiedPassword(string $password, ?string $stored): bool
{
    // An unknown account performs the same bcrypt work as a known account.
    $dummy = '$2y$12$vKTz5mmRgW0YSlOVO3tYvOD54A4xK/F7/aFY.O3SYFBCEOdMmknUm';
    return password_verify(passwordInput($password), $stored ?? $dummy) && $stored !== null;
}

function accountInput(stdClass $input): array
{
    $text = static fn(string $key): string => is_string($input->$key ?? null) ? trim($input->$key) : '';
    $campusId = strtoupper($text('campusId'));
    $email = strtolower($text('email'));
    $name = $text('name');
    $department = $text('department');
    $role = $text('role');
    expect((bool) preg_match('/^[A-Z0-9][A-Z0-9_-]{2,39}$/D', $campusId)
        && strlen($email) <= 160 && filter_var($email, FILTER_VALIDATE_EMAIL) !== false
        && $name !== '' && unicodeLength($name) <= 100 && unicodeLength($department) <= 100
        && in_array($role, ROLES, true), 400, 'Enter a valid campus ID, email, name, and role.');
    return [$campusId, $email, $name, $department, $role];
}

function rateLimit(PDO $db, string $key, int $quota): void
{
    $window = intdiv(time(), 900);
    $attempts = transaction($db, static function () use ($db, $key, $window): int {
        query($db, 'INSERT INTO login_limits(limit_key,window_start,attempts) VALUES(?,?,1)
            ON DUPLICATE KEY UPDATE attempts=IF(window_start=VALUES(window_start),attempts+1,1),
            window_start=VALUES(window_start)', [$key, $window]);
        return (int) row($db, 'SELECT attempts FROM login_limits WHERE limit_key=?', [$key])['attempts'];
    });
    expect($attempts <= $quota, 429, 'Too many attempts. Try again in 15 minutes.');
}

function signIn(PDO $db): never
{
    $body = readBody();
    $identifier = $body->identifier ?? null;
    $password = $body->password ?? null;
    expect(is_string($identifier) && trim($identifier) !== '' && strlen($identifier) <= 160
        && is_string($password) && $password !== '' && strlen($password) <= 128,
        400, 'Enter your campus ID or email and password.');
    $id = strtolower(trim($identifier));
    rateLimit($db, 'ip:' . hash('sha256', $_SERVER['REMOTE_ADDR'] ?? 'unknown'), 120);
    $user = row($db, 'SELECT * FROM users WHERE email=? OR campus_id=?', [$id, $id]);
    $limitKey = 'account:' . hash('sha256', strtolower($user['campus_id'] ?? $id));
    rateLimit($db, $limitKey, 12);

    $valid = verifiedPassword($password, $user['password_hash'] ?? null);
    expect($valid && (bool) ($user['active'] ?? false) && $user['role'] === ($body->role ?? null),
        401, 'The ID, password, or selected role is incorrect.');

    $token = bin2hex(random_bytes(32));
    $remember = ($body->remember ?? false) === true;
    $expires = time() + ($remember ? 604800 : 43200);
    $oldToken = safeSessionToken();
    transaction($db, static function () use ($db, $user, $token, $expires, $oldToken, $limitKey): void {
        $live = row($db, 'SELECT * FROM users WHERE id=? FOR UPDATE', [$user['id']]);
        expect($live !== null && (bool) $live['active'] && $live['role'] === $user['role']
            && hash_equals($live['password_hash'], $user['password_hash']), 401, 'Please sign in again.');
        if ($oldToken !== null) {
            query($db, 'DELETE FROM sessions WHERE token_hash=?', [hash('sha256', $oldToken)]);
        }
        query($db, 'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)',
            [hash('sha256', $token), $user['id'], $expires]);
        query($db, 'DELETE FROM login_limits WHERE limit_key=?', [$limitKey]);
        noteAction($db, (int) $user['id'], 'sign-in');
    });
    if (random_int(1, 20) === 1) {
        query($db, 'DELETE FROM sessions WHERE expires_at<=?', [time()]);
        query($db, 'DELETE FROM login_limits WHERE window_start<?', [intdiv(time(), 900) - 2]);
    }
    writeSessionCookie($token, $remember ? $expires : null);
    respond(['user' => publicUser($user)]);
}

function signOut(PDO $db): never
{
    readBody();
    $token = safeSessionToken();
    if ($token !== null) {
        query($db, 'DELETE FROM sessions WHERE token_hash=?', [hash('sha256', $token)]);
    }
    writeSessionCookie('', 1);
    respond(['ok' => true]);
}

function changeOwnPassword(PDO $db, array $user): never
{
    $body = readBody();
    $current = $body->currentPassword ?? null;
    expect(is_string($current) && strlen($current) <= 128, 400, 'Enter your current password.');
    rateLimit($db, 'password:' . $user['id'], 12);
    expect(verifiedPassword($current, $user['password_hash']), 400, 'The current password is incorrect.');
    $replacement = newPasswordHash($body->newPassword ?? null);
    transaction($db, static function () use ($db, $user, $replacement): void {
        $change = query($db, 'UPDATE users SET password_hash=? WHERE id=? AND password_hash=? AND active=1',
            [$replacement, $user['id'], $user['password_hash']]);
        expect($change->rowCount() === 1, 409, 'The account changed. Please sign in again.');
        query($db, 'DELETE FROM sessions WHERE user_id=?', [$user['id']]);
        noteAction($db, (int) $user['id'], 'password-change');
    });
    writeSessionCookie('', 1);
    respond(['ok' => true]);
}

function lockAdministrator(PDO $db, array $actor): void
{
    $current = row($db, 'SELECT * FROM users WHERE id=? FOR UPDATE', [$actor['id']]);
    expect($current !== null && (bool) $current['active'] && $current['role'] === 'admin'
        && hash_equals($current['password_hash'], $actor['password_hash']), 403, 'Administrator access is required.');
}

function accountsAPI(PDO $db, array $actor, string $method, ?int $id): never
{
    onlyAdmin($actor);
    if ($method === 'GET' && $id === null) {
        $users = query($db, 'SELECT * FROM users ORDER BY name')->fetchAll();
        respond(['users' => array_map('publicUser', $users)]);
    }
    expect(($method === 'POST' && $id === null) || ($method === 'PATCH' && $id !== null), 405, 'Method not allowed.');
    $body = readBody();
    $fields = accountInput($body);
    if ($method === 'POST') {
        $verifier = newPasswordHash($body->password ?? null);
        $result = transaction($db, static function () use ($db, $actor, $fields, $verifier): array {
            lockAdministrator($db, $actor);
            query($db, 'INSERT INTO users(campus_id,email,name,department,role,password_hash,created_at)
                VALUES(?,?,?,?,?,?,?)', [...$fields, $verifier, time()]);
            $id = (int) $db->lastInsertId();
            noteAction($db, (int) $actor['id'], 'account-created');
            return row($db, 'SELECT * FROM users WHERE id=?', [$id]);
        });
        respond(['user' => publicUser($result)], 201);
    }

    $active = $body->active ?? null;
    $password = $body->password ?? '';
    expect(is_bool($active) && is_string($password), 400, 'Choose a valid account status and password.');
    expect((int) $actor['id'] !== $id || ($fields[4] === 'admin' && $active && $password === ''),
        400, 'Keep your own administrator access active. To change your password, use Profile.');
    $verifier = $password === '' ? null : newPasswordHash($password);
    $result = transaction($db, static function () use ($db, $actor, $fields, $active, $verifier, $id): array {
        lockAdministrator($db, $actor);
        $previous = row($db, 'SELECT * FROM users WHERE id=? FOR UPDATE', [$id]);
        expect($previous !== null, 404, 'Account not found.');
        query($db, 'UPDATE users SET campus_id=?,email=?,name=?,department=?,role=?,active=?,password_hash=? WHERE id=?',
            [...$fields, (int) $active, $verifier ?? $previous['password_hash'], $id]);
        if ($verifier !== null || !$active || $fields[4] !== $previous['role']) {
            query($db, 'DELETE FROM sessions WHERE user_id=?', [$id]);
        }
        noteAction($db, (int) $actor['id'], 'account-edited');
        return row($db, 'SELECT * FROM users WHERE id=?', [$id]);
    });
    respond(['user' => publicUser($result)]);
}
