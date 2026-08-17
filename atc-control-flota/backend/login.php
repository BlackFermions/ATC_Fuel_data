<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input  = json_decode(file_get_contents('php://input'), true);
$correo = trim($input['correo'] ?? '');
$pin    = trim($input['pin']    ?? '');
$modo   = trim($input['modo']   ?? 'conductor');

if (!$correo || !$pin) {
    echo json_encode(['success' => false, 'error' => 'Correo y PIN son requeridos']);
    exit;
}

$listId = ($modo === 'supervisor') ? LIST_SUPERVISORES : LIST_CONDUCTORES;
$url    = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
        . "/lists/$listId/items?expand=fields";

['data' => $data, 'status' => $status] = graphRequest('GET', $url);

if ($status !== 200 || empty($data['value'])) {
    echo json_encode(['success' => false, 'error' => 'Error al consultar usuarios']);
    exit;
}

$conductor = null;
foreach ($data['value'] as $item) {
    $f        = $item['fields'];
    $pinLista = trim((string)($f['PIN'] ?? $f['Pin'] ?? ''));
    if (($f['Correo'] ?? '') === $correo && $pinLista === (string)$pin) {
        $conductor = $f;
        break;
    }
}

if ($conductor) {
    $cargo = strtolower(trim($conductor['Cargo'] ?? ''));
    if ($modo === 'supervisor' || $cargo === 'supervisor') {
        $conductor['esSupervisor'] = true;
    }
    echo json_encode(['success' => true, 'conductor' => $conductor]);
} else {
    echo json_encode(['success' => false, 'error' => 'Correo o PIN incorrectos']);
}
