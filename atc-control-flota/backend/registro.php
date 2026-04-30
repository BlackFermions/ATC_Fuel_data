<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input = json_decode(file_get_contents('php://input'), true);

$modo       = $input['modo']       ?? '';   // 'inicio' | 'cierre' | 'combustible'
$title      = $input['Title']      ?? '';
$conductor  = $input['Conductor']  ?? '';
$vehiculoId = $input['Vehiculo_ID'] ?? '';

if (!$modo || !$title || !$conductor) {
    echo json_encode(['success' => false, 'error' => 'Faltan campos requeridos']);
    exit;
}

// ── Token ──────────────────────────────────────────────────────────────────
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
    echo json_encode(['success' => false, 'error' => 'Error al autenticar con Microsoft']);
    exit;
}

$token   = $tokenData['access_token'];
$baseUrl = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID . "/lists/" . LIST_KILOMETRAJE;

// ── MODO INICIO ────────────────────────────────────────────────────────────
$ahora = gmdate('Y-m-d\TH:i:s\Z'); // UTC — formato requerido por Graph API

if ($modo === 'inicio') {
    $fields = [
        'Title'       => $title,
        'Conductor'   => $conductor,
        'Vehiculo_ID' => $vehiculoId,
        'Km_inicio'   => (int)($input['Km_inicio'] ?? 0),
        'Fecha_Hora'  => $ahora,
    ];
    if (!empty($input['Proyecto'])) {
        $fields['Proyecto'] = $input['Proyecto'];
    }

    $ch = curl_init("$baseUrl/items");
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => json_encode(['fields' => $fields]),
        CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token", "Content-Type: application/json"],
    ]);
    $result = json_decode(curl_exec($ch), true);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($status === 201) {
        echo json_encode(['success' => true, 'itemId' => $result['id']]);
    } else {
        echo json_encode(['success' => false, 'error' => 'Error al crear registro', 'detalle' => $result]);
    }

// ── MODO CIERRE (solo Km_final, sin combustible) ───────────────────────────
} elseif ($modo === 'cierre') {
    $itemId = $input['itemId'] ?? '';
    if (!$itemId) {
        echo json_encode(['success' => false, 'error' => 'Falta el ID del registro']);
        exit;
    }

    $fields = [
        'Km_final'   => (int)($input['Km_final'] ?? 0),
        'Fecha_Hora' => $ahora,
    ];
    if (!empty($input['Observaciones'])) {
        $fields['Observaciones'] = $input['Observaciones'];
    }

    $ch = curl_init("$baseUrl/items/$itemId/fields");
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST  => 'PATCH',
        CURLOPT_POSTFIELDS     => json_encode($fields),
        CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token", "Content-Type: application/json"],
    ]);
    $result = json_decode(curl_exec($ch), true);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($status === 200) {
        echo json_encode(['success' => true, 'itemId' => $itemId]);
    } else {
        echo json_encode(['success' => false, 'error' => 'Error al actualizar km final', 'detalle' => $result]);
    }

// ── MODO COMBUSTIBLE ───────────────────────────────────────────────────────
} elseif ($modo === 'combustible') {
    $fields = [
        'Recarga_Combustible' => true,
        'Km_recarga'          => (int)($input['Km_recarga'] ?? 0),
        'Galones'             => (float)($input['Galones']  ?? 0),
        'Costo'               => (float)($input['Costo']    ?? 0),
        'Fecha_Hora'          => $ahora,
    ];

    $itemId = $input['itemId'] ?? '';

    if ($itemId) {
        // Actualizar registro existente
        $ch = curl_init("$baseUrl/items/$itemId/fields");
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST  => 'PATCH',
            CURLOPT_POSTFIELDS     => json_encode($fields),
            CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token", "Content-Type: application/json"],
        ]);
        $result = json_decode(curl_exec($ch), true);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($status === 200) {
            echo json_encode(['success' => true, 'itemId' => $itemId]);
        } else {
            echo json_encode(['success' => false, 'error' => 'Error al guardar combustible', 'detalle' => $result]);
        }
    } else {
        // Crear nuevo registro solo con combustible
        $fields['Title']       = $title;
        $fields['Conductor']   = $conductor;
        $fields['Vehiculo_ID'] = $vehiculoId;
        if (!empty($input['Proyecto'])) {
            $fields['Proyecto'] = $input['Proyecto'];
        }

        $ch = curl_init("$baseUrl/items");
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => json_encode(['fields' => $fields]),
            CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token", "Content-Type: application/json"],
        ]);
        $result = json_decode(curl_exec($ch), true);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($status === 201) {
            echo json_encode(['success' => true, 'itemId' => $result['id']]);
        } else {
            echo json_encode(['success' => false, 'error' => 'Error al crear registro de combustible', 'detalle' => $result]);
        }
    }

} else {
    echo json_encode(['success' => false, 'error' => 'Modo inválido']);
}
