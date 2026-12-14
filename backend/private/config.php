<?php
declare(strict_types=1);

$fromEnvironment = static function (string $key, string $fallback): string {
    $value = getenv($key);
    return $value === false ? $fallback : $value;
};

$settings = [
    'host' => $fromEnvironment('EDUTRACK_DB_HOST', '127.0.0.1'),
    'port' => $fromEnvironment('EDUTRACK_DB_PORT', '3306'),
    'database' => $fromEnvironment('EDUTRACK_DB_NAME', 'edutrack_final'),
    'username' => $fromEnvironment('EDUTRACK_DB_USER', 'root'),
    'password' => $fromEnvironment('EDUTRACK_DB_PASSWORD', ''),
];

$local = __DIR__ . '/config.local.php';
return is_file($local) ? array_replace($settings, require $local) : $settings;
