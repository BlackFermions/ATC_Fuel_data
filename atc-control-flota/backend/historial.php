<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input      = json_decode(file_get_contents('php://input'), true);
$conductor  = trim($input['conductor']  ?? '');
$placa      = trim($input['placa']      ?? ''); // opcional
$supervisor = !empty($input['supervisor']); // modo supervisor: trae todos

if (!$supervisor && !$conductor) {
    echo json_encode(['success' => false, 'error' => 'Falta el conductor']);
    exit;
}

// Obtener token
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
    echo json_encode(['success' => false, 'error' => 'Error al autenticar']);
    exit;
}

$token = $tokenData['access_token'];

// Traer últimos 200 registros y filtrar por conductor en PHP
$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_KILOMETRAJE
     . "/items?expand=fields&\$top=200&\$orderby=createdDateTime%20desc";

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token"],
]);
$data = json_decode(curl_exec($ch), true);
curl_close($ch);

$registros = [];
foreach ($data['value'] ?? [] as $item) {
    $f = $item['fields'];
    // Filtro por conductor (salvo modo supervisor)
    if (!$supervisor && trim($f['Conductor'] ?? '') !== $conductor) continue;
    // Filtro opcional por placa
    if ($placa && trim($f['Vehiculo_ID'] ?? '') !== $placa) continue;
    $registros[] = array_merge(
        ['id' => $item['id'], 'createdDateTime' => $item['createdDateTime']],
        $f
    );
    if (count($registros) >= 200) break;
}

echo json_encode(['success' => true, 'registros' => $registros]);
