<?php
/**
 * retrolink.php — Empareja registros de combustible sin solicitud vinculada.
 *
 * Uso:
 *   GET /backend/retrolink.php          → dry-run, muestra qué se vincularía
 *   GET /backend/retrolink.php?confirm=1 → escribe los cambios y recalcula Gastado
 */
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

$confirm = ($_GET['confirm'] ?? '0') === '1';

// ── 1. Cargar todas las solicitudes (todas las páginas) ─────────────────────
$urlSols = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
         . "/lists/" . LIST_SOLICITUDES
         . "/items?expand=fields&\$top=200";
['data' => $solsData, 'status' => $stSols] = graphRequestAll($urlSols);
if ($stSols !== 200) {
    echo json_encode(['error' => 'No se pudo cargar solicitudes', 'status' => $stSols]);
    exit;
}

// Indexar por conductor+placa (el presupuesto es por vehículo, no solo por
// conductor — antes se indexaba solo por conductor y podía emparejar la
// recarga de un vehículo con el depósito de otro), ordenadas por fecha ASC
$claveCondPlaca = fn($cond, $placa) => $cond . '|' . strtoupper(trim($placa));

$solsPorConductorPlaca = [];
foreach ($solsData['value'] ?? [] as $item) {
    $f     = $item['fields'];
    $cond   = trim(strip_tags($f['Conductor'] ?? ''));
    $placa  = trim($f['Placa'] ?? '');
    $estado = $f['Estado'] ?? '';
    $monto  = floatval($f['Monto'] ?? 0);
    // Solo solicitudes que tuvieron dinero en manos del conductor
    if (!in_array($estado, ['Depositado', 'Cerrado'])) continue;
    // Solo usar FechaDepositado — si no tiene, el dinero nunca salió
    $fecha = $f['FechaDepositado'] ?? '';
    if (!$cond || !$placa || $monto <= 0 || !$fecha) continue;

    $clave = $claveCondPlaca($cond, $placa);
    $solsPorConductorPlaca[$clave][] = [
        'id'     => $item['id'],
        'title'  => $f['Title'] ?? '',
        'monto'  => $monto,
        'fecha'  => $fecha,
        'estado' => $f['Estado'] ?? '',
    ];
}
foreach ($solsPorConductorPlaca as &$sols) {
    usort($sols, fn($a, $b) => strcmp($a['fecha'], $b['fecha']));
}
unset($sols);

// ── 2. Cargar todos los registros de kilometraje (todas las páginas) ────────
$urlKm = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
       . "/lists/" . LIST_KILOMETRAJE
       . "/items?expand=fields&\$top=200";
['data' => $kmData, 'status' => $stKm] = graphRequestAll($urlKm);
if ($stKm !== 200) {
    echo json_encode(['error' => 'No se pudo cargar registros', 'status' => $stKm]);
    exit;
}

// ── 3. Emparejar registros sin ID_Solicitudes_combustible ───────────────────
$vinculados   = [];  // los que serán/fueron vinculados
$sinSolicitud = [];  // los que no encontraron solicitud

