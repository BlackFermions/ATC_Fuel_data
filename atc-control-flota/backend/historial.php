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
$desde      = trim($input['desde']      ?? ''); // YYYY-MM-DD
$hasta      = trim($input['hasta']      ?? ''); // YYYY-MM-DD

if (!$supervisor && !$conductor) {
    echo json_encode(['success' => false, 'error' => 'Falta el conductor']);
    exit;
}

// Construir filtro de fecha para Graph API
// OData v4: los valores DateTimeOffset NO llevan comillas simples
$filtroUrl = '';
if ($desde && $hasta &&
    preg_match('/^\d{4}-\d{2}-\d{2}$/', $desde) &&
    preg_match('/^\d{4}-\d{2}-\d{2}$/', $hasta)) {
    // Rango: filtra por createdDateTime (campo del sistema, siempre indexado)
    $filter   = "createdDateTime ge {$desde}T00:00:00Z and createdDateTime le {$hasta}T23:59:59Z";
    $filtroUrl = '&$filter=' . rawurlencode($filter);
} elseif ($desde && preg_match('/^\d{4}-\d{2}-\d{2}$/', $desde)) {
    // Un solo día — startswith sobre el Title (YYYY-MM-DD_...)
    $filter   = "startswith(fields/Title,'" . str_replace("'", "''", $desde) . "')";
    $filtroUrl = '&$filter=' . rawurlencode($filter);
}

// Sin $orderby — SharePoint no garantiza ordenar por id en todos los casos.
// Ordenamos en PHP tras obtener los datos.
$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_KILOMETRAJE
     . "/items?expand=fields&\$top=2000" . $filtroUrl;

['data' => $data, 'status' => $status] = graphRequest('GET', $url);

if ($status !== 200) {
    $detalle = $data['error']['message'] ?? "HTTP $status";
    echo json_encode(['success' => false, 'error' => "Error al obtener registros: $detalle"]);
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
}

// Ordenar por Title desc (YYYY-MM-DD_... → más reciente primero)
usort($registros, fn($a, $b) => strcmp($b['Title'] ?? '', $a['Title'] ?? ''));

echo json_encode(['success' => true, 'registros' => $registros]);
