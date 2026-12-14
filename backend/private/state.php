<?php
declare(strict_types=1);

function statePolicy(string $key, array $user): ?array
{
    $shared = [
        'albums' => ['type' => 'albums', 'writers' => ['lecturer']],
        'events' => ['type' => 'events', 'writers' => ['admin']],
        'announcements' => ['type' => 'feed', 'writers' => ['lecturer', 'admin']],
        'notifications' => ['type' => 'feed', 'writers' => ['admin']],
        'resources' => ['type' => 'feed', 'writers' => ['admin']],
        'timetable' => ['type' => 'table', 'writers' => ['admin']],
        'modules' => ['type' => 'table', 'writers' => ['admin'], 'publishedOnly' => true],
        'assignments' => ['type' => 'table', 'writers' => ['admin'], 'publishedOnly' => true],
        'exams' => ['type' => 'table', 'writers' => ['admin'], 'publishedOnly' => true],
        'grades' => ['type' => 'table', 'writers' => ['admin'], 'ownGrades' => true],
        'submissions' => ['type' => 'table', 'writers' => ['admin']],
    ];
    if ($key === 'submissions' && $user['role'] === 'student') return null;
    if (isset($shared[$key])) {
        return $shared[$key] + ['owner' => 0, 'writable' => in_array($user['role'], $shared[$key]['writers'], true)];
    }
    if ($key === 'notification-reads') return ['type' => 'noticeIds', 'owner' => $user['id'], 'writable' => true];
    if ($key === 'photo-selection') {
        return ['type' => 'selection', 'owner' => $user['id'], 'writable' => true];
    }
    $keys = [
        'student' => [
            'student-profile' => 'profile', 'settings' => 'settings', 'notifications' => 'feed',
        ],
        'lecturer' => [
            'lecturer-profile' => 'profile', 'lecturer-settings' => 'settings', 'notifications' => 'feed',
        ],
        'admin' => [
            'administrator-profile' => 'profile', 'class-settings' => 'settings',
            'system-settings' => 'settings', 'account-security' => 'settings',
            'notification-management' => 'feed', 'student-management' => 'table',
            'lecturer-management' => 'table', 'achievement-management' => 'table',
        ],
    ];

    $parts = explode('/', $key);
    if (count($parts) !== 2 || $parts[0] !== $user['role']) {
        return null;
    }
    $type = $keys[$parts[0]][$parts[1]] ?? null;
    return $type === null ? null : [
        'type' => $type, 'owner' => $type === 'table' ? 0 : $user['id'], 'writable' => true,
    ];
}

function boundedString(mixed $value, int $limit = 300): bool
{
    return is_string($value) && strlen($value) <= $limit;
}

function boundedList(mixed $value, int $limit, callable $accept): bool
{
    if (!is_array($value) || count($value) > $limit) {
        return false;
    }
    foreach ($value as $entry) {
        if (!$accept($entry)) {
            return false;
        }
    }
    return true;
}

function coverIndex(mixed $value): bool
{
    return is_int($value) && $value >= 0 && $value <= 3;
}

function validPhoto(mixed $item): bool
{
    if (coverIndex($item)) {
        return true;
    }
    if (!$item instanceof stdClass || !boundedString($item->title ?? null) || !boundedString($item->caption ?? null, 2000)) {
        return false;
    }
    if (coverIndex($item->cover ?? null)) {
        return true;
    }
    $source = $item->source ?? null;
    // Check the MIME and a single bounded base64 image without recursive regex repetition.
    if (!boundedString($source, 1400000)) {
        return false;
    }
    $parts = explode(',', $source, 2);
    return count($parts) === 2 && in_array($parts[0], ['data:image/jpeg;base64', 'data:image/png;base64', 'data:image/webp;base64'], true)
        && $parts[1] !== '' && base64_decode($parts[1], true) !== false;
}

