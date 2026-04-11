import { useState, useEffect } from 'react';
import axios from 'axios';
import { getVehiculos } from '../api/graphApi';
import styles from './Dashboard.module.css';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL });

const cards = [
  { id: 'inicio',      icon: '🌅', label: 'Km Inicial',  desc: 'Registra el kilometraje al iniciar la jornada',  color: '#fef9c3', border: '#fde047', text: '#713f12', checkKey: 'tieneInicio' },
  { id: 'cierre',      icon: '🌆', label: 'Km Final',     desc: 'Registra el kilometraje al terminar la jornada', color: '#eff6ff', border: '#93c5fd', text: '#1e3a8a', checkKey: 'tieneCierre' },
  { id: 'combustible', icon: '⛽', label: 'Combustible',  desc: 'Registra una recarga de combustible',            color: '#fff7ed', border: '#fdba74', text: '#7c2d12', checkKey: 'tieneCombustible' },
  { id: 'historial',   icon: '📋', label: 'Historial',    desc: 'Revisa tus registros anteriores',                color: '#f0fdf4', border: '#86efac', text: '#14532d', checkKey: null },
];

const Dashboard = ({ usuario, onNavegar, vehiculoSeleccionado, onVehiculoChange }) => {
  const hoy = new Date().toLocaleDateString('es-PE', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });

  const [vehiculos,      setVehiculos]      = useState([]);
  const [cargandoPlacas, setCargandoPlacas] = useState(true);
  const [estado,         setEstado]         = useState({ tieneInicio: false, tieneCierre: false, tieneCombustible: false });
  const [cargandoEstado, setCargandoEstado] = useState(false);

  // Cargar lista de vehículos
  useEffect(() => {
    getVehiculos()
      .then(setVehiculos)
      .catch(() => {})
      .finally(() => setCargandoPlacas(false));
  }, []);

  // Al cambiar vehículo, consultar estado del día
  useEffect(() => {
    if (!vehiculoSeleccionado) {
      setEstado({ tieneInicio: false, tieneCierre: false, tieneCombustible: false });
      return;
    }
    const placa = vehiculoSeleccionado.Placa || vehiculoSeleccionado.Title;
    setCargandoEstado(true);
    api.post('/estado_dia.php', { conductor: usuario.Title, placa })
      .then(({ data }) => {
        if (data.success) setEstado(data);
      })
      .catch(() => {})
      .finally(() => setCargandoEstado(false));
  }, [vehiculoSeleccionado, usuario.Title]);

  return (
    <div className={styles.page}>
      <div className={styles.container}>

        {/* Bienvenida */}
        <div className={styles.welcome}>
          <div className={styles.avatar}>{usuario.Title?.charAt(0).toUpperCase()}</div>
          <div>
            <p className={styles.greeting}>Bienvenido,</p>
            <p className={styles.name}>{usuario.Title}</p>
            <p className={styles.fecha}>{hoy}</p>
          </div>
        </div>

        {/* Selector de vehículo */}
        <div className={styles.selectorBox}>
          <label className={styles.selectorLabel}>Selecciona tu vehículo</label>
          {cargandoPlacas ? (
            <p className={styles.cargandoText}>⏳ Cargando placas, espere un momento...</p>
          ) : (
            <select
              className={styles.selectorInput}
              value={vehiculoSeleccionado?.id ?? ''}
              onChange={(e) => {
                const v = vehiculos.find(x => String(x.id) === e.target.value);
                onVehiculoChange(v ?? null);
              }}
            >
              <option value="">— Elige una placa —</option>
              {vehiculos.map(v => (
                <option key={v.id} value={v.id}>{v.Placa || v.Title}</option>
              ))}
            </select>
          )}
          {cargandoEstado && <p className={styles.cargandoText}>Verificando registros de hoy...</p>}
        </div>

        <p className={styles.instruccion}>¿Qué deseas registrar hoy?</p>

        {/* Tarjetas */}
        <div className={styles.grid}>
          {cards.map(card => {
            const completado  = card.checkKey && estado[card.checkKey];
            const desactivado = card.id !== 'historial' && (!vehiculoSeleccionado || cargandoEstado);
            return (
              <button
                key={card.id}
                className={`${styles.card} ${desactivado ? styles.cardDisabled : ''}`}
                style={{
                  background:  desactivado ? '#f0f3f8' : card.color,
                  borderColor: completado   ? '#22c55e' : desactivado ? '#d1d5db' : card.border,
                  color:       desactivado  ? '#aaa'    : card.text,
                }}
                onClick={() => !desactivado && onNavegar(card.id)}
                disabled={desactivado}
                title={desactivado ? 'Selecciona un vehículo primero' : ''}
              >
                <span className={styles.cardIcon}>{card.icon}</span>
                <span className={styles.cardLabel}>{card.label}</span>
                <span className={styles.cardDesc}>{card.desc}</span>
                {completado   && <span className={styles.checkBadge}>✓ Registrado hoy</span>}
                {desactivado  && <span className={styles.lockBadge}>🔒 Elige placa</span>}
              </button>
            );
          })}
        </div>

      </div>
    </div>
  );
};

export default Dashboard;
