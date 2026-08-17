<?php
/**
 * retrocierre.php — Asigna FechaCierre a solicitudes Cerradas que no la tienen.
 *
 * La fecha de cierre se infiere como la fecha del último registro de kilometraje
 * vinculado a esa solicitud (ID_Solicitudes_combustible = sol.Title).
 *
 * Uso:
 *   GET /api/retrocierre.php          → dry-run
 *   GET /api/retrocierre.php?confirm=1 → escribe los cambios
 */
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

$confirm = ($_GET['confirm'] ?? '0') === '1';

// ── 1. Solicitudes Cerradas sin FechaCierre ──────────────────────────────────
$urlSols = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
         . "/lists/" . LIST_SOLICITUDES
         . "/items?expand=fields&\$top=200";
['data' => $solsData, 'status' => $stSols] = graphRequestAll($urlSols);
if ($stSols !== 200) {
    echo json_encode(['error' => 'No se pudo cargar solicitudes', 'status' => $stSols]);
    exit;
}

$sinFechaCierre = [];
foreach ($solsData['value'] ?? [] as $item) {
    $f = $item['fields'];
    if (($f['Estado'] ?? '') !== 'Cerrado') continue;
    if (!empty($f['FechaCierre'])) continue;
    $title = $f['Title'] ?? '';
    if (!$title) continue;
    $sinFechaCierre[] = [
        'id'    => $item['id'],
        'title' => $title,
    ];
}

if (empty($sinFechaCierre)) {
    echo json_encode([
        'modo'    => $confirm ? 'ESCRITURA' : 'DRY-RUN (sin cambios)',
        'mensaje' => 'Todas las solicitudes Cerradas ya tienen FechaCierre.',
        'total'   => 0,
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    exit;
}

// ── 2. Cargar todos los registros de kilometraje ─────────────────────────────
$urlKm = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
       . "/lists/" . LIST_KILOMETRAJE
       . "/items?expand=fields&\$top=200";
['data' => $kmData, 'status' => $stKm] = graphRequestAll($urlKm);
if ($stKm !== 200) {
    echo json_encode(['error' => 'No se pudo cargar registros', 'status' => $stKm]);
    exit;
}

// Indexar registros por ID_Solicitudes_combustible → última fecha
$ultimaFechaPorSol = [];
foreach ($kmData['value'] ?? [] as $item) {
    $f     = $item['fields'];
    $solId = trim($f['ID_Solicitudes_combustible'] ?? '');
    if (!$solId) continue;
    $fecha = $f['Fecha_Hora'] ?? '';
    if (!$fecha) continue;
    if (!isset($ultimaFechaPorSol[$solId]) || strcmp($fecha, $ultimaFechaPorSol[$solId]) > 0) {
        $ultimaFechaPorSol[$solId] = $fecha;
    }
}

// ── 3. Asignar FechaCierre ───────────────────────────────────────────────────
$actualizados   = [];
$sinRegistros   = [];

foreach ($sinFechaCierre as $sol) {
    $fechaCierre = $ultimaFechaPorSol[$sol['title']] ?? null;

    if (!$fechaCierre) {
        $sinRegistros[] = ['solTitle' => $sol['title'], 'razon' => 'Sin registros vinculados'];
        continue;
    }

    $actualizados[] = [
        'solTitle'    => $sol['title'],
        'solId'       => $sol['id'],
        'fechaCierre' => $fechaCierre,
    ];

    if ($confirm) {
        $urlPatch = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
                  . "/lists/" . LIST_SOLICITUDES . "/items/{$sol['id']}/fields";
        ['status' => $pSt] = graphRequest('PATCH', $urlPatch, ['FechaCierre' => $fechaCierre]);
        $actualizados[count($actualizados) - 1]['httpStatus'] = $pSt;
    }
}

echo json_encode([
    'modo'          => $confirm ? 'ESCRITURA' : 'DRY-RUN (sin cambios)',
    'actualizados'  => count($actualizados),
    'sinRegistros'  => count($sinRegistros),
    'detalle'       => $actualizados,
    'sinMatch'      => $sinRegistros,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
