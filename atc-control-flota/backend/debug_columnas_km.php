<?php
// Devuelve los nombres internos de todas las columnas de LIST_KILOMETRAJE
require_once 'config.php';
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_KILOMETRAJE . "/columns";

['data' => $data, 'status' => $st] = graphRequest('GET', $url);

$cols = [];
foreach ($data['value'] ?? [] as $col) {
    $cols[] = [
        'nombre_interno' => $col['name']        ?? '',
        'nombre_ui'      => $col['displayName'] ?? '',
    ];
}

// Busca si hay algo parecido a "devolucion"
$relacionados = array_filter($cols, fn($c) =>
    stripos($c['nombre_interno'], 'dev') !== false ||
    stripos($c['nombre_ui'],      'dev') !== false
);

echo json_encode([
    'http'        => $st,
    'relacionados_devolucion' => array_values($relacionados),
    'todas'       => $cols,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
