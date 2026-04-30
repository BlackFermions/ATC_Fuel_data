import { useState } from 'react';
import axios from 'axios';
import styles from './SolicitudModal.module.css';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL });

const SolicitudModal = ({ usuario, vehiculos, vehiculoSeleccionado, onClose }) => {
  const [vehiculo,  setVehiculo]  = useState(vehiculoSeleccionado ?? null);
  const [monto,     setMonto]     = useState('');
  const [enviando,  setEnviando]  = useState(false);
  const [exito,     setExito]     = useState(null);
  const [error,     setError]     = useState('');

  const handleEnviar = async () => {
    if (!vehiculo) { setError('Selecciona un vehículo'); return; }
    if (!monto || parseFloat(monto) <= 0) { setError('Ingresa un monto válido'); return; }

    setError('');
    setEnviando(true);
    try {
      const placa = vehiculo.Placa || vehiculo.Title;
      const { data } = await api.post('/solicitud_combustible.php', {
        monto:       parseFloat(monto),
        placa,
        conductor:   usuario.Title,
        idConductor: usuario.ID_conductor ?? '',
        proyecto:    usuario.Proyecto     ?? '',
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
        ) : (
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
        )}
      </div>
    </div>
  );
};

export default SolicitudModal;
