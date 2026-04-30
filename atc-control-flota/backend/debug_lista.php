<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

// Token
$ch = curl_init("https://login.microsoftonline.com/" . TENANT_ID . "/oauth2/v2.0/token");
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => http_build_query([
        'grant_type'    => 'client_credentials',
        'client_id'     => CLIENT_ID,
        'client_secret' => CLIENT_SECRET,
        'scope'         => 'https://graph.microsoft.com/.default',
    ]),
]);
$tokenData = json_decode(curl_exec($ch), true);
curl_close($ch);

if (!isset($tokenData['access_token'])) {
    echo json_encode(['error' => 'Token fallido', 'detalle' => $tokenData]);
    exit;
}

$token = $tokenData['access_token'];

// Obtener columnas de la lista
$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID . "/lists/" . LIST_KILOMETRAJE . "/columns";
$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token"],
]);
$data = json_decode(curl_exec($ch), true);
curl_close($ch);

// Filtrar solo las relevantes
$columnas = [];
foreach ($data['value'] ?? [] as $col) {
    $columnas[] = [
        'nombre'    => $col['name'],
        'display'   => $col['displayName'],
        'requerida' => $col['required'] ?? false,
        'tipo'      => array_key_first(array_diff_key($col, array_flip([
            'id','name','displayName','description','required','indexed',
            'readOnly','hidden','columnGroup','enforceUniqueValues'
        ]))),
        'soloLectura' => $col['readOnly'] ?? false,
        'oculta'      => $col['hidden'] ?? false,
    ];
}

// Intentar crear item mínimo y capturar error exacto
$baseUrl = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID . "/lists/" . LIST_KILOMETRAJE;
$ch = curl_init("$baseUrl/items");
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => json_encode(['fields' => ['Title' => 'DEBUG_TEST_BORRAR']]),
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token", "Content-Type: application/json"],
]);
$testResult = json_decode(curl_exec($ch), true);
$testStatus = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

// Si se creó, borrarlo de inmediato
if ($testStatus === 201 && isset($testResult['id'])) {
    $chDel = curl_init("$baseUrl/items/{$testResult['id']}");
    curl_setopt_array($chDel, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST  => 'DELETE',
        CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token"],
    ]);
    curl_exec($chDel);
    curl_close($chDel);
}

echo json_encode([
    'columnas'    => $columnas,
    'test_create' => ['status' => $testStatus, 'respuesta' => $testResult],
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
