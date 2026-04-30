<?php
require_once 'config.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit(0);

$phpmailerDisponible = file_exists(__DIR__ . '/vendor/autoload.php');
if ($phpmailerDisponible) require_once __DIR__ . '/vendor/autoload.php';

$input     = json_decode(file_get_contents('php://input'), true);
$conductor = trim($input['conductor'] ?? 'Desconocido');
$accion    = trim($input['accion']    ?? '-');
$placa     = trim($input['placa']     ?? '-');
$errorRaw  = trim($input['error']     ?? 'Sin detalles');
$contexto  = $input['contexto']       ?? [];
$timestamp = date('d/m/Y H:i:s');

$asunto = "[ATC Móvil] Error — {$conductor} — {$timestamp}";

$cuerpo  = "=== ERROR REPORT — ATC MÓVIL ===\n\n";
$cuerpo .= "Fecha/Hora  : {$timestamp}\n";
$cuerpo .= "Conductor   : {$conductor}\n";
$cuerpo .= "Placa       : {$placa}\n";
$cuerpo .= "Acción      : {$accion}\n\n";
$cuerpo .= "─── Error técnico ──────────────────────────────────────\n";
$cuerpo .= $errorRaw . "\n\n";
if (!empty($contexto)) {
    $cuerpo .= "─── Contexto del dispositivo ───────────────────────────\n";
    foreach ($contexto as $k => $v) {
        $cuerpo .= "  {$k}: {$v}\n";
    }
}
$cuerpo .= "\n— ATC Móvil Sistema de Control de Flota";

$dest    = MAIL_TI;
$enviado = false;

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
        $mail->addAddress($dest);
        $mail->Subject = $asunto;
        $mail->Body    = $cuerpo;
        $mail->send();
        $enviado = true;
    } catch (\Exception $e) { /* no bloquear si falla el correo */ }
} else {
    $headers  = "From: " . SMTP_FROM . "\r\n";
    $headers .= "Content-Type: text/plain; charset=UTF-8\r\n";
    $enviado  = @mail($dest, $asunto, $cuerpo, $headers);
}

echo json_encode(['success' => $enviado]);
