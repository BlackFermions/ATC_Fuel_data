<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input     = json_decode(file_get_contents('php://input'), true);
$conductor = trim($input['conductor'] ?? '');

if (!$conductor) {
    echo json_encode(['success' => false, 'error' => 'Falta el conductor']);
    exit;
}

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_SOLICITUDES
     . "/items?expand=fields&\$top=200&\$orderby=id%20desc";

['data' => $data, 'status' => $status] = graphRequestAll($url);

if ($status !== 200) {
    echo json_encode(['success' => false, 'error' => 'Error al obtener solicitudes']);
    exit;
}

// ── Gastado y Devuelto EN VIVO (ver nota en solicitudes_list.php) ────────────
$urlKm = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
       . "/lists/" . LIST_KILOMETRAJE . "/items?expand=fields&\$top=200";
['data' => $kmData] = graphRequestAll($urlKm);

$gastadoPorSol  = [];
$devueltoPorSol = [];
foreach ($kmData['value'] ?? [] as $item) {
    $f        = $item['fields'];
    $solTitle = $f['ID_Solicitudes_combustible'] ?? '';
    if (!$solTitle) continue;
    $costo = floatval($f['Costo']            ?? 0);
    $dev   = floatval($f['Monto_devolucion'] ?? 0);
    if ($costo > 0) $gastadoPorSol[$solTitle]  = ($gastadoPorSol[$solTitle]  ?? 0) + $costo;
    if ($dev   > 0) $devueltoPorSol[$solTitle] = ($devueltoPorSol[$solTitle] ?? 0) + $dev;
}

$items = [];
foreach ($data['value'] ?? [] as $item) {
    $f = $item['fields'];
    if (trim(strip_tags($f['Conductor'] ?? '')) !== $conductor) continue;
    $title = $f['Title'] ?? '';
    $items[] = [
        'id'               => $item['id'],
        'Title'            => $title,
        'Monto'            => floatval($f['Monto']      ?? 0),
        'Placa'            => $f['Placa']               ?? '',
        'Conductor'        => trim(strip_tags($f['Conductor'] ?? '')),
        'Estado'           => $f['Estado']              ?? '',
        'Supervisor'       => $f['Supervisor']          ?? '',
        'Fecha_Solicitud'  => $f['FechaSolicitud']      ?? '',
        'Fecha_Depositado' => $f['FechaDepositado']     ?? '',
        'Gastado'          => round($gastadoPorSol[$title]  ?? 0, 2),
        'Devuelto'         => round($devueltoPorSol[$title] ?? 0, 2),
        'ObsRechazo'       => $f['ObsRechazo']          ?? '',
    ];
}

echo json_encode(['success' => true, 'solicitudes' => $items]);
