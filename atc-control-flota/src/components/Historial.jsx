import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';
import styles from './Historial.module.css';
import { marcarCheck } from '../api/graphApi';
import ConfirmModal from './ConfirmModal';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL });

const fmt = (v) => v ?? '—';

const MESES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const fmtFecha = (title) => {
  const s = (title || '').split('_')[0];
  if (!s) return '—';
  const [y, m, d] = s.split('-');
  if (!d) return s;
  return `${d} ${MESES[parseInt(m, 10) - 1]} ${y}`;
};

const POR_PAGINA = 25;

// Calcula el rango de fechas según el período seleccionado
const calcRango = (periodo) => {
  const ahora = new Date();
  const pad = n => String(n).padStart(2, '0');
  const toISO = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const hoy = toISO(ahora);
  if (periodo === 'hoy')   return { desde: hoy, hasta: hoy };
  if (periodo === 'semana') {
    const d = new Date(ahora); d.setDate(ahora.getDate() - 6);
    return { desde: toISO(d), hasta: hoy };
  }
  if (periodo === 'mes') {
    const p = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    return { desde: toISO(p), hasta: hoy };
  }
  return { desde: '', hasta: '' }; // 'todos' — sin restricción de fecha
};

const Historial = ({ usuario, vehiculoSeleccionado, esSupervisor }) => {
  const [registros,    setRegistros]    = useState([]);
  const [cargando,     setCargando]     = useState(true);
  const [error,        setError]        = useState('');
  const [vistaGrafica, setVistaGrafica] = useState(false);
  const [checkeando,   setCheckeando]   = useState(null);
  const [confirm,      setConfirm]      = useState(null); // { registro } | null
  const [pagina,       setPagina]       = useState(1);

  // Filtros
  const [filtroPeriodo, setFiltroPeriodo] = useState('mes'); // 'hoy' | 'semana' | 'mes' | 'todos'
  const [filtroTipo,    setFiltroTipo]    = useState('todos'); // 'todos' | 'km' | 'combustible'

  const placa = vehiculoSeleccionado?.Placa || vehiculoSeleccionado?.Title || '';

  // Carga el historial pasando el rango de fechas al servidor
  const cargarHistorial = (periodo = filtroPeriodo) => {
    setCargando(true);
    setError('');
    const { desde, hasta } = calcRango(periodo);
    const payload = esSupervisor
      ? { supervisor: true, placa, ...(desde ? { desde, hasta } : {}) }
      : { conductor: usuario.Title, placa, ...(desde ? { desde, hasta } : {}) };
    api.post('/historial.php', payload)
      .then(({ data }) => {
        if (data.success) setRegistros(data.registros);
        else setError(data.error);
      })
      .catch(() => setError('No se pudo cargar el historial.'))
      .finally(() => setCargando(false));
  };

  useEffect(() => {
    cargarHistorial(filtroPeriodo);
  }, [usuario.Title, placa, esSupervisor, filtroPeriodo]);

  const handleCheck = (r) => setConfirm({ registro: r });

  const confirmarCheck = async () => {
    const r = confirm.registro;
    setConfirm(null);
    setCheckeando(r.id);
    const estaChecked = !!r.Check_Supervisor;
    try {
      await marcarCheck(r.id, !estaChecked, estaChecked ? '' : usuario.Title);
      const nuevoValor = estaChecked ? '' : usuario.Title;
      setRegistros(prev => prev.map(x =>
        x.id === r.id ? { ...x, Check_Supervisor: nuevoValor } : x
      ));
    } catch {
      alert('Error al actualizar el check');
    } finally {
      setCheckeando(null);
    }
  };

  // Aplicar filtros y ordenar por fecha desc
  const registrosFiltrados = useMemo(() => {
    const ahora = new Date();
    const filtered = registros.filter(r => {
      // Filtro periodo
      if (filtroPeriodo !== 'todos') {
        const fecha = new Date(r.createdDateTime);
        if (filtroPeriodo === 'hoy') {
          if (fecha.toDateString() !== ahora.toDateString()) return false;
        } else if (filtroPeriodo === 'semana') {
          const diff = (ahora - fecha) / (1000 * 60 * 60 * 24);
          if (diff > 7) return false;
        } else if (filtroPeriodo === 'mes') {
          if (fecha.getMonth() !== ahora.getMonth() || fecha.getFullYear() !== ahora.getFullYear()) return false;
        }
      }
      // Filtro tipo
      if (filtroTipo === 'km'          && !r.Km_inicio && !r.Km_final) return false;
      if (filtroTipo === 'combustible' && !r.Recarga_Combustible)       return false;
      return true;
    });
    filtered.sort((a, b) => {
      const da = (a.Title || '').split('_')[0];
      const db = (b.Title || '').split('_')[0];
      return db.localeCompare(da); // más reciente primero
    });
    return filtered;
  }, [registros, filtroPeriodo, filtroTipo]);

  // Reset a página 1 cuando cambian filtros o datos
  useEffect(() => { setPagina(1); }, [filtroPeriodo, filtroTipo, registros]);

  const totalPaginas = Math.ceil(registrosFiltrados.length / POR_PAGINA);
  const registrosPagina = useMemo(
    () => registrosFiltrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA),
    [registrosFiltrados, pagina]
  );

  // Datos para gráficas
  const datosKm = useMemo(() =>
    registrosFiltrados
      .filter(r => r.Km_inicio || r.Km_final)
      .slice().reverse()
      .map(r => ({
        fecha:   fmtFecha(r.Title),
        inicio:  r.Km_inicio  ?? null,
        final:   r.Km_final   ?? null,
        recorrido: r.Km_inicio && r.Km_final ? r.Km_final - r.Km_inicio : null,
      })),
    [registrosFiltrados]);

  const datosCombustible = useMemo(() =>
    registrosFiltrados
      .filter(r => r.Recarga_Combustible)
      .slice().reverse()
      .map(r => ({
        fecha:   fmtFecha(r.Title),
        galones: r.Galones ?? 0,
        costo:   r.Costo   ?? 0,
      })),
    [registrosFiltrados]);

  if (cargando) return <div className={styles.center}>Cargando historial...</div>;
  if (error)    return <div className={styles.errorBox}>⚠ {error}</div>;

  return (
    <>
    <div className={styles.page}>
      <div className={styles.container}>

        {/* Encabezado */}
        <div className={styles.headerRow}>
          <div>
            <p className={styles.title}>Historial de registros</p>
            {placa
              ? <p className={styles.subtitle}>Vehículo: <strong>{placa}</strong></p>
              : <p className={styles.subtitle}>Todos los vehículos</p>
            }
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={styles.refreshBtn}
              onClick={() => cargarHistorial(filtroPeriodo)}
              disabled={cargando}
              title="Actualizar historial"
            >
              {cargando ? '…' : '↻'}
            </button>
            <button
              className={`${styles.toggleBtn} ${vistaGrafica ? styles.toggleActive : ''}`}
              onClick={() => setVistaGrafica(v => !v)}
            >
              {vistaGrafica ? '📋 Ver tabla' : '📊 Ver gráficas'}
            </button>
          </div>
        </div>

        {/* Filtros */}
        <div className={styles.filtros}>
          <div className={styles.filtroGroup}>
            <span className={styles.filtroLabel}>Período</span>
            <div className={styles.filtroBtns}>
              {[['todos','Todos'],['hoy','Hoy'],['semana','7 días'],['mes','Este mes']].map(([v,l]) => (
                <button key={v}
                  className={`${styles.filtroBtn} ${filtroPeriodo === v ? styles.filtroBtnActive : ''}`}
                  onClick={() => setFiltroPeriodo(v)}>{l}</button>
              ))}
            </div>
          </div>
          <div className={styles.filtroGroup}>
            <span className={styles.filtroLabel}>Tipo</span>
            <div className={styles.filtroBtns}>
              {[['todos','Todos'],['km','Km'],['combustible','Combustible']].map(([v,l]) => (
                <button key={v}
                  className={`${styles.filtroBtn} ${filtroTipo === v ? styles.filtroBtnActive : ''}`}
                  onClick={() => setFiltroTipo(v)}>{l}</button>
              ))}
            </div>
          </div>
          <span className={styles.conteo}>
            {registrosFiltrados.length} registros
            {totalPaginas > 1 && ` · pág. ${pagina}/${totalPaginas}`}
          </span>
        </div>

        {!registrosFiltrados.length && (
          <div className={styles.center}>No hay registros para los filtros seleccionados.</div>
        )}

        {/* ── GRÁFICAS ── */}
        {vistaGrafica && registrosFiltrados.length > 0 && (
          <div className={styles.graficas}>
            {datosKm.length > 0 && (
              <div className={styles.graficaCard}>
                <p className={styles.graficaTitulo}>Recorrido diario (km)</p>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={datosKm} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                    <XAxis dataKey="fecha" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="recorrido" name="Recorrido (km)" fill="#1a3a6b" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            {datosCombustible.length > 0 && (
              <div className={styles.graficaCard}>
                <p className={styles.graficaTitulo}>Consumo de combustible</p>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={datosCombustible} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                    <XAxis dataKey="fecha" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="gal" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="costo" orientation="right" tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line yAxisId="gal"   type="monotone" dataKey="galones" name="Galones"  stroke="#f97316" strokeWidth={2} dot={{ r: 4 }} />
                    <Line yAxisId="costo" type="monotone" dataKey="costo"   name="Costo S/" stroke="#0a1e45" strokeWidth={2} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}

        {/* ── TABLA desktop ── */}
        {!vistaGrafica && (
          <>
            <table className={`${styles.table} ${styles.desktopOnly}`}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  {esSupervisor && <th>Conductor</th>}
                  <th>Vehículo</th>
                  <th>Km Inicio</th>
                  <th>Km Final</th>
                  <th>Recorrido</th>
                  <th>⛽ Recarga</th>
                  <th>Galones</th>
                  <th>Costo</th>
                  <th>Km Recarga</th>
                  <th>Recibo</th>
                  <th>Observaciones</th>
                  <th>Verificado</th>
                </tr>
              </thead>
              <tbody>
                {registrosPagina.map(r => (
                  <tr key={r.id}>
                    <td>{fmtFecha(r.Title)}</td>
                    {esSupervisor && <td>{fmt(r.Conductor)}</td>}
                    <td>{fmt(r.Vehiculo_ID)}</td>
                    <td>{fmt(r.Km_inicio)}</td>
                    <td>{fmt(r.Km_final)}</td>
                    <td>{r.Km_inicio && r.Km_final ? `${r.Km_final - r.Km_inicio} km` : '—'}</td>
                    <td>{r.Recarga_Combustible ? '✓' : '—'}</td>
                    <td>{fmt(r.Galones)}</td>
                    <td>{r.Costo ? `S/ ${r.Costo}` : '—'}</td>
                    <td>{fmt(r.Km_recarga)}</td>
                    <td>{r.Recibo ? <a href={r.Recibo} target="_blank" rel="noreferrer" className={styles.reciboLink}>Ver →</a> : '—'}</td>
                    <td>{r.Observaciones || '—'}</td>
                    <td>
                      {esSupervisor ? (
                        <button
                          className={r.Check_Supervisor ? styles.checkBtnDone : styles.checkBtn}
                          onClick={() => handleCheck(r)}
                          disabled={checkeando === r.id}
                        >
                          {checkeando === r.id ? '...' : r.Check_Supervisor ? '✓ Verificado' : 'Verificar'}
                        </button>
                      ) : (
                        r.Check_Supervisor
                          ? <span className={styles.badgeCheck}>✓ Verificado</span>
                          : <span className={styles.badgePendiente}>Pendiente</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* ── CARDS móvil ── */}
            <div className={`${styles.list} ${styles.mobileOnly}`}>
              {registrosPagina.map(r => (
                <div key={r.id} className={styles.card}>
                  <div className={styles.cardHeader}>
                    <span className={styles.cardTitle}>{fmtFecha(r.Title)} — {fmt(r.Vehiculo_ID)}</span>
                    <div className={styles.cardBadges}>
                      {r.Recarga_Combustible && <span className={styles.badge}>⛽ Recarga</span>}
                      {r.Check_Supervisor
                    ? <span className={styles.badgeCheck}>✓ Verificado</span>
                    : <span className={styles.badgePendiente}>Pendiente</span>
                  }
                    </div>
                  </div>
                  {esSupervisor && <p className={styles.cardConductor}>{r.Conductor}</p>}
                  <div className={styles.row}>
                    {r.Km_inicio != null && <div className={styles.stat}><span className={styles.statLabel}>Km inicio</span><span className={styles.statValue}>{r.Km_inicio}</span></div>}
                    {r.Km_final  != null && <div className={styles.stat}><span className={styles.statLabel}>Km final</span><span className={styles.statValue}>{r.Km_final}</span></div>}
                    {r.Km_inicio && r.Km_final && <div className={styles.stat}><span className={styles.statLabel}>Recorrido</span><span className={styles.statValue}>{r.Km_final - r.Km_inicio} km</span></div>}
                  </div>
                  {r.Recarga_Combustible && (
                    <div className={styles.fuelRow}>
                      <span>⛽ {fmt(r.Galones)} gal</span>
                      <span>S/ {fmt(r.Costo)}</span>
                      {r.Km_recarga && <span>Km: {r.Km_recarga}</span>}
                    </div>
                  )}
                  {r.Recibo && <a href={r.Recibo} target="_blank" rel="noreferrer" className={styles.reciboLink}>Ver recibo →</a>}
                  {r.Observaciones && <p className={styles.observaciones}><strong>Obs:</strong> {r.Observaciones}</p>}
                  {esSupervisor && (
                    <button
                      className={r.Check_Supervisor ? styles.checkBtnDone : styles.checkBtn}
                      onClick={() => handleCheck(r)}
                      disabled={checkeando === r.id}
                      style={{ marginTop: 8, width: '100%' }}
                    >
                      {checkeando === r.id ? '...' : r.Check_Supervisor ? '✓ Verificado' : 'Verificar registro'}
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Paginación */}
            {totalPaginas > 1 && (
              <div className={styles.pagination}>
                <button
                  className={styles.pageBtn}
                  onClick={() => setPagina(p => Math.max(1, p - 1))}
                  disabled={pagina === 1}
                >← Anterior</button>
                <span className={styles.pageInfo}>
                  {pagina} / {totalPaginas}
                </span>
                <button
                  className={styles.pageBtn}
                  onClick={() => setPagina(p => Math.min(totalPaginas, p + 1))}
                  disabled={pagina === totalPaginas}
                >Siguiente →</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>

    {confirm && (
      <ConfirmModal
        titulo={confirm.registro.Check_Supervisor ? '¿Quitar verificación?' : '¿Verificar registro?'}
        detalle={`${fmtFecha(confirm.registro.Title)}  •  ${confirm.registro.Conductor}  •  ${confirm.registro.Vehiculo_ID}`}
        labelConfirmar={confirm.registro.Check_Supervisor ? 'Sí, quitar' : 'Sí, verificar'}
        variante={confirm.registro.Check_Supervisor ? 'peligro' : 'exito'}
        onConfirm={confirmarCheck}
        onCancel={() => setConfirm(null)}
      />
    )}
    </>
  );
};

export default Historial;
