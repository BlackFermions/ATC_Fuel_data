<?php
// Devuelve los nombres internos de todas las columnas de LIST_SOLICITUDES
require_once 'config.php';
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_SOLICITUDES . "/columns";

['data' => $data, 'status' => $st] = graphRequest('GET', $url);

$cols = [];
foreach ($data['value'] ?? [] as $col) {
    $cols[] = [
        'nombre_interno' => $col['name']        ?? '',
        'nombre_ui'      => $col['displayName'] ?? '',
    ];
}

echo json_encode(['http' => $st, 'columnas' => $cols], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
