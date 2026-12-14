<?php
declare(strict_types=1);

function classRoster(PDO $db, array $user): never
{
    onlyTeachingStaff($user);
    $records = query($db, "SELECT id,campus_id AS campusId,name,department FROM users WHERE role='student' AND active=1 ORDER BY name")->fetchAll();
    respond(['records' => $records]);
}

function attendanceForDay(PDO $db, string $date): array
{
    return query($db, "SELECT u.id,u.campus_id AS campusId,u.name,COALESCE(a.status,'') AS status,COALESCE(a.note,'') AS note
        FROM users u LEFT JOIN attendance a ON a.student_id=u.id AND a.lesson_date=?
        WHERE u.role='student' AND u.active=1 ORDER BY u.name", [$date])->fetchAll();
}

function attendanceAPI(PDO $db, array $user, string $method): never
{
    if ($method === 'GET') {
        if ($user['role'] === 'student') {
            $records = query($db, 'SELECT ? AS campusId,lesson_date AS date,status,note FROM attendance
                WHERE student_id=? ORDER BY lesson_date DESC LIMIT 250', [$user['campus_id'], $user['id']])->fetchAll();
            respond(['records' => $records]);
        }
        onlyTeachingStaff($user);
        $date = $_GET['date'] ?? gmdate('Y-m-d');
        expect(validDate($date), 400, 'Choose a valid session date.');
        respond(['date' => $date, 'records' => attendanceForDay($db, $date)]);
    }

    expect($method === 'PUT', 405, 'Method not allowed.');
    onlyTeachingStaff($user);
    $body = readBody(400000);
    $date = $body->date ?? null;
    $records = $body->records ?? null;
    expect(validDate($date) && is_array($records) && count($records) <= 1000, 400, 'Choose a valid date and attendance records.');
    $byStudent = [];
    foreach ($records as $record) {
        expect($record instanceof stdClass && is_int($record->id ?? null) && $record->id > 0
            && !isset($byStudent[$record->id]) && in_array($record->status ?? null, ['Present', 'Absent', 'Late', 'Excused'], true)
            && boundedString($record->note ?? null, 2000) && unicodeLength($record->note) <= 500,
            400, 'One or more attendance rows are invalid.');
        $byStudent[$record->id] = $record;
    }
    ksort($byStudent, SORT_NUMERIC);
    transaction($db, static function () use ($db, $user, $date, $byStudent): void {
        $staff = row($db, 'SELECT role,active FROM users WHERE id=? FOR UPDATE', [$user['id']]);
        expect($staff !== null && (bool) $staff['active'], 403, 'Teaching staff access is required.');
        onlyTeachingStaff($staff);
        if ($byStudent !== []) {
            $markers = implode(',', array_fill(0, count($byStudent), '?'));
            $valid = query($db, "SELECT id FROM users WHERE role='student' AND active=1 AND id IN ($markers) ORDER BY id FOR UPDATE",
                array_keys($byStudent))->fetchAll();
            expect(count($valid) === count($byStudent), 400, 'Attendance requires active student accounts.');
        }
        $save = $db->prepare('INSERT INTO attendance(student_id,lesson_date,status,note,recorded_by,updated_at) VALUES(?,?,?,?,?,?)
            ON DUPLICATE KEY UPDATE status=VALUES(status),note=VALUES(note),recorded_by=VALUES(recorded_by),updated_at=VALUES(updated_at)');
        foreach ($byStudent as $id => $record) {
            $save->execute([$id, $date, $record->status, trim($record->note), $user['id'], time()]);
        }
        noteAction($db, (int) $user['id'], 'attendance-saved');
    });
    respond(['date' => $date, 'records' => attendanceForDay($db, $date)]);
}

function accessLog(PDO $db, array $user): never
{
    onlyAdmin($user);
    $records = query($db, 'SELECT u.name,a.action,a.occurred_at FROM access_log a
        JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 250')->fetchAll();
    respond(['records' => array_map(static fn(array $record) => [
        'name' => $record['name'],
        'action' => $record['action'],
        'time' => gmdate('Y-m-d H:i:s', (int) $record['occurred_at']),
    ], $records)]);
}

function exportBackup(PDO $db, array $user): never
{
    onlyAdmin($user);
    $records = query($db, 'SELECT state_key,payload,version FROM portal_state WHERE owner=0 ORDER BY state_key')->fetchAll();
    $attendance = query($db, 'SELECT u.campus_id AS campusId,a.lesson_date AS date,a.status,a.note
        FROM attendance a JOIN users u ON u.id=a.student_id ORDER BY a.lesson_date')->fetchAll();
    respond([
        'exportedAt' => gmdate(DATE_ATOM),
        'portalRecords' => array_map(static fn(array $record) => [
            'key' => $record['state_key'], 'value' => json_decode($record['payload']), 'version' => (int) $record['version'],
        ], $records),
        'attendanceRecords' => $attendance,
    ]);
}
