<?php

// Serves the login UI and the main application from a single local origin.
$authFrontendDir = realpath(__DIR__ . '/../authentification/frontend');
$requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$relativePath = ltrim(rawurldecode($requestPath), '/');

if (strpos($relativePath, '..') !== false) {
    http_response_code(403);
    return true;
}

// Auth pages and their JS modules live in authentification/frontend.
$isAuthAsset = in_array($relativePath, ['login.html', 'forgot-password.html', 'reset-password.html'], true)
    || strpos($relativePath, 'js/') === 0;

if ($isAuthAsset && $authFrontendDir) {
    $authFile = $authFrontendDir . DIRECTORY_SEPARATOR . $relativePath;

    if (is_file($authFile)) {
        $extension = strtolower(pathinfo($authFile, PATHINFO_EXTENSION));
        $mimeTypes = [
            'html' => 'text/html; charset=utf-8',
            'js' => 'text/javascript; charset=utf-8',
            'css' => 'text/css; charset=utf-8',
            'json' => 'application/json; charset=utf-8',
            'svg' => 'image/svg+xml',
            'png' => 'image/png',
            'jpg' => 'image/jpeg',
            'ico' => 'image/x-icon',
        ];

        header('Content-Type: ' . ($mimeTypes[$extension] ?? 'application/octet-stream'));
        readfile($authFile);
        return true;
    }

    http_response_code(404);
    echo 'Not Found';
    return true;
}

// Everything else is served directly from employee-management.
return false;
