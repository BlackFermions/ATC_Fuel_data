<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_KILOMETRAJE
     . "/items?expand=fields&\$top=500&\$orderby=id%20asc";

// conductor => { km: [], galones: [], costo: [] }
// vehicle   => { km: [], galones: [], costo: [] }
$acc    = [];
$accVeh = [];
$pages  = 0;

do {
    ['data' => $data, 'status' => $status] = graphRequest('GET', $url);

    if ($status !== 200) {
        echo json_encode(['success' => false, 'error' => 'Error Graph API: ' . $status]);
        exit;
    }

    foreach ($data['value'] ?? [] as $item) {
        $f         = $item['fields'];
        $conductor = trim(strip_tags($f['Conductor'] ?? ''));
        if (!$conductor) continue;

        // Obtener placa desde Vehiculo_ID o desde Title (YYYY-MM-DD_PLACA_DNI)
        $vehId    = strtoupper(trim($f['Vehiculo_ID'] ?? ''));
        if (!$vehId) {
            $parts = explode('_', $f['Title'] ?? '');
            $vehId = strtoupper(trim($parts[1] ?? ''));
        }

        if (!isset($acc[$conductor])) {
            $acc[$conductor] = ['km' => [], 'galones' => [], 'costo' => []];
        }
        if ($vehId && !isset($accVeh[$vehId])) {
            $accVeh[$vehId] = ['km' => [], 'galones' => [], 'costo' => []];
        }

        // ── Km diario recorrido ────────────────────────────────────────────
        $inicio = floatval($f['Km_inicio'] ?? 0);
        $final  = floatval($f['Km_final']  ?? 0);
        if ($inicio > 0 && $final > 0) {
            $km = $final - $inicio;
            if ($km > 0 && $km <= 450) {
                $acc[$conductor]['km'][] = $km;
                if ($vehId) $accVeh[$vehId]['km'][] = $km;
            }
        }

        // ── Recarga de combustible ─────────────────────────────────────────
        if (!empty($f['Recarga_Combustible'])) {
            $gal  = floatval($f['Galones'] ?? 0);
            $cost = floatval($f['Costo']   ?? 0);
            if ($gal > 0) {
                $acc[$conductor]['galones'][] = $gal;
                $acc[$conductor]['costo'][]   = $cost;
                if ($vehId) {
                    $accVeh[$vehId]['galones'][] = $gal;
                    $accVeh[$vehId]['costo'][]   = $cost;
                }
            }
        }
    }

    $url = $data['@odata.nextLink'] ?? null;
    $pages++;

} while ($url && $pages < 40);

// Función auxiliar: prom + stdDev de un array (mínimo $minN muestras)
function calcStats(array $vals, int $minN = 3, float $minStdDev = 0): ?array {
    $n = count($vals);
    if ($n < $minN) return null;
    $prom     = array_sum($vals) / $n;
    $variance = array_sum(array_map(fn($v) => ($v - $prom) ** 2, $vals)) / $n;
    $stdDev   = sqrt($variance);
    return [
        'prom'   => round($prom, 2),
        'stdDev' => round(max($stdDev, $minStdDev), 2),
        'n'      => $n,
    ];
}

$stats = [];
foreach ($acc as $conductor => $data) {
    $kmStats  = calcStats($data['km'],     3, 5);
    $galStats = calcStats($data['galones'], 3, 0.5);
    $cosStats = calcStats($data['costo'],   3, 1.0);
    if (!$kmStats && !$galStats) continue;
    $stats[$conductor] = [];
    if ($kmStats)  $stats[$conductor]['km']      = $kmStats;
    if ($galStats) $stats[$conductor]['galones']  = $galStats;
    if ($cosStats) $stats[$conductor]['costo']    = $cosStats;
}

$statsByVeh = [];
foreach ($accVeh as $veh => $data) {
    $kmStats  = calcStats($data['km'],     3, 5);
    $galStats = calcStats($data['galones'], 3, 0.5);
    $cosStats = calcStats($data['costo'],   3, 1.0);
    if (!$kmStats && !$galStats) continue;
    $statsByVeh[$veh] = [];
    if ($kmStats)  $statsByVeh[$veh]['km']      = $kmStats;
    if ($galStats) $statsByVeh[$veh]['galones']  = $galStats;
    if ($cosStats) $statsByVeh[$veh]['costo']    = $cosStats;
}

echo json_encode(['success' => true, 'stats' => $stats, 'statsByVeh' => $statsByVeh, 'pages' => $pages]);
