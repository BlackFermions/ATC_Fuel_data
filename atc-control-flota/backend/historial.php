<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input      = json_decode(file_get_contents('php://input'), true);
$conductor  = trim($input['conductor']  ?? '');
$placa      = trim($input['placa']      ?? '');
$supervisor = !empty($input['supervisor']);
$desde      = trim($input['desde']      ?? ''); // YYYY-MM-DD — filtra solo ese día

if (!$supervisor && !$conductor) {
    echo json_encode(['success' => false, 'error' => 'Falta el conductor']);
    exit;
}

// Si se pasa una fecha, filtrar por startswith(Title, 'YYYY-MM-DD') — muy rápido porque Title es PK
$filtroFecha = '';
if ($desde && preg_match('/^\d{4}-\d{2}-\d{2}$/', $desde)) {
    $desdeEsc    = str_replace("'", "''", $desde);
    $filtroFecha = "&\$filter=startswith(fields%2FTitle%2C'" . rawurlencode($desdeEsc) . "')";
}

// id desc → siempre devuelve los registros más recientes primero
$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_KILOMETRAJE
     . "/items?expand=fields&\$top=500&\$orderby=id%20desc" . $filtroFecha;

['data' => $data, 'status' => $status] = graphRequest('GET', $url);

if ($status !== 200) {
    echo json_encode(['success' => false, 'error' => 'Error al obtener registros']);
    exit;
}

$registros = [];
foreach ($data['value'] ?? [] as $item) {
    $f = $item['fields'];
    if (!$supervisor && trim(strip_tags($f['Conductor'] ?? '')) !== $conductor) continue;
    if ($placa      && trim($f['Vehiculo_ID'] ?? '') !== $placa)     continue;
    $f['Conductor'] = trim(strip_tags($f['Conductor'] ?? ''));
    $registros[] = array_merge(
        ['id' => $item['id'], 'createdDateTime' => $item['createdDateTime']],
        $f
    );
    if (count($registros) >= 500) break;
}

echo json_encode(['success' => true, 'registros' => $registros]);
