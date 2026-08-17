<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input       = json_decode(file_get_contents('php://input'), true);
$modo        = $input['modo']        ?? '';
$title       = $input['Title']       ?? '';
$conductor   = $input['Conductor']   ?? '';
$vehiculoId  = $input['Vehiculo_ID'] ?? '';
$vehiculoRef = trim($input['vehiculoRef'] ?? ''); // SharePoint ID del vehículo

if (!$modo || !$title || !$conductor) {
    echo json_encode(['success' => false, 'error' => 'Faltan campos requeridos']);
    exit;
}

$baseUrl = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
         . "/lists/" . LIST_KILOMETRAJE;
$ahora   = gmdate('Y-m-d\TH:i:s\Z');

// ── MODO INICIO ────────────────────────────────────────────────────────────────
if ($modo === 'inicio') {
    $fields = [
        'Title'            => $title,
        'Conductor'        => $conductor,
        'Vehiculo_ID'      => $vehiculoId,
        'Km_inicio'        => (int)($input['Km_inicio'] ?? 0),
        'Fecha_Hora'       => $ahora,
        'Check'            => 'No', // Columna de texto: Graph rechaza booleanos al crear (POST)
        'Check_Supervisor' => '',
    ];
    if (!empty($input['Proyecto'])) $fields['Proyecto'] = $input['Proyecto'];

    ['data' => $result, 'status' => $status] = graphRequest('POST', "$baseUrl/items", ['fields' => $fields]);

    if ($status === 201) {
        echo json_encode(['success' => true, 'itemId' => $result['id']]);
    } else {
        echo json_encode(['success' => false, 'error' => 'Error al crear registro', 'detalle' => $result]);
    }

// ── MODO CIERRE ────────────────────────────────────────────────────────────────
} elseif ($modo === 'cierre') {
    $itemId = $input['itemId'] ?? '';
    if (!$itemId) {
        echo json_encode(['success' => false, 'error' => 'Falta el ID del registro']);
        exit;
    }

    $kmFinal = (int)($input['Km_final'] ?? 0);
    $fields  = ['Km_final' => $kmFinal, 'Fecha_Hora' => $ahora];
    if (!empty($input['Observaciones'])) $fields['Observaciones'] = $input['Observaciones'];

    ['data' => $result, 'status' => $status] = graphRequest('PATCH', "$baseUrl/items/$itemId/fields", $fields);

    if ($status === 200) {
        // Actualizar Km_actual del vehículo con el km final registrado
        if ($vehiculoRef && $kmFinal > 0) {
            $urlVeh = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
                    . "/lists/" . LIST_VEHICULOS . "/items/$vehiculoRef/fields";
            graphRequest('PATCH', $urlVeh, ['Km_actual' => $kmFinal]);
        }
        echo json_encode(['success' => true, 'itemId' => $itemId]);
    } else {
        echo json_encode(['success' => false, 'error' => 'Error al actualizar km final', 'detalle' => $result]);
    }

// ── MODO COMBUSTIBLE ───────────────────────────────────────────────────────────
} elseif ($modo === 'combustible') {
    $kmRecarga       = (int)($input['Km_recarga']       ?? 0);
    $galones         = (float)($input['Galones']         ?? 0);
    $costoComb       = (float)($input['Costo']           ?? 0);
    $montoDevolucion = (float)($input['Monto_devolucion'] ?? 0);

    $hacerRecarga    = $galones > 0;
    $hacerDevolucion = $montoDevolucion > 0;

    // ── Presupuesto: una recarga solo se acepta si hay una solicitud
    //    Depositado con saldo para ESTE conductor + ESTE vehículo ──────────────
    $solVinculo = null;
    if ($hacerRecarga || $hacerDevolucion) {
        $chk = buscarSolicitudConSaldo($conductor, $vehiculoId);
        if ($chk['ok']) {
            $solVinculo = $chk['sol'];
            // El costo de la recarga no puede superar el saldo disponible
            // (0.005 = medio centavo, tolerancia para redondeo de floats).
            if ($hacerRecarga && $costoComb - $solVinculo['saldo'] > 0.005) {
                $msg = sprintf(
                    'El costo de esta recarga (S/ %.2f) supera tu saldo disponible (S/ %.2f) para este vehículo.',
                    $costoComb, $solVinculo['saldo']
                );
                echo json_encode(['success' => false, 'error' => $msg]);
                exit;
            }
        } elseif ($hacerRecarga) {
            $msg = $chk['motivo'] === 'sin_saldo'
                ? 'Tu presupuesto para este vehículo ya se agotó. Solicita más antes de registrar otra recarga.'
                : 'Aún no tienes presupuesto depositado para este vehículo. Solicita el presupuesto antes de registrar la recarga.';
            echo json_encode(['success' => false, 'error' => $msg]);
            exit;
        }
        // Si es solo devolución y no aparece solicitud con saldo, se guarda igual
        // sin vincular (caso raro: el frontend ya bloquea devolver sin saldo activo).
    }

    $fields = ['Recarga_Combustible' => true, 'Fecha_Hora' => $ahora];

    if ($hacerRecarga) {
        $fields['Km_recarga'] = $kmRecarga;
        $fields['Galones']    = $galones;
        $fields['Costo']      = $costoComb;
    }
    if ($hacerDevolucion) {
        $fields['Monto_devolucion'] = $montoDevolucion;
    }

    $itemId = $input['itemId'] ?? '';

    if ($itemId) {
        ['data' => $result, 'status' => $status] = graphRequest('PATCH', "$baseUrl/items/$itemId/fields", $fields);

        if ($status === 200) {
            if ($hacerRecarga && $vehiculoRef && $kmRecarga > 0) {
                $urlVeh = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
                        . "/lists/" . LIST_VEHICULOS . "/items/$vehiculoRef/fields";
                graphRequest('PATCH', $urlVeh, ['Km_actual' => $kmRecarga]);
            }
            if ($solVinculo)
                vincularYRecalcular($itemId, $solVinculo,
                    $hacerRecarga    ? $costoComb       : 0.0,
                    $hacerDevolucion ? $montoDevolucion : 0.0,
                    $hacerDevolucion);
            echo json_encode(['success' => true, 'itemId' => $itemId]);
        } else {
            echo json_encode(['success' => false, 'error' => 'Error al guardar combustible', 'detalle' => $result]);
        }
    } else {
        $fields['Title']            = $title;
        $fields['Conductor']        = $conductor;
        $fields['Vehiculo_ID']      = $vehiculoId;
        $fields['Check']            = 'No';
        $fields['Check_Supervisor'] = '';
        if (!empty($input['Proyecto'])) $fields['Proyecto'] = $input['Proyecto'];

        ['data' => $result, 'status' => $status] = graphRequest('POST', "$baseUrl/items", ['fields' => $fields]);

        if ($status === 201) {
            if ($hacerRecarga && $vehiculoRef && $kmRecarga > 0) {
                $urlVeh = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
                        . "/lists/" . LIST_VEHICULOS . "/items/$vehiculoRef/fields";
                graphRequest('PATCH', $urlVeh, ['Km_actual' => $kmRecarga]);
            }
            if ($solVinculo)
                vincularYRecalcular($result['id'], $solVinculo,
                    $hacerRecarga    ? $costoComb       : 0.0,
                    $hacerDevolucion ? $montoDevolucion : 0.0,
                    $hacerDevolucion);
            echo json_encode(['success' => true, 'itemId' => $result['id']]);
        } else {
            echo json_encode(['success' => false, 'error' => 'Error al crear registro de combustible', 'detalle' => $result]);
        }
    }

} else {
    echo json_encode(['success' => false, 'error' => 'Modo inválido']);
}

