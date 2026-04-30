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
    echo json_encode(['error' => 'Token fallido', 'detalle' => $tokenData]);
    exit;
}
$token = $tokenData['access_token'];

$ch = curl_init("https://graph.microsoft.com/v1.0/sites/" . SITE_ID . "/lists?select=id,name,displayName");
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $token"],
]);
$data = json_decode(curl_exec($ch), true);
curl_close($ch);

$listas = array_map(fn($l) => [
    'id'          => $l['id'],
    'name'        => $l['name'],
    'displayName' => $l['displayName'],
], $data['value'] ?? []);

echo json_encode($listas, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
