<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

$input  = json_decode(file_get_contents('php://input'), true);
$correo = trim($input['correo'] ?? '');
$pin    = trim($input['pin']    ?? '');
$modo   = trim($input['modo']   ?? 'conductor');

if (!$correo || !$pin) {
    echo json_encode(['success' => false, 'error' => 'Correo y PIN son requeridos']);
    exit;
}

// 1. Obtener token con client_credentials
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
    echo json_encode(['success' => false, 'error' => 'Error al autenticar con Microsoft']);
    exit;
}

$token = $tokenData['access_token'];

// 2. Elegir lista según el modo de acceso
$listId = ($modo === 'supervisor') ? LIST_SUPERVISORES : LIST_CONDUCTORES;

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID . "/lists/" . $listId . "/items?expand=fields";
$ch  = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token"],
]);
$data = json_decode(curl_exec($ch), true);
curl_close($ch);

// 3. Buscar usuario por correo y PIN (soporta columna "PIN" y "Pin")
$conductor = null;
foreach ($data['value'] ?? [] as $item) {
    $f        = $item['fields'];
    $pinLista = trim((string)($f['PIN'] ?? $f['Pin'] ?? ''));
    if (($f['Correo'] ?? '') === $correo && $pinLista === (string)$pin) {
        $conductor = $f;
        break;
    }
}

if ($conductor) {
    $cargo = strtolower(trim($conductor['Cargo'] ?? ''));
    if ($modo === 'supervisor' || $cargo === 'supervisor') {
        $conductor['esSupervisor'] = true;
    }
    echo json_encode(['success' => true, 'conductor' => $conductor]);
} else {
    echo json_encode(['success' => false, 'error' => 'Correo o PIN incorrectos']);
}
