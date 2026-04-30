<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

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
    echo json_encode(['error' => 'Token fallido']);
    exit;
}
$token = $tokenData['access_token'];

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_SOLICITUDES
     . "/items?expand=fields&\$top=10";

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token"],
]);
$raw  = curl_exec($ch);
$http = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$data = json_decode($raw, true);

echo json_encode([
    'http'          => $http,
    'total'         => count($data['value'] ?? []),
    'primer_item'   => isset($data['value'][0]) ? $data['value'][0]['fields'] : null,
    'error_graph'   => $data['error'] ?? null,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
