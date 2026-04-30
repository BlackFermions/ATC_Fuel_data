<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input    = json_decode(file_get_contents('php://input'), true);
$itemId   = $input['itemId']   ?? '';
$filename = preg_replace('/[^a-zA-Z0-9._-]/', '_', $input['filename'] ?? 'recibo.jpg');
$base64   = $input['base64']   ?? '';
$campo    = $input['campo']    ?? 'Recibo'; // columna destino en la lista

if (!$itemId || !$base64) {
    echo json_encode(['success' => false, 'error' => 'Faltan datos para subir el recibo']);
    exit;
}

// Detectar tipo de imagen y extensión
preg_match('/^data:(image\/\w+);base64,/', $base64, $matches);
$mimeType  = $matches[1] ?? 'image/jpeg';
$extension = match($mimeType) {
    'image/png'  => 'png',
    'image/gif'  => 'gif',
    'image/webp' => 'webp',
    default      => 'jpg',
};
// Forzar extensión correcta en filename
$filename = preg_replace('/\.(jpg|jpeg|png|gif|webp)$/i', ".$extension", $filename);

// Limpiar y decodificar base64
$base64clean = preg_replace('/^data:image\/\w+;base64,/', '', $base64);
$binary = base64_decode($base64clean);

if (!$binary) {
    echo json_encode(['success' => false, 'error' => 'Imagen inválida']);
    exit;
}

// ── Token Graph API ─────────────────────────────────────────────────────────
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
    echo json_encode(['success' => false, 'error' => 'Error al autenticar', 'detalle' => $tokenData]);
    exit;
}

$token = $tokenData['access_token'];

// ── Subcarpetas Mes_Año / Conductor / Placa ────────────────────────────────
$meses = ['','Enero','Febrero','Marzo','Abril','Mayo','Junio',
           'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
$mes       = $meses[(int)date('n')];
$anio      = date('Y');
$conductor  = preg_replace('/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ _-]/', '', $input['conductor'] ?? 'Sin_Conductor');
$placa      = preg_replace('/[^a-zA-Z0-9-]/', '', $input['placa'] ?? 'Sin_Placa');
$subcarpeta = match($campo) {
    'Km_inicial_Foto' => 'km_inicial',
    'Km_final_Foto'   => 'km_final',
    default           => 'recibo',
};
$carpeta = "Recibos/{$mes}_{$anio}/{$conductor}/{$placa}/{$subcarpeta}";

// ── Subir archivo a biblioteca de documentos via Graph API ─────────────────
// Se guarda en: SharePoint > Documents > Recibos > Abril_2026 > Conductor > Placa > {filename}
$rutaSegmentos = array_map('rawurlencode', explode('/', $carpeta));
$rutaCodificada = implode('/', $rutaSegmentos);
$uploadUrl = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
    . "/drive/root:/" . $rutaCodificada . "/" . rawurlencode($filename) . ":/content";

$ch = curl_init($uploadUrl);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CUSTOMREQUEST  => 'PUT',
    CURLOPT_POSTFIELDS     => $binary,
    CURLOPT_HTTPHEADER     => [
        "Authorization: Bearer $token",
        "Content-Type: $mimeType",
        "Content-Length: " . strlen($binary),
    ],
]);
$uploadResult = json_decode(curl_exec($ch), true);
$uploadStatus = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($uploadStatus !== 200 && $uploadStatus !== 201) {
    echo json_encode([
        'success'    => false,
        'error'      => 'Error al subir archivo a SharePoint',
        'status'     => $uploadStatus,
        'detalle'    => $uploadResult,
        'upload_url' => $uploadUrl,
        'carpeta'    => $carpeta,
    ]);
    exit;
}

$fileUrl = $uploadResult['webUrl'] ?? '';

// ── Guardar URL en columna Recibo (texto simple) via Graph API ─────────────
if ($fileUrl) {
    $patchUrl = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
        . "/lists/" . LIST_KILOMETRAJE
        . "/items/" . (int)$itemId . "/fields";

    $ch = curl_init($patchUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST  => 'PATCH',
        CURLOPT_POSTFIELDS     => json_encode([$campo => $fileUrl]),
        CURLOPT_HTTPHEADER     => [
            "Authorization: Bearer $token",
            "Content-Type: application/json",
        ],
    ]);
    curl_exec($ch);
    curl_close($ch);
}

echo json_encode(['success' => true, 'url' => $fileUrl]);
