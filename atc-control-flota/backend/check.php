<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input      = json_decode(file_get_contents('php://input'), true);
$itemId     = $input['itemId']     ?? '';
$valor      = $input['valor']      ?? true;  // true = verificar, false = quitar check
$supervisor = trim($input['supervisor'] ?? ''); // nombre del supervisor

if (!$itemId) {
    echo json_encode(['success' => false, 'error' => 'Falta el ID del registro']);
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

$token    = $tokenData['access_token'];
$patchUrl = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
          . "/lists/" . LIST_KILOMETRAJE
          . "/items/$itemId/fields";

$ch = curl_init($patchUrl);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CUSTOMREQUEST  => 'PATCH',
    CURLOPT_POSTFIELDS     => json_encode([
        'Check'            => (bool)$valor,
        'Check_Supervisor' => $valor ? $supervisor : '',
    ]),
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token", "Content-Type: application/json"],
]);
$result = json_decode(curl_exec($ch), true);
$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($status === 200) {
    echo json_encode(['success' => true]);
} else {
    echo json_encode(['success' => false, 'error' => 'Error al actualizar', 'detalle' => $result]);
}
