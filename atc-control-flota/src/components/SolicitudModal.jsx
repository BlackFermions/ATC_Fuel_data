import { useState } from 'react';
import axios from 'axios';
import styles from './SolicitudModal.module.css';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL });

const fmtS = (n) => `S/ ${Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const SolicitudModal = ({ usuario, vehiculos, vehiculoSeleccionado, kmInicio, hoy, onClose, activos = [] }) => {
  const [vehiculo,     setVehiculo]     = useState(vehiculoSeleccionado ?? null);
  const [monto,        setMonto]        = useState('');
  const [kmSolicitud,  setKmSolicitud]  = useState('');
  const [enviando,     setEnviando]     = useState(false);
  const [exito,        setExito]        = useState(null);
  const [error,        setError]        = useState('');

  const handleEnviar = async () => {
    if (!vehiculo) { setError('Selecciona un vehículo'); return; }
    if (!monto || parseFloat(monto) <= 0) { setError('Ingresa un monto válido'); return; }
    if (!kmSolicitud || parseInt(kmSolicitud) <= 0) { setError('Ingresa el kilometraje actual'); return; }

    setError('');
    setEnviando(true);
    try {
      const placa = vehiculo.Placa || vehiculo.Title;
      const { data } = await api.post('/solicitud_combustible.php', {
        monto:        parseFloat(monto),
        placa,
        conductor:    usuario.Title,
        idConductor:  usuario.ID_conductor ?? '',
        proyecto:     usuario.Proyecto     ?? '',
        kmInicio:     kmInicio ?? null,
        kmSolicitud:  parseInt(kmSolicitud),
        fecha:        hoy ?? null,
      });

      if (!data.success) throw new Error(data.error || 'Error al enviar');
      setExito(data.title);
    } catch (e) {
      setError(e.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.sheet} onClick={e => e.stopPropagation()}>
        <div className={styles.handle} />

        {exito ? (
          <div className={styles.exito}>
            <div className={styles.exitoIcon}>✓</div>
            <p className={styles.exitoTitulo}>Solicitud enviada</p>
            <p className={styles.exitoDesc}>
              Tu solicitud fue registrada y está en espera de aprobación del supervisor.
            </p>
            <span className={styles.exitoCodigo}>{exito}</span>
            <button className={styles.btnEnviar} style={{ marginTop: 8 }} onClick={onClose}>
              Cerrar
            </button>
          </div>
        ) : (() => {
          // Filtrar activos por el vehículo actualmente seleccionado en el modal —
          // si el conductor tiene saldo para placa A, no debe bloquearse al pedir para placa B.
          const placaModal = (vehiculo?.Placa || vehiculo?.Title || '').toUpperCase();
          const activosVehiculo = activos.filter(a =>
            (a.Placa || '').toUpperCase() === placaModal
          );

          if (activosVehiculo.length >= 1) return (
            <div className={styles.bloqueado}>
              <div className={styles.bloqueadoIcon}>🔒</div>
              <p className={styles.bloqueadoTitulo}>Presupuesto activo pendiente</p>
              <p className={styles.bloqueadoDesc}>
                Tienes un presupuesto depositado con saldo sin gastar para este vehículo.
                Debes consumirlo completamente antes de solicitar uno nuevo.
              </p>
              <div className={styles.bloqueadoLista}>
                {activosVehiculo.map(s => (
                  <div key={s.id} className={styles.bloqueadoItem}>
                    <span>{s.Placa}</span>
                    <strong>{fmtS(s.saldo)} restante</strong>
                  </div>
                ))}
              </div>
              <button className={styles.btnCancelar} style={{ marginTop: 12 }} onClick={onClose}>Cerrar</button>
            </div>
          );

          return (
            <>
              <p className={styles.titulo}>Solicitar Presupuesto</p>
              <p className={styles.subtitulo}>Para recarga de combustible</p>

              {/* Info conductor */}
              <div className={styles.conductorInfo}>
                <div className={styles.conductorAvatar}>
                  {usuario.Title?.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className={styles.conductorNombre}>{usuario.Title}</p>
                  {usuario.Proyecto && (
                    <p className={styles.conductorProyecto}>📁 {usuario.Proyecto}</p>
                  )}
                </div>
              </div>

              {/* Vehículo */}
              <div className={styles.campo}>
                <span className={styles.label}>Vehículo</span>
                <select
                  className={styles.select}
                  value={vehiculo?.id ?? ''}
                  onChange={e => {
                    const v = vehiculos.find(x => String(x.id) === e.target.value);
                    setVehiculo(v ?? null);
                  }}
                >
                  <option value="">— Selecciona una placa —</option>
                  {vehiculos.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.Placa || v.Title}{v.Subproyecto ? ` · ${v.Subproyecto}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Km de solicitud */}
              <div className={styles.campo}>
                <span className={styles.label}>Km actual del vehículo <span style={{ color: '#ef4444' }}>*</span></span>
                <input
                  type="number"
                  min="0"
                  placeholder="Ej: 45200"
                  className={styles.input}
                  value={kmSolicitud}
                  onChange={e => setKmSolicitud(e.target.value)}
                />
              </div>

              {/* Monto */}
              <div className={styles.campo}>
                <span className={styles.label}>Monto solicitado</span>
                <div className={styles.montoWrapper}>
                  <span className={styles.montoSimbolo}>S/</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    className={`${styles.input} ${styles.inputMonto}`}
                    value={monto}
                    onChange={e => setMonto(e.target.value)}
                  />
                </div>
              </div>

              {error && <div className={styles.errorBox}>⚠ {error}</div>}

              <div className={styles.botones}>
                <button className={styles.btnCancelar} onClick={onClose}>Cancelar</button>
                <button className={styles.btnEnviar} onClick={handleEnviar} disabled={enviando}>
                  {enviando ? 'Enviando…' : 'Enviar solicitud'}
                </button>
              </div>
            </>
          );
        })()}
      </div>
    </div>
  );
};

export default SolicitudModal;
