<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_SOLICITUDES
     . "/items?expand=fields&\$top=200";

['data' => $data, 'status' => $status] = graphRequestAll($url);

if ($status !== 200) {
    echo json_encode(['success' => false, 'error' => 'Error al obtener solicitudes']);
    exit;
}

// ── Gastado y Devuelto por solicitud — calculados EN VIVO ────────────────────
// El campo "Gastado" guardado en la solicitud es un caché que solo se
// actualiza cuando el conductor registra algo desde la app. Si alguien
// corrige a mano el campo ID_Solicitudes_combustible de un registro (p.ej.
// para reasignarlo a la solicitud correcta), ese caché queda desactualizado
// y nadie lo recalcula. Por eso aquí NUNCA se lee el "Gastado" guardado —
// se recalcula desde los registros de kilometraje cada vez, agrupando por
// el mismo campo (ID_Solicitudes_combustible) que se puede corregir a mano:
// la corrección se refleja de inmediato en el próximo refresh.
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
    $f     = $item['fields'];
    $title = $f['Title'] ?? '';
    $items[] = [
        'id'              => $item['id'],
        'Title'           => $title,
        'Monto'           => $f['Monto']           ?? null,
        'Placa'           => $f['Placa']           ?? '',
        'Conductor'       => trim(strip_tags($f['Conductor'] ?? '')),
        'Supervisor'      => $f['Supervisor']      ?? '',
        'Proyecto'        => $f['Proyecto']        ?? '',
        'Estado'          => $f['Estado']          ?? '',
        'Saldo'           => $f['Saldo']           ?? null,
        'Gastado'         => round($gastadoPorSol[$title]  ?? 0, 2),
        'Devuelto'        => round($devueltoPorSol[$title] ?? 0, 2),
        'ObsRechazo'      => $f['ObsRechazo']      ?? '',
        'Fecha_Solicitud'  => $f['FechaSolicitud']      ?? '',
        'Km_Inicio_Dia'    => $f['KmInicioD_x00ed_a']  ?? null,
        'Km_solicitud'     => $f['Km_solicitud']       ?? null,
        'Fecha_Depositado' => $f['FechaDepositado']    ?? '',
        'FechaCierre'      => $f['FechaCierre']        ?? '',
    ];
}

echo json_encode(['success' => true, 'solicitudes' => $items]);