function validState(string $type, mixed $data): bool
{
    return match ($type) {
        'profile' => $data instanceof stdClass && boundedString($data->name ?? null, 400)
            && trim($data->name) !== '' && boundedString($data->department ?? null, 400),
        'settings' => boundedList($data, 20, 'is_bool'),
        'selection' => $data instanceof stdClass && boundedString($data->album ?? null, 60)
            && is_int($data->index ?? null) && $data->index >= 0 && $data->index <= 100,
        'noticeIds' => boundedList($data, 300, static fn($id) => is_string($id) && preg_match('/^[0-9a-f-]{36}$/D', $id)),
        'feed' => boundedList($data, 300, static fn($item) => $item instanceof stdClass
            && boundedString($item->title ?? null) && boundedString($item->description ?? null, 3000)
            && boundedString($item->status ?? null, 40) && boundedString($item->date ?? null, 80)),
        'events' => boundedList($data, 300, static fn($item) => $item instanceof stdClass
            && boundedString($item->title ?? null) && validDate($item->date ?? null)),
        'table' => boundedList($data, 1000, static fn($item) => is_array($item) && count($item) === 4
            && boundedList($item, 4, static fn($value) => boundedString($value, 1000))),
        'albums' => boundedList($data, 50, static fn($album) => $album instanceof stdClass
            && boundedString($album->id ?? null, 60) && boundedString($album->title ?? null)
            && boundedString($album->description ?? null, 3000) && coverIndex($album->cover ?? null)
            && boundedList($album->photos ?? null, 100, 'validPhoto')),
        default => false,
    };
}

function stateAPI(PDO $db, array $user, string $method): never
{
    if ($method === 'GET') {
        $keys = $_GET['key'] ?? [];
        if (is_string($keys)) {
            $keys = [$keys];
        }
        expect(is_array($keys) && count($keys) <= 12, 400, 'Too many state keys.');
        $records = [];
        foreach ($keys as $key) {
            $policy = is_string($key) ? statePolicy($key, $user) : null;
            expect($policy !== null, 403, 'You do not have access to that data.');
            $entry = row($db, 'SELECT payload,version FROM portal_state WHERE owner=? AND state_key=?', [$policy['owner'], $key]);
            $value = $entry ? json_decode($entry['payload'], false, 32, JSON_THROW_ON_ERROR) : null;
            if (is_array($value) && $user['role'] === 'student') {
                if ($policy['publishedOnly'] ?? false) {
                    $value = array_values(array_filter($value,
                        static fn(array $item) => !in_array(strtolower($item[3]), ['draft', 'archived', 'disabled'], true)));
                }
                if ($policy['ownGrades'] ?? false) {
                    $value = array_values(array_filter($value,
                        static fn(array $item) => strcasecmp($item[0], $user['campus_id']) === 0 && strcasecmp($item[3], 'Published') === 0));
                }
            }
            $records[$key] = ['value' => $value, 'version' => (int) ($entry['version'] ?? 0)];
        }
        respond(['records' => (object) $records]);
    }

    expect($method === 'PUT', 405, 'Method not allowed.');
    $key = $_GET['key'] ?? '';
    $policy = is_string($key) ? statePolicy($key, $user) : null;
    expect($policy !== null && $policy['writable'], 403, 'You do not have permission to change that data.');
    $body = readBody($policy['type'] === 'albums' ? 12000000 : 850000);
    $value = $body->value ?? null;
    $version = $body->version ?? null;
    expect(is_int($version) && $version >= 0 && $version < 4294967295 && validState($policy['type'], $value), 400, 'The supplied data is invalid.');
    $payload = json_encode($value, JSON_THROW_ON_ERROR);
    if ($version === 0) {
        $result = query($db, 'INSERT INTO portal_state(owner,state_key,payload) VALUES(?,?,?)
            ON DUPLICATE KEY UPDATE version=version', [$policy['owner'], $key, $payload]);
    } else {
        $result = query($db, 'UPDATE portal_state SET payload=?,version=version+1 WHERE owner=? AND state_key=? AND version=?',
            [$payload, $policy['owner'], $key, $version]);
    }
    expect($result->rowCount() === 1, 409, 'Another session changed this data. Reload the page and try again.');
    respond(['version' => $version + 1]);
}
