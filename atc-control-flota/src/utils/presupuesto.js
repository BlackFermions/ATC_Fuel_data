/**
 * Calcula gastado/devuelto/saldo usando los campos Gastado y Devuelto que
 * entrega el backend. "Gastado" solo suma combustible (Costo); "Devuelto"
 * suma lo que el conductor regresó a ATC (Monto_devolucion) — ambos deben
 * restarse del Monto para que el saldo mostrado sea el real, si no una
 * solicitud con devolución parcial/total aparece con saldo "disponible"
 * que en realidad ya fue devuelto.
 * Incluye solicitudes Depositado y Cerrado (para historial en el globo).
 *
 * @param {Array} solicitudes  - solicitudes del conductor (cualquier estado)
 * @returns {Array}  solicitudes Depositado/Cerrado con `gastado`, `devuelto` y `saldo`
 */
export function computeSaldos(solicitudes) {
  return solicitudes
    .filter(s => s.Estado === 'Depositado' || s.Estado === 'Cerrado')
    .sort((a, b) =>
      (a.Fecha_Depositado || a.Fecha_Solicitud || '')
        .localeCompare(b.Fecha_Depositado || b.Fecha_Solicitud || '')
    )
    .map(s => {
      const gastado  = Number(s.Gastado   || 0);
      const devuelto = Number(s.Devuelto  || 0);
      return {
        ...s,
        gastado,
        devuelto,
        saldo: Math.max(0, Number(s.Monto) - gastado - devuelto),
      };
    });
}

/** Presupuestos activos: Depositado con saldo > 0 */
export const presupuestosActivos = (saldos) =>
  saldos.filter(s => s.Estado === 'Depositado' && s.saldo > 0.005);