foreach ($kmData['value'] ?? [] as $item) {
    $f = $item['fields'];

    // Solo recargas de combustible (incluye devoluciones)
    if (!($f['Recarga_Combustible'] ?? false)) continue;

    // Ya tiene solicitud vinculada → saltar
    if (!empty($f['ID_Solicitudes_combustible'])) continue;

    $cond  = trim($f['Conductor'] ?? '');
    $placa = trim($f['Vehiculo_ID'] ?? '');
    $clave = $claveCondPlaca($cond, $placa);
    if (!$cond || !$placa || !isset($solsPorConductorPlaca[$clave])) {
        $sinSolicitud[] = [
            'registroId' => $item['id'],
            'conductor'  => $cond ?: '(vacío)',
            'placa'      => $placa ?: '(vacío)',
            'fecha'      => $f['Fecha_Hora'] ?? '',
            'razon'      => 'Sin solicitudes depositadas para este conductor + vehículo',
        ];
        continue;
    }

    $fechaReg = $f['Fecha_Hora'] ?? '';

    // Solicitud con FechaDepositado más reciente que sea <= fechaReg
    $solMatch = null;
    foreach ($solsPorConductorPlaca[$clave] as $sol) {
        if (strcmp($sol['fecha'], $fechaReg) <= 0) {
            $solMatch = $sol;
        }
    }

    if (!$solMatch) {
        $sinSolicitud[] = [
            'registroId' => $item['id'],
            'conductor'  => $cond,
            'placa'      => $placa,
            'fecha'      => $fechaReg,
            'razon'      => 'Registro anterior a cualquier solicitud depositada de ese vehículo',
        ];
        continue;
    }

    $vinculados[] = [
        'registroId' => $item['id'],
        'conductor'  => $cond,
        'fechaReg'   => $fechaReg,
        'solTitle'   => $solMatch['title'],
        'solId'      => $solMatch['id'],
        'costo'      => floatval($f['Costo'] ?? 0),
        'montoDev'   => floatval($f['Monto_devolucion'] ?? 0),
    ];

    if ($confirm) {
        $urlReg = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
                . "/lists/" . LIST_KILOMETRAJE . "/items/{$item['id']}/fields";
        graphRequest('PATCH', $urlReg, ['ID_Solicitudes_combustible' => $solMatch['title']]);
    }
}

// ── 4. Recalcular Gastado de solicitudes afectadas ───────────────────────────
$recalcs = [];

if ($confirm && !empty($vinculados)) {
    // Recargar lista (con nuevos vínculos ya escritos — puede haber lag de indexación)
    ['data' => $kmData2] = graphRequestAll($urlKm);

    $solsAfectadas = array_unique(array_column($vinculados, 'solTitle'));

    foreach ($solsAfectadas as $solTitle) {
        $totalCosto = 0.0;
        $totalDev   = 0.0;

        // Suma desde SharePoint
        foreach ($kmData2['value'] ?? [] as $item) {
            $f = $item['fields'];
            if (($f['ID_Solicitudes_combustible'] ?? '') !== $solTitle) continue;
            $totalCosto += floatval($f['Costo'] ?? 0);
            $totalDev   += floatval($f['Monto_devolucion'] ?? 0);
        }

        // Agregar registros recién vinculados que aún no aparecen en el rescan
        $idsEnRescan = array_column($kmData2['value'] ?? [], 'id');
        foreach ($vinculados as $v) {
            if ($v['solTitle'] !== $solTitle) continue;
            if (!in_array($v['registroId'], $idsEnRescan)) {
                $totalCosto += $v['costo'];
                $totalDev   += $v['montoDev'];
            }
        }

        // Buscar la solicitud y patchearla
        foreach ($solsData['value'] ?? [] as $solItem) {
            if (($solItem['fields']['Title'] ?? '') !== $solTitle) continue;
            $monto = floatval($solItem['fields']['Monto'] ?? 0);
            $totalContab = round($totalCosto + $totalDev, 2);

            $patch = ['Gastado' => round($totalCosto, 2)];
            if ($totalDev > 0 || $totalContab >= $monto - 0.005) {
                $patch['Estado']      = 'Cerrado';
                $patch['FechaCierre'] = gmdate('Y-m-d\TH:i:s\Z');
            }

            $urlSolPatch = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
                         . "/lists/" . LIST_SOLICITUDES . "/items/{$solItem['id']}/fields";
            ['status' => $pSt] = graphRequest('PATCH', $urlSolPatch, $patch);

            $recalcs[] = [
                'solTitle'    => $solTitle,
                'monto'       => $monto,
                'gastado'     => round($totalCosto, 2),
                'devuelto'    => round($totalDev, 2),
                'estadoPatch' => $patch['Estado'] ?? 'sin cambio de estado',
                'httpStatus'  => $pSt,
            ];
            break;
        }
    }
}

echo json_encode([
    'modo'         => $confirm ? 'ESCRITURA' : 'DRY-RUN (sin cambios)',
    'vinculados'   => count($vinculados),
    'sinSolicitud' => count($sinSolicitud),
    'detalle'      => $vinculados,
    'sinMatch'     => $sinSolicitud,
    'recalcs'      => $recalcs,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
