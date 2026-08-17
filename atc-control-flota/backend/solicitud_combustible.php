<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input      = json_decode(file_get_contents('php://input'), true);
$accion     = trim($input['accion']      ?? 'crear');
$monto      = floatval($input['monto']   ?? 0);
$placa      = trim($input['placa']       ?? '');
$conductor  = trim($input['conductor']   ?? '');
$idConductor= trim($input['idConductor'] ?? '');
$proyecto   = trim($input['proyecto']    ?? '');
$kmInicio      = isset($input['kmInicio'])     && is_numeric($input['kmInicio'])     ? intval($input['kmInicio'])     : null;
$kmSolicitud   = isset($input['kmSolicitud'])  && is_numeric($input['kmSolicitud'])  ? intval($input['kmSolicitud'])  : null;
$fecha         = preg_match('/^\d{4}-\d{2}-\d{2}$/', $input['fecha'] ?? '') ? $input['fecha'] : date('Y-m-d');

if (!$monto || !$placa || !$conductor) {
    echo json_encode(['success' => false, 'error' => 'Datos incompletos']);
    exit;
}

// ── Token Graph ───────────────────────────────────────────────────────────────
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

// ── Crear solicitud (P-record) ────────────────────────────────────────────────
$fechaCompacta = str_replace('-', '', $fecha);
$idRef         = $idConductor ?: strtoupper(substr(preg_replace('/\s+/', '', $conductor), 0, 6));
$title         = "P-{$placa}-{$idRef}-{$fechaCompacta}";

$url  = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID . "/lists/" . LIST_SOLICITUDES . "/items";
$fields = [
    'Title'           => $title,
    'Monto'           => $monto,
    'Placa'           => $placa,
    'Conductor'       => $conductor,
    'Estado'          => 'En espera',
    'FechaSolicitud'      => $fecha,
];
if ($proyecto)              $fields['Proyecto']           = $proyecto;
if ($kmInicio !== null)     $fields['KmInicioD_x00ed_a']  = $kmInicio;
if ($kmSolicitud !== null)  $fields['Km_solicitud']        = $kmSolicitud;
$body = json_encode(['fields' => $fields]);

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => $body,
    CURLOPT_HTTPHEADER     => [
        "Authorization: Bearer $token",
        "Content-Type: application/json",
    ],
]);
$result = json_decode(curl_exec($ch), true);
$http   = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($http >= 200 && $http < 300) {
    echo json_encode(['success' => true, 'title' => $title, 'id' => $result['id'] ?? null]);
} else {
    echo json_encode(['success' => false, 'error' => $result['error']['message'] ?? 'Error al crear solicitud']);
}