// ── Busca la solicitud Depositado con saldo para conductor + vehículo ─────────
//
// El presupuesto se consume por VEHÍCULO, no solo por conductor: si un
// conductor tiene una solicitud depositada para la placa A, una recarga de
// la placa B nunca debe tocar ese dinero. Por eso el filtro exige Conductor
// Y Placa (antes solo se filtraba por Conductor).
//
// Retorna:
//   ['ok' => true,  'sol' => ['id','title','monto','gastado','saldo','fecha']]
//   ['ok' => false, 'motivo' => 'sin_deposito' | 'sin_saldo']
function buscarSolicitudConSaldo(string $conductor, string $placa): array {
    $urlSols = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
             . "/lists/" . LIST_SOLICITUDES
             . "/items?expand=fields&\$top=200";
    ['data' => $solsData] = graphRequestAll($urlSols);

    $placaUp    = strtoupper(trim($placa));
    $candidatas = [];
    foreach ($solsData['value'] ?? [] as $item) {
        $f = $item['fields'];
        if (trim(strip_tags($f['Conductor'] ?? '')) !== $conductor)     continue;
        if (strtoupper(trim($f['Placa'] ?? '')) !== $placaUp)         continue;
        if (($f['Estado'] ?? '') !== 'Depositado')                    continue;
        $monto = floatval($f['Monto'] ?? 0);
        if ($monto <= 0) continue;
        $candidatas[] = [
            'id'    => $item['id'],
            'title' => $f['Title'] ?? '',
            'monto' => $monto,
            'fecha' => $f['FechaDepositado'] ?? ($f['FechaSolicitud'] ?? ''),
        ];
    }

    if (!$candidatas) return ['ok' => false, 'motivo' => 'sin_deposito'];

    // Gastado/Devuelto EN VIVO — nunca se confía en el campo "Gastado"
    // cacheado en la solicitud: si alguien corrige a mano el
    // ID_Solicitudes_combustible de un registro (reasignarlo a otra
    // solicitud), ese caché queda desactualizado y el bloqueo de saldo
    // dejaría de ser confiable si se leyera de ahí.
    $urlKm = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
           . "/lists/" . LIST_KILOMETRAJE
           . "/items?expand=fields&\$top=200";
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

    foreach ($candidatas as &$c) {
        $c['gastado']  = round($gastadoPorSol[$c['title']]  ?? 0, 2);
        $c['devuelto'] = round($devueltoPorSol[$c['title']] ?? 0, 2);
    }
    unset($c);

    // De las depositadas para este vehículo, solo las que aún tienen saldo
    $conSaldo = array_values(array_filter(
        $candidatas,
        fn($s) => ($s['monto'] - $s['gastado'] - $s['devuelto']) > 0.005
    ));
    if (!$conSaldo) return ['ok' => false, 'motivo' => 'sin_saldo'];

    // FIFO: se gasta primero el depósito más antiguo de ese vehículo
    usort($conSaldo, fn($a, $b) => strcmp($a['fecha'], $b['fecha']));
    $sol = $conSaldo[0];
    $sol['saldo'] = round($sol['monto'] - $sol['gastado'] - $sol['devuelto'], 2);
    return ['ok' => true, 'sol' => $sol];
}

