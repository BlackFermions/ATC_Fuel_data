<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input     = json_decode(file_get_contents('php://input'), true);
$conductor = trim($input['conductor'] ?? '');
$placa     = trim($input['placa']     ?? '');
// Usar la fecha local del cliente para evitar desfase horario (servidor UTC vs Lima UTC-5)
$hoyRaw    = trim($input['hoy'] ?? '');
$hoy       = preg_match('/^\d{4}-\d{2}-\d{2}$/', $hoyRaw) ? $hoyRaw : date('Y-m-d');

if (!$conductor || !$placa) {
    echo json_encode(['success' => false, 'error' => 'Faltan datos']);
    exit;
}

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
    echo json_encode(['success' => false, 'error' => 'Error al autenticar']);
    exit;
}

$token = $tokenData['access_token'];

// Traer últimos 100 items y filtrar por conductor + fecha de hoy en el Title
$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_KILOMETRAJE
     . "/items?expand=fields&\$top=100&\$orderby=createdDateTime%20desc";

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token"],
]);
$data = json_decode(curl_exec($ch), true);
curl_close($ch);

$tieneInicio      = false;
$tieneCierre      = false;
$tieneCombustible = false;
$registro         = null;

// Title format: YYYY-MM-DD_PLACA_IDCONDUCTOR
$prefijo = $hoy . '_' . $placa . '_';

foreach ($data['value'] ?? [] as $item) {
    $f = $item['fields'];
    $titulo = trim($f['Title'] ?? '');
    if (!str_starts_with($titulo, $prefijo)) continue;

    if (isset($f['Km_inicio'])) $tieneInicio      = true;
    if (isset($f['Km_final']))  $tieneCierre      = true;
    if (isset($f['Galones']))   $tieneCombustible = true;

    // Guardar el registro completo (puede haber uno solo por día/placa/conductor)
    if (!$registro) {
        $registro = array_merge(['id' => $item['id']], $f);
    }
}

echo json_encode([
    'success'          => true,
    'tieneInicio'      => $tieneInicio,
    'tieneCierre'      => $tieneCierre,
    'tieneCombustible' => $tieneCombustible,
    'registro'         => $registro,
]);
