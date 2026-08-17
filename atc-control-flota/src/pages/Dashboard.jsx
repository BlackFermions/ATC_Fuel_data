import { useState, useEffect } from 'react';
import axios from 'axios';
import { getVehiculos, getHistorialConductor, cambiarEstadoVehiculo, getMisSolicitudes } from '../api/graphApi';
import SolicitudModal from '../components/SolicitudModal';
import styles from './Dashboard.module.css';
import { computeSaldos, presupuestosActivos } from '../utils/presupuesto';

const fmtS = (n) => `S/ ${Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL });

const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

const cards = [
  { id: 'inicio',      icon: '🌅', label: 'Km Inicial',  desc: 'Registra el kilometraje al iniciar la jornada',  color: '#fef9c3', border: '#fde047', text: '#713f12', checkKey: 'tieneInicio' },
  { id: 'cierre',      icon: '🌆', label: 'Km Final',     desc: 'Registra el kilometraje al terminar la jornada', color: '#eff6ff', border: '#93c5fd', text: '#1e3a8a', checkKey: 'tieneCierre' },
  { id: 'combustible', icon: '⛽', label: 'Combustible',  desc: 'Registra una recarga de combustible',            color: '#fff7ed', border: '#fdba74', text: '#7c2d12', checkKey: 'tieneCombustible' },
  { id: 'historial',   icon: '📋', label: 'Historial',    desc: 'Revisa tus registros anteriores',                color: '#f0fdf4', border: '#86efac', text: '#14532d', checkKey: null },
];

const ESTADOS_VEHICULO = ['Disponible', 'En mantenimiento', 'Fuera de servicio'];

const estadoColor = {
  'Disponible':         { bg: '#dcfce7', border: '#86efac', text: '#15803d' },
  'En mantenimiento':   { bg: '#fef9c3', border: '#fde047', text: '#854d0e' },
  'Fuera de servicio':  { bg: '#fee2e2', border: '#fca5a5', text: '#b91c1c' },
};

const Dashboard = ({ usuario, onNavegar, vehiculoSeleccionado, onVehiculoChange, esMantenimiento }) => {
  const hoy = new Date().toLocaleDateString('es-PE', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });

  const [vehiculos,        setVehiculos]        = useState([]);
  const [cargandoPlacas,   setCargandoPlacas]   = useState(true);
  const [estado,           setEstado]           = useState({ tieneInicio: false, tieneCierre: false, tieneCombustible: false });
  const [cargandoEstado,   setCargandoEstado]   = useState(false);
  const [mensajesSup,      setMensajesSup]      = useState([]);
  const [misSolicitudes,   setMisSolicitudes]   = useState([]);
  const [historialFuel,    setHistorialFuel]    = useState([]);
  const [cambiandoEstado,  setCambiandoEstado]  = useState(false);
  const [solicitudOpen,    setSolicitudOpen]    = useState(false);
  const [kmAlert,          setKmAlert]          = useState(false);
  const [readIds,          setReadIds]          = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(`atc_obs_read_${usuario.Title}`) || '[]')); }
    catch { return new Set(); }
  });
  const [abierto,        setAbierto]        = useState(false);
  const [verAnteriores,  setVerAnteriores]  = useState(false);

  // Cargar mensajes del supervisor + solicitudes propias + historial de combustible
  useEffect(() => {
    getHistorialConductor(usuario.Title)
      .then(regs => {
        setHistorialFuel(regs);
        const conObs = regs.filter(r => r.Observaciones_Supervisor).slice(0, 5);
        setMensajesSup(conObs);
      })
      .catch(() => {});
    getMisSolicitudes(usuario.Title)
      .then(sols => setMisSolicitudes(sols))
      .catch(() => {});
  }, [usuario.Title]);

  // Cargar lista de vehículos
  useEffect(() => {
    getVehiculos()
      .then(todos => {
        // Mantenimiento ve TODOS los vehículos; conductor solo los de su proyecto
        if (esMantenimiento) {
          setVehiculos(todos);
        } else {
          const proyecto = usuario.Proyecto ?? '';
          const filtrados = proyecto
            ? todos.filter(v => v.Proyecto === proyecto)
            : todos;
          setVehiculos(filtrados);
        }
      })
      .catch(() => {})
      .finally(() => setCargandoPlacas(false));
  }, [esMantenimiento]);

  // Al cambiar vehículo, consultar estado del día
  useEffect(() => {
    if (!vehiculoSeleccionado) {
      setEstado({ tieneInicio: false, tieneCierre: false, tieneCombustible: false });
      return;
    }
    const placa = vehiculoSeleccionado.Placa || vehiculoSeleccionado.Title;
    setCargandoEstado(true);
    api.post('/estado_dia.php', { conductor: usuario.Title, placa, hoy: hoyLocal() })
      .then(({ data }) => {
        if (data.success) setEstado(data);
      })
      .catch(() => {})
      .finally(() => setCargandoEstado(false));
  }, [vehiculoSeleccionado, usuario.Title]);

  // Cambiar estado del vehículo (solo mantenimiento)
  const handleCambiarEstado = async (nuevoEstado) => {
    if (!vehiculoSeleccionado || cambiandoEstado) return;
    setCambiandoEstado(true);
    try {
      await cambiarEstadoVehiculo(vehiculoSeleccionado.id, nuevoEstado);
      onVehiculoChange({ ...vehiculoSeleccionado, Estado: nuevoEstado });
    } catch {
      alert('Error al cambiar el estado del vehículo');
    } finally {
      setCambiandoEstado(false);
    }
  };

  const handleSolicitudClick = () => {
    if (vehiculoSeleccionado && !estado.tieneInicio) {
      setKmAlert(true);
      return;
    }
    setKmAlert(false);
    setSolicitudOpen(true);
  };

  const mensajesNoLeidos = mensajesSup.filter(r => !readIds.has(String(r.id)));
  const marcarUno = (id) => {
    const next = new Set([...readIds, String(id)]);
    setReadIds(next);
    try { localStorage.setItem(`atc_obs_read_${usuario.Title}`, JSON.stringify([...next])); } catch {}
  };

  const saldosPresupuesto = computeSaldos(misSolicitudes);
  const activos           = presupuestosActivos(saldosPresupuesto);

  // IDs de solicitudes depositadas ya vistas (localStorage)
  const [solReadIds, setSolReadIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(`atc_sol_read_${usuario.Title}`) || '[]')); }
    catch { return new Set(); }
  });
  const solsNoLeidas = saldosPresupuesto.filter(s => !solReadIds.has(s.id));
  const marcarSolLeida = (id) => {
    const next = new Set([...solReadIds, id]);
    setSolReadIds(next);
    try { localStorage.setItem(`atc_sol_read_${usuario.Title}`, JSON.stringify([...next])); } catch {}
  };

  const totalNotif = mensajesNoLeidos.length + solsNoLeidas.length;

  return (
    <div className={styles.page}>
      <div className={styles.container}>

        {/* Bienvenida */}
        <div className={styles.welcome}>
          <div className={styles.avatar}>{usuario.Title?.charAt(0).toUpperCase()}</div>
          <div>
            <p className={styles.greeting}>Bienvenido,</p>
            <p className={styles.name}>{usuario.Title}</p>
            {usuario.Proyecto && <p className={styles.proyecto}>📁 {usuario.Proyecto}</p>}
            {esMantenimiento && <p className={styles.proyecto}>🔧 Mantenimiento</p>}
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
              {vehiculos.map(v => {
                const proyecto = [v.Proyecto, v.Subproyecto].filter(Boolean).join(' · ');
                return (
                  <option key={v.id} value={v.id}>
                    {v.Placa || v.Title}{proyecto ? ` — ${proyecto}` : ''}
                  </option>
                );
              })}
            </select>
          )}
          {cargandoEstado && <p className={styles.cargandoText}>Verificando registros de hoy...</p>}
        </div>

        {/* Panel de mantenimiento: cambiar estado del vehículo */}
        {esMantenimiento && vehiculoSeleccionado && (
          <div className={styles.mantenimientoBox}>
            <p className={styles.mantenimientoTitulo}>🔧 Estado del vehículo</p>
            <p className={styles.mantenimientoPlaca}>{vehiculoSeleccionado.Placa || vehiculoSeleccionado.Title}</p>
            <div className={styles.estadoBtns}>
              {ESTADOS_VEHICULO.map(est => {
                const colores = estadoColor[est] || {};
                const activo  = (vehiculoSeleccionado.Estado || 'Disponible') === est;
                return (
                  <button
                    key={est}
                    className={styles.estadoBtn}
                    style={{
                      background:   activo ? colores.bg      : '#f8f9fc',
                      borderColor:  activo ? colores.border  : '#d1d5db',
                      color:        activo ? colores.text     : '#6b7280',
                      fontWeight:   activo ? 700 : 500,
                    }}
                    onClick={() => !activo && handleCambiarEstado(est)}
                    disabled={cambiandoEstado || activo}
                  >
                    {activo && '✓ '}{est}
                  </button>
                );
              })}
            </div>
            {cambiandoEstado && <p className={styles.cargandoText}>Actualizando estado...</p>}
          </div>
        )}

        <p className={styles.instruccion}>¿Qué deseas registrar hoy?</p>

        {/* Tarjetas */}
        <div className={styles.grid}>
          {cards.map(card => {
            const completado   = card.checkKey && estado[card.checkKey];
            const needsInicio  = card.id === 'cierre' || card.id === 'combustible';
            const sinInicio    = needsInicio && vehiculoSeleccionado && !cargandoEstado && !estado.tieneInicio;
            const desactivado  = card.id !== 'historial' && (!vehiculoSeleccionado || cargandoEstado || sinInicio);
            const lockMsg      = sinInicio ? '🔒 Registra Km Inicial primero' : '🔒 Elige placa';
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
                title={desactivado ? lockMsg : ''}
              >
                <span className={styles.cardIcon}>{card.icon}</span>
                <span className={styles.cardLabel}>{card.label}</span>
                <span className={styles.cardDesc}>{card.desc}</span>
                {completado   && <span className={styles.checkBadge}>✓ Registrado hoy</span>}
                {desactivado  && <span className={styles.lockBadge}>{lockMsg}</span>}
              </button>
            );
          })}
        </div>

        {/* Banner solicitud de presupuesto */}
        <button className={styles.solicitudBanner} onClick={handleSolicitudClick}>
          <span className={styles.solicitudBannerIcon}>💰</span>
          <div className={styles.solicitudBannerText}>
            <p className={styles.solicitudBannerTitulo}>Solicitar dinero para combustible</p>
            <p className={styles.solicitudBannerDesc}>Envía una solicitud de fondos a tu supervisor</p>
          </div>
          <span className={styles.solicitudBannerArrow}>›</span>
        </button>

        {/* Alerta: Km Inicial pendiente */}
        {kmAlert && (
          <div className={styles.kmAlert}>
            <div className={styles.kmAlertBody}>
              <span className={styles.kmAlertIcon}>⚠️</span>
              <div>
                <p className={styles.kmAlertTitulo}>Km Inicial no registrado</p>
                <p className={styles.kmAlertDesc}>
                  Debes registrar el Km Inicial del día antes de solicitar dinero para combustible.
                </p>
              </div>
            </div>
            <div className={styles.kmAlertBtns}>
              <button
                className={styles.kmAlertBtnPrimary}
                onClick={() => { setKmAlert(false); onNavegar('inicio'); }}
              >
                Registrar ahora →
              </button>
              <button className={styles.kmAlertBtnClose} onClick={() => setKmAlert(false)}>✕</button>
            </div>
          </div>
        )}

      </div>

      {/* Globo flotante de mensajes + presupuestos */}
      {(mensajesSup.length > 0 || saldosPresupuesto.length > 0) && (
        <div className={styles.flotanteWrap}>
          {abierto && (
            <div className={styles.flotantePanel}>
              <div className={styles.flotantePanelHeader}>
                <span>Avisos</span>
                <button className={styles.flotantePanelCerrar} onClick={() => setAbierto(false)}>✕</button>
              </div>
              <div className={styles.flotantePanelBody}>

                {/* Presupuestos depositados */}
                {saldosPresupuesto.length > 0 && (
                  <>
                    <p className={styles.flotanteSeccion}>💰 Presupuestos de combustible</p>
                    {saldosPresupuesto.map(s => {
                      const esNueva = !solReadIds.has(s.id);
                      const agotado = s.saldo <= 0.005;
                      const pct     = Math.min(100, (s.gastado / s.Monto) * 100);
                      return (
                        <div key={s.id} className={`${styles.mensajeCard} ${esNueva && !agotado ? styles.mensajeCardNuevo : ''}`}>
                          {esNueva && !agotado && (
                            <div className={styles.mensajeCardTop}>
                              <span className={styles.mensajeNuevoBadge}>Depositado</span>
                              <button className={styles.mensajeCerrar} onClick={() => marcarSolLeida(s.id)}>✕</button>
                            </div>
                          )}
                          <p className={styles.mensajeMeta}>{s.Placa} · {s.Fecha_Depositado || s.Fecha_Solicitud}</p>
                          <div className={styles.presupuestoBar}>
                            <div className={styles.presupuestoFila}>
                              <span>Monto</span><strong>{fmtS(s.Monto)}</strong>
                            </div>
                            <div className={styles.presupuestoFila}>
                              <span>Gastado</span><span>{fmtS(s.gastado)}</span>
                            </div>
                            <div className={`${styles.presupuestoFila} ${agotado ? styles.presupuestoAgotado : styles.presupuestoSaldo}`}>
                              <span>Saldo</span><strong>{agotado ? 'Agotado' : fmtS(s.saldo)}</strong>
                            </div>
                            <div className={styles.presupuestoProg}>
                              <div className={styles.presupuestoProgBar} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}

                {/* Mensajes del supervisor */}
                {mensajesSup.length > 0 && (
                  <>
                    <p className={styles.flotanteSeccion}>💬 Mensajes del supervisor</p>
                    {mensajesNoLeidos.length === 0 && (
                      <p className={styles.mensajesVacio}>Sin mensajes nuevos.</p>
                    )}
                    {mensajesNoLeidos.map(r => (
                      <div key={r.id} className={`${styles.mensajeCard} ${styles.mensajeCardNuevo}`}>
                        <div className={styles.mensajeCardTop}>
                          <span className={styles.mensajeNuevoBadge}>Nuevo</span>
                          <button className={styles.mensajeCerrar} onClick={() => marcarUno(r.id)}>✕</button>
                        </div>
                        <p className={styles.mensajeMeta}>
                          {(r.Title || '').split('_')[0]} · {r.Vehiculo_ID}
                          {r.Obs_Supervisor_Autor && <span> · 👤 {r.Obs_Supervisor_Autor}</span>}
                        </p>
                        <p className={styles.mensajeTexto}>{r.Observaciones_Supervisor}</p>
                      </div>
                    ))}
                    {(() => {
                      const leidos = mensajesSup.filter(r => readIds.has(String(r.id)));
                      if (!leidos.length) return null;
                      return (
                        <>
                          <button className={styles.btnVerAnteriores} onClick={() => setVerAnteriores(v => !v)}>
                            {verAnteriores ? '▲ Ocultar anteriores' : `▼ Ver anteriores (${leidos.length})`}
                          </button>
                          {verAnteriores && leidos.map(r => (
                            <div key={r.id} className={styles.mensajeCard}>
                              <p className={styles.mensajeMeta}>
                                {(r.Title || '').split('_')[0]} · {r.Vehiculo_ID}
                                {r.Obs_Supervisor_Autor && <span> · 👤 {r.Obs_Supervisor_Autor}</span>}
                              </p>
                              <p className={styles.mensajeTexto}>{r.Observaciones_Supervisor}</p>
                            </div>
                          ))}
                        </>
                      );
                    })()}
                  </>
                )}

              </div>
            </div>
          )}
          <button className={styles.flotanteBtn} onClick={() => setAbierto(a => !a)}>
            💬
            {totalNotif > 0 && (
              <span className={styles.flotanteBadge}>{totalNotif}</span>
            )}
          </button>
        </div>
      )}

      {solicitudOpen && (
        <SolicitudModal
          usuario={usuario}
          vehiculos={vehiculos}
          vehiculoSeleccionado={vehiculoSeleccionado}
          kmInicio={estado.registro?.Km_inicio ?? null}
          hoy={hoyLocal()}
          onClose={() => setSolicitudOpen(false)}
          activos={activos}
        />
      )}
    </div>
  );
};

export default Dashboard;
