<?php
require_once 'config.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$webUrl = trim($_GET['url'] ?? '');

if (!$webUrl) {
    http_response_code(400);
    echo 'Falta el parámetro url';
    exit;
}

// Solo URLs del propio tenant (evita SSRF)
if (!str_starts_with($webUrl, 'https://atcmovil.sharepoint.com/')) {
    http_response_code(403);
    echo 'URL no permitida';
    exit;
}

// Decodificar URL completa para trabajar con paths limpios
$decodedUrl = urldecode($webUrl);

// Todos los archivos se suben a la carpeta "Recibos/" en la raíz del drive.
// webUrl incluye el nombre de la biblioteca antes del path:
//   https://...sharepoint.com/sites/tecnologia/{Biblioteca}/Recibos/mes/conductor/placa/tipo/archivo.jpg
// Graph API espera el path desde la raíz del drive: Recibos/mes/...
$pos = strpos($decodedUrl, '/Recibos/');
if ($pos === false) {
    http_response_code(400);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'URL no reconocida', 'url' => $decodedUrl]);
    exit;
}
// Path relativo al drive root: "Recibos/mes_año/conductor/placa/tipo/archivo.jpg"
$graphRelPath = substr($decodedUrl, $pos + 1);

// Re-codificar cada segmento del path individualmente
$encodedPath = implode('/', array_map('rawurlencode', explode('/', $graphRelPath)));

$token  = getAccessToken();
$apiUrl = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
        . "/drive/root:/{$encodedPath}:/content";

$ch = curl_init($apiUrl);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_MAXREDIRS      => 5,
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token"],
    CURLOPT_TIMEOUT        => 20,
]);
$binary      = curl_exec($ch);
$status      = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE) ?: 'image/jpeg';
curl_close($ch);

if ($status !== 200 || !$binary) {
    http_response_code(404);
    header('Content-Type: application/json');
    echo json_encode([
        'error'   => 'Imagen no encontrada',
        'status'  => $status,
        'path'    => $graphRelPath,
        'api_url' => $apiUrl,
    ]);
    exit;
}

header('Content-Type: ' . $contentType);
header('Cache-Control: private, max-age=3600');
echo $binary;
