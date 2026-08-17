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

$prefijo    = $hoy . '_' . $placa . '_';
$prefijoEsc = str_replace("'", "''", $prefijo);
$filtro     = "startswith(fields/Title,'{$prefijoEsc}')";
$url        = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
            . "/lists/" . LIST_KILOMETRAJE
            . "/items?expand=fields&\$filter=" . rawurlencode($filtro);

['data' => $data, 'status' => $status] = graphRequest('GET', $url);

if ($status !== 200) {
    echo json_encode(['success' => false, 'error' => 'Error al consultar registros']);
    exit;
}

$tieneInicio      = false;
$tieneCierre      = false;
$tieneCombustible = false;
$registro         = null;

foreach ($data['value'] ?? [] as $item) {
    $f = $item['fields'];

    // Solo contar registros del conductor logueado
    if (trim(strip_tags($f['Conductor'] ?? '')) !== $conductor) continue;

    if (isset($f['Km_inicio'])) $tieneInicio      = true;
    if (isset($f['Km_final']))  $tieneCierre      = true;
    if (isset($f['Galones']))   $tieneCombustible = true;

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
