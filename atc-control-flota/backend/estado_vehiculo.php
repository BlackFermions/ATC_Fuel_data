<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input      = json_decode(file_get_contents('php://input'), true);
$vehiculoId = $input['vehiculoId'] ?? '';
$estado     = trim($input['estado'] ?? '');

$estadosValidos = ['Disponible', 'En mantenimiento', 'Fuera de servicio'];
if (!$vehiculoId || !in_array($estado, $estadosValidos)) {
    echo json_encode(['success' => false, 'error' => 'Datos inválidos']);
    exit;
}

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_VEHICULOS
     . "/items/$vehiculoId/fields";

['data' => $result, 'status' => $status] = graphRequest('PATCH', $url, ['Estado' => $estado]);

if ($status === 200) {
    echo json_encode(['success' => true]);
} else {
    echo json_encode(['success' => false, 'error' => 'Error al actualizar estado', 'detalle' => $result]);
}
