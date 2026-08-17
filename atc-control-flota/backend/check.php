<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input      = json_decode(file_get_contents('php://input'), true);
$itemId     = $input['itemId']     ?? '';
$valor      = $input['valor']      ?? true;
$supervisor = trim($input['supervisor'] ?? '');

if (!$itemId) {
    echo json_encode(['success' => false, 'error' => 'Falta el ID del registro']);
    exit;
}

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_KILOMETRAJE
     . "/items/$itemId/fields";

['data' => $result, 'status' => $status] = graphRequest('PATCH', $url, [
    'Check'            => $valor ? 'Sí' : 'No', // Columna de texto, no booleana
    'Check_Supervisor' => $valor ? $supervisor : '',
]);

if ($status === 200) {
    echo json_encode(['success' => true]);
} else {
    echo json_encode(['success' => false, 'error' => 'Error al actualizar', 'detalle' => $result]);
}
