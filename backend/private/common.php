<?php
declare(strict_types=1);

final class ApiError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

const SESSION_COOKIE = 'edutrack_session';
const ROLES = ['student', 'lecturer', 'admin'];

function expect(bool $condition, int $status, string $message): void
{
    if (!$condition) {
        throw new ApiError($status, $message);
    }
}

function database(array $settings): PDO
{
    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        $settings['host'], $settings['port'], $settings['database']);
    try {
        return new PDO($dsn, $settings['username'], $settings['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (PDOException $error) {
        error_log('EduTrack database connection failed: ' . $error->getMessage());
        throw new ApiError(503, 'Database connection failed. Start MySQL, import database/edutrack.sql, and check the database settings.');
    }
}

function query(PDO $db, string $sql, array $values = []): PDOStatement
{
    $statement = $db->prepare($sql);
    $statement->execute($values);
    return $statement;
}

function row(PDO $db, string $sql, array $values = []): ?array
{
    $result = query($db, $sql, $values)->fetch();
    return $result === false ? null : $result;
}

function transaction(PDO $db, callable $callback): mixed
{
    $db->beginTransaction();
    try {
        $result = $callback();
        $db->commit();
        return $result;
    } catch (Throwable $error) {
        if ($db->inTransaction()) {
            $db->rollBack();
        }
        throw $error;
    }
}

function safeHeaders(): void
{
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
}

function respond(array $data, int $status = 200): never
{
    safeHeaders();
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function handleApiError(Throwable $error): never
{
    if ($error instanceof ApiError) {
        respond(['error' => $error->getMessage()], $error->status);
    }
    if ($error instanceof PDOException && ($error->errorInfo[1] ?? 0) === 1062) {
        respond(['error' => 'This campus ID or email already exists.'], 409);
    }
    error_log('EduTrack request failed: ' . $error->getMessage());
    respond(['error' => 'The server could not complete the request.'], 500);
}

function readBody(int $limit = 16384): stdClass
{
    $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '', 2)[0]));
    expect($type === 'application/json', 415, 'Send a JSON request.');
    expect((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) <= $limit, 413, 'The request is too large.');
    $raw = file_get_contents('php://input', false, null, 0, $limit + 1);
    expect(is_string($raw) && strlen($raw) <= $limit, 413, 'The request is too large.');
    try {
        $data = json_decode($raw, false, 32, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        throw new ApiError(400, 'Send valid JSON.');
    }
    expect($data instanceof stdClass, 400, 'Send a JSON object.');
    return $data;
}

function httpsRequest(): bool
{
    return isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== '' && $_SERVER['HTTPS'] !== 'off';
}

function guardOrigin(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '') {
        $host = strtolower($_SERVER['HTTP_HOST'] ?? '');
        $expected = (httpsRequest() ? 'https://' : 'http://') . $host;
        expect($origin === $expected, 403, 'This request must come from EduTrack.');
    }
    expect(($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') !== 'cross-site', 403, 'This request must come from EduTrack.');
}

function safeSessionToken(): ?string
{
    $token = $_COOKIE[SESSION_COOKIE] ?? null;
    return is_string($token) && preg_match('/^[a-f0-9]{64}$/D', $token) ? $token : null;
}

function writeSessionCookie(string $token, ?int $expires = null): void
{
    $path = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/api.php'));
    setcookie(SESSION_COOKIE, $token, [
        'expires' => $expires ?? 0,
        'path' => rtrim($path, '/') . '/',
        'secure' => httpsRequest(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function currentUser(PDO $db): ?array
{
    $token = safeSessionToken();
    if ($token === null) {
        return null;
    }
    return row($db, 'SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id
        WHERE s.token_hash=? AND s.expires_at>? AND u.active=1', [hash('sha256', $token), time()]);
}

function publicUser(array $user): array
{
    return [
        'id' => (int) $user['id'],
        'campusId' => $user['campus_id'],
        'email' => $user['email'],
        'name' => $user['name'],
        'department' => $user['department'],
        'role' => $user['role'],
        'active' => (bool) $user['active'],
    ];
}

function onlyAdmin(array $user): void
{
    expect($user['role'] === 'admin', 403, 'Administrator access is required.');
}

function onlyTeachingStaff(array $user): void
{
    expect(in_array($user['role'], ['lecturer', 'admin'], true), 403, 'Teaching staff access is required.');
}

function validDate(mixed $value): bool
{
    if (!is_string($value) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $value, $date)) {
        return false;
    }
    return (int) $date[1] >= 1000 && checkdate((int) $date[2], (int) $date[3], (int) $date[1]);
}

function noteAction(PDO $db, int $userId, string $action): void
{
    query($db, 'INSERT INTO access_log(user_id,action,occurred_at) VALUES(?,?,?)', [$userId, $action, time()]);
}

function unicodeLength(string $value): int
{
    return preg_match_all('/./us', $value) ?: 0;
}
