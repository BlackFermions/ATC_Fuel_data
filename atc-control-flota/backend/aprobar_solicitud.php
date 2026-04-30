<?php
require_once 'config.php';

// PHPMailer (opcional — solo si está instalado vía Composer)
$phpmailerDisponible = file_exists(__DIR__ . '/vendor/autoload.php');
if ($phpmailerDisponible) {
    require_once __DIR__ . '/vendor/autoload.php';
}

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$input      = json_decode(file_get_contents('php://input'), true);
$itemId     = trim($input['id']         ?? '');
$accion     = trim($input['accion']     ?? '');
$supervisor = trim($input['supervisor'] ?? '');
$monto      = $input['monto']           ?? null;
$placa      = trim($input['placa']      ?? '');
$conductor  = trim($input['conductor']  ?? '');

if (!$itemId || !$accion || !$supervisor) {
    echo json_encode(['success' => false, 'error' => 'Datos incompletos']);
    exit;
}

// ── Token ─────────────────────────────────────────────────────────────────────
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
    echo json_encode(['success' => false, 'error' => 'Error de autenticación']);
    exit;
}
$token = $tokenData['access_token'];

// ── Actualizar item en SharePoint ─────────────────────────────────────────────
$fields = ['Estado' => ($accion === 'aprobar') ? 'En espera' : 'Rechazado'];
if ($accion === 'aprobar') $fields['Supervisor'] = $supervisor;

$url  = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
      . "/lists/" . LIST_SOLICITUDES . "/items/{$itemId}/fields";

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CUSTOMREQUEST  => 'PATCH',
    CURLOPT_POSTFIELDS     => json_encode($fields),
    CURLOPT_HTTPHEADER     => [
        "Authorization: Bearer $token",
        "Content-Type: application/json",
    ],
]);
curl_exec($ch);
$http = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($http < 200 || $http >= 300) {
    echo json_encode(['success' => false, 'error' => "Error Graph HTTP $http"]);
    exit;
}

// ── Correo a logística (solo si aprobado) ─────────────────────────────────────
$correoEnviado = false;
if ($accion === 'aprobar') {
    $fecha   = date('d/m/Y');
    $asunto  = "Solicitud de combustible - {$placa} - {$fecha}";
    $cuerpo  = "Buenas tardes,\r\n\r\n"
             . "Se solicita la cantidad de S/ " . number_format((float)$monto, 2)
             . " para el vehiculo {$placa}, conducido por {$conductor}.\r\n\r\n"
             . "Atte,\r\n{$supervisor}\r\n\r\n"
             . "ATC Movil - Sistema de Control de Flota";

    if ($phpmailerDisponible) {
        $mail = new \PHPMailer\PHPMailer\PHPMailer(true);
        try {
            $mail->isSMTP();
            $mail->Host       = SMTP_HOST;
            $mail->SMTPAuth   = true;
            $mail->Username   = SMTP_USER;
            $mail->Password   = SMTP_PASS;
            $mail->SMTPSecure = \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS;
            $mail->Port       = SMTP_PORT;
            $mail->CharSet    = 'UTF-8';
            $mail->setFrom(SMTP_FROM, SMTP_FROM_NAME);
            $mail->addAddress(MAIL_LOGISTICA);
            if (MAIL_LOGISTICA_CC !== MAIL_LOGISTICA) $mail->addCC(MAIL_LOGISTICA_CC);
            $mail->Subject = $asunto;
            $mail->Body    = $cuerpo;
            $mail->send();
            $correoEnviado = true;
        } catch (\Exception $e) { /* no bloquear si falla el correo */ }
    } else {
        $headers       = "From: " . SMTP_FROM . "\r\n";
        $headers      .= "Cc: " . MAIL_LOGISTICA_CC . "\r\n";
        $headers      .= "Content-Type: text/plain; charset=UTF-8\r\n";
        $correoEnviado = @mail(MAIL_LOGISTICA, $asunto, $cuerpo, $headers);
    }
}

echo json_encode(['success' => true, 'correoEnviado' => $correoEnviado]);
