<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input    = json_decode(file_get_contents('php://input'), true);
$proyecto = trim($input['proyecto'] ?? '');

// ── Token ─────────────────────────────────────────────────────────────────────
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
    echo json_encode(['success' => false, 'error' => 'Error de autenticación']);
    exit;
}
$token = $tokenData['access_token'];

// ── Leer solicitudes ──────────────────────────────────────────────────────────
$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_SOLICITUDES
     . "/items?expand=fields&\$orderby=createdDateTime%20desc&\$top=100";

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token"],
]);
$data = json_decode(curl_exec($ch), true);
curl_close($ch);

$items = [];
foreach ($data['value'] ?? [] as $item) {
    $f = $item['fields'];
    $items[] = [
        'id'          => $item['id'],
        'Title'       => $f['Title']       ?? '',
        'Monto'       => $f['Monto']       ?? null,
        'Placa'       => $f['Placa']       ?? '',
        'Conductor'   => $f['Conductor']   ?? '',
        'Supervisor'  => $f['Supervisor']  ?? '',
        'Proyecto'    => $f['Proyecto']    ?? '',
        'Estado'      => $f['Estado']      ?? '',
        'Saldo'       => $f['Saldo']       ?? null,
        'ObsRechazo'  => $f['ObsRechazo']  ?? '',
    ];
}

echo json_encode(['success' => true, 'solicitudes' => $items]);
