<?php
declare(strict_types=1);

require __DIR__ . '/private/common.php';

try {
    expect(($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET', 405, 'Method not allowed.');
    $file = $_GET['file'] ?? '';
    expect(is_string($file) && (bool) preg_match('/^\d+-\d+\.html$/D', $file), 404, 'Screen not found.');
    $routes = json_decode(file_get_contents(__DIR__ . '/../frontend/screens/routes.json'), true, 32, JSON_THROW_ON_ERROR);
    $screen = null;
    foreach ($routes as $route) {
        if ($route['html'] === 'screens/' . $file) {
            $screen = $route;
            break;
        }
    }
    expect($screen !== null, 404, 'Screen not found.');
    if ($screen['role']) {
        $user = currentUser(database(require __DIR__ . '/private/config.php'));
        expect($user !== null, 401, 'Please sign in.');
        expect($user['role'] === $screen['role'], 403, 'This page belongs to a different role.');
    }
    safeHeaders();
    header('Content-Type: text/html; charset=utf-8');
    readfile(__DIR__ . '/private/views/' . $file);
} catch (Throwable $error) {
    handleApiError($error);
}
