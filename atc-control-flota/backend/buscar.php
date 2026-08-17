<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input = json_decode(file_get_contents('php://input'), true);
$title = trim($input['title'] ?? '');

if (!$title) {
    echo json_encode(['success' => false, 'error' => 'Falta el título']);
    exit;
}

$tituloEsc = str_replace("'", "''", $title); // escapar comillas para OData
$filtro    = "fields/Title eq '{$tituloEsc}'";
$url       = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
           . "/lists/" . LIST_KILOMETRAJE
           . "/items?expand=fields&\$filter=" . rawurlencode($filtro);

['data' => $data, 'status' => $status] = graphRequest('GET', $url);

if ($status !== 200) {
    echo json_encode(['success' => false, 'error' => 'Error al consultar registros']);
    exit;
}

$item       = $data['value'][0] ?? null;
$encontrado = $item !== null;
$registro   = $item ? array_merge(['id' => $item['id']], $item['fields']) : null;

echo json_encode(['success' => true, 'encontrado' => $encontrado, 'registro' => $registro]);
