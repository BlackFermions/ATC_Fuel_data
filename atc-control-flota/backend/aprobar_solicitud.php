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
$itemId     = trim($input['id']          ?? '');
$accion     = trim($input['accion']      ?? '');
$supervisor = trim($input['supervisor']  ?? '');
$monto      = $input['monto']            ?? null;
$placa      = trim($input['placa']       ?? '');
$conductor  = trim($input['conductor']   ?? '');
$obsRechazo = trim($input['obs_rechazo'] ?? '');

if (!$itemId || !$accion || !$supervisor) {
    echo json_encode(['success' => false, 'error' => 'Datos incompletos']);
    exit;
}

if ($accion === 'aprobar')        $estado = 'Aprobado';
elseif ($accion === 'depositar')  $estado = 'Depositado';
else                              $estado = 'Rechazado';

date_default_timezone_set('America/Lima');

$fields = [
    'Estado'     => $estado,
    'Supervisor' => $supervisor,
];

if ($accion === 'rechazar' && $obsRechazo !== '') {
    $fields['ObsRechazo'] = $obsRechazo;
}

if ($accion === 'depositar') {
    $fields['FechaDepositado'] = date('Y-m-d\TH:i:s\Z', time());
}

$url = "https://graph.microsoft.com/v1.0/sites/" . SITE_ID
     . "/lists/" . LIST_SOLICITUDES . "/items/{$itemId}/fields";

['data' => $patchData, 'status' => $http] = graphRequest('PATCH', $url, $fields);

if ($http < 200 || $http >= 300) {
    $detalle = $patchData['error']['message'] ?? $patchData['error']['code'] ?? json_encode($patchData);
    echo json_encode(['success' => false, 'error' => "Error HTTP $http: $detalle"]);
    exit;
}

// ── Correo a logística (solo si aprobado) ─────────────────────────────────────
$correoEnviado = false;
if ($estado === 'Aprobado') {
    $fecha  = date('d/m/Y');
    $asunto = "Solicitud de combustible - {$placa} - {$fecha}";
    $cuerpo = "Buenas tardes,\r\n\r\n"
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
