<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_CONDUCTORES . "/items?expand=fields&\$top=500";

['data' => $data, 'status' => $status] = graphRequest('GET', $url);

if ($status !== 200) {
    echo json_encode(['success' => false, 'error' => 'Error al obtener conductores']);
    exit;
}

$conductores = array_map(
    fn($item) => array_merge(['id' => $item['id']], $item['fields']),
    $data['value'] ?? []
);

echo json_encode(['success' => true, 'conductores' => $conductores]);