// ── Vincula el registro a la solicitud ya resuelta y recalcula Gastado ────────
//
// $sol viene de buscarSolicitudConSaldo() — no se vuelve a buscar aquí, así
// se evita que una segunda búsqueda (tras el guardado) elija una solicitud
// distinta a la que ya se validó antes de aceptar la recarga.
//
// Flujo:
//   1. Vincula el registro actual a la solicitud (ID_Solicitudes_combustible).
//   2. Escanea TODOS los registros de kilometraje vinculados a esa solicitud
//      (paginado — antes solo se leía la primera página de 500) y suma
//      Costo (recargas) + Monto_devolucion (devoluciones).
//   3. Actualiza Gastado = suma de Costo. Cierra la solicitud si:
//        • totalCosto + totalDevuelto >= Monto  (se consumió/devolvió todo), o
//        • $forzarCierre = true (hay devolución explícita, conductor devuelve resto).
function vincularYRecalcular(
    string $registroItemId,
    array  $sol,
    float  $costoComb    = 0.0,
    float  $montoDev     = 0.0,
    bool   $forzarCierre = false
): void {
    if ($registroItemId && $sol['title']) {
        $urlReg = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
                . "/lists/" . LIST_KILOMETRAJE . "/items/$registroItemId/fields";
        graphRequest('PATCH', $urlReg, ['ID_Solicitudes_combustible' => $sol['title']]);
    }

    $urlKm = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
           . "/lists/" . LIST_KILOMETRAJE
           . "/items?expand=fields&\$top=200";
    ['data' => $kmData] = graphRequestAll($urlKm);

    $totalCosto    = 0.0;
    $totalDevuelto = 0.0;
    $hayDevolucion = $montoDev > 0;   // incluye el registro actual
    $currentFound  = false;

    foreach ($kmData['value'] ?? [] as $item) {
        $f = $item['fields'];
        if (($f['ID_Solicitudes_combustible'] ?? '') !== $sol['title']) continue;
        if ($item['id'] === $registroItemId) $currentFound = true;

        $totalCosto    += floatval($f['Costo']            ?? 0);
        $dev            = floatval($f['Monto_devolucion'] ?? 0);
        $totalDevuelto += $dev;
        if ($dev > 0) $hayDevolucion = true;
    }

    // Si el registro actual no apareció aún en SP (indexación eventual), sumarlo manualmente
    if (!$currentFound) {
        $totalCosto    += $costoComb;
        $totalDevuelto += $montoDev;
    }

    $totalContabilizado = round($totalCosto + $totalDevuelto, 2);

    $patch = ['Gastado' => round($totalCosto, 2)];
    if ($forzarCierre || $hayDevolucion || $totalContabilizado >= $sol['monto'] - 0.005) {
        $patch['Estado']      = 'Cerrado';
        $patch['FechaCierre'] = gmdate('Y-m-d\TH:i:s\Z');
    }

    $urlSolPatch = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
                 . "/lists/" . LIST_SOLICITUDES . "/items/{$sol['id']}/fields";
    graphRequest('PATCH', $urlSolPatch, $patch);
}
