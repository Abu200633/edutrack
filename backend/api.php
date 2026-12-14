<?php
declare(strict_types=1);

require __DIR__ . '/private/common.php';
require __DIR__ . '/private/accounts.php';
require __DIR__ . '/private/state.php';
require __DIR__ . '/private/campus.php';

try {
    $route = $_GET['route'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    expect(is_string($route), 400, 'Invalid route.');
    if ($method !== 'GET') {
        guardOrigin();
    }
    $settings = require __DIR__ . '/private/config.php';
    $db = database($settings);
    if ($route === 'login' && $method === 'POST') {
        signIn($db);
    }

    $user = currentUser($db);
    if ($route === 'session' && $method === 'GET') {
        respond(['user' => $user === null ? null : publicUser($user)]);
    }
    expect($user !== null, 401, 'Please sign in.');

    if ($route === 'logout' && $method === 'POST') {
        signOut($db);
    }
    if ($route === 'password' && $method === 'POST') {
        changeOwnPassword($db, $user);
    }
    if ($route === 'state') {
        stateAPI($db, $user, $method);
    }
    if ($route === 'attendance') {
        attendanceAPI($db, $user, $method);
    }
    if ($route === 'class/roster' && $method === 'GET') {
        classRoster($db, $user);
    }
    if ($route === 'users') {
        accountsAPI($db, $user, $method, null);
    }
    if (preg_match('#^users/([1-9][0-9]{0,9})$#D', $route, $match)) {
        accountsAPI($db, $user, $method, (int) $match[1]);
    }
    if ($route === 'access-log' && $method === 'GET') {
        accessLog($db, $user);
    }
    if ($route === 'backup' && $method === 'GET') {
        exportBackup($db, $user);
    }
    respond(['error' => 'Endpoint not found.'], 404);
} catch (Throwable $error) {
    handleApiError($error);
}
