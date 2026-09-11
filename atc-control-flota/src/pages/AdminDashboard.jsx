import { useState, useEffect, useMemo, useRef } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, LabelList, Cell,
} from 'recharts';
import {
  getVehiculos, getConductores, getHistorialSupervisor,
  marcarCheck, guardarObsSupervisor, getEstadoDia,
  getSolicitudes, aprobarSolicitud, getMisSolicitudes,
} from '../api/graphApi';
import ConfirmModal   from '../components/ConfirmModal';
import RegistroForm   from '../components/RegistroForm';
import Historial      from '../components/Historial';
import SolicitudModal from '../components/SolicitudModal';
import { computeSaldos, presupuestosActivos } from '../utils/presupuesto';
import styles from './AdminDashboard.module.css';

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

const getPreset = (preset) => {
  const hoy    = new Date();
  const hoyStr = hoyISO();
  if (preset === 'hoy')    return { desde: hoyStr, hasta: hoyStr };
  if (preset === 'ayer')   { const d = new Date(hoy); d.setDate(hoy.getDate()-1); const s = d.toISOString().split('T')[0]; return { desde: s, hasta: s }; }
  if (preset === 'semana') { const ds = hoy.getDay(); const l = new Date(hoy); l.setDate(hoy.getDate()+(ds===0?-6:1-ds)); return { desde: l.toISOString().split('T')[0], hasta: hoyStr }; }
  if (preset === 'mes')    { const p = new Date(hoy.getFullYear(), hoy.getMonth(), 1); return { desde: p.toISOString().split('T')[0], hasta: hoyStr }; }
  return { desde: hoyStr, hasta: hoyStr };
};

const COLORES  = ['#1a3a6b','#3b82f6','#ef4444','#22c55e','#f97316','#8b5cf6','#14b8a6','#f59e0b','#ec4899','#6366f1'];
const DIAS_ES  = ['D','L','M','X','J','V','S'];
const DIAS_NOM = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const fmtDia   = (fecha) => { if (!fecha) return ''; const [y,m,d] = fecha.split('-').map(Number); return DIAS_ES[new Date(y,m-1,d).getDay()]; };
const fmtTooltipFecha = (f) => { if (!f) return f; const [y,m,d] = f.split('-').map(Number); return `${DIAS_NOM[new Date(y,m-1,d).getDay()]} — ${f}`; };

const MultiSelectVehiculos = ({ opciones, seleccionados, onChange }) => {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef();
  useEffect(() => {
    const fn = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);
  const toggle = (v) => onChange(seleccionados.includes(v) ? seleccionados.filter(x=>x!==v) : [...seleccionados, v]);
  const label = seleccionados.length === 0 ? 'Todos los vehículos'
    : seleccionados.length === 1 ? seleccionados[0]
    : `${seleccionados.length} vehículos`;
  return (
    <div ref={ref} style={{position:'relative'}}>
      <button type="button" className={styles.multiSelectBtn} onClick={()=>setAbierto(v=>!v)}>
        {label} ▾
      </button>
      {abierto && (
        <div className={styles.multiSelectDropdown}>
          <label className={styles.multiSelectItem}>
            <input type="checkbox" checked={seleccionados.length===0}
              onChange={()=>onChange([])} readOnly={seleccionados.length===0} />
            <span>Todos</span>
          </label>
          {opciones.map(v => (
            <label key={v} className={styles.multiSelectItem}>
              <input type="checkbox" checked={seleccionados.includes(v)} onChange={()=>toggle(v)} />
              <span>{v}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
};

const TooltipGalones = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div style={{background:'white',border:'1.5px solid #e0e4ed',borderRadius:8,padding:'10px 14px',fontSize:12,boxShadow:'0 4px 12px rgba(0,0,0,0.1)'}}>
      <p style={{margin:'0 0 6px',fontWeight:700,color:'#374151'}}>{fmtTooltipFecha(label)}</p>
      <p style={{margin:'3px 0',color:'#22c55e'}}>⛽ <strong>{d.galones} gal</strong></p>
      {d.kmRecarga > 0 && <p style={{margin:'3px 0',color:'#3b82f6'}}>📍 Km recarga: <strong>{d.kmRecarga.toLocaleString()} km</strong></p>}
      {d.costo > 0    && <p style={{margin:'3px 0',color:'#f97316'}}>💰 Costo: <strong>S/ {d.costo}</strong></p>}
    </div>
  );
};

const CustomKmTick = ({ x, y, payload }) => {
  const f = payload?.value || '';
  if (!f) return null;
  const [, m, d] = f.split('-');
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={0} dy={13} textAnchor="middle" fill="#374151" fontSize={10}>{`${d}/${m}`}</text>
      <text x={0} y={0} dy={26} textAnchor="middle" fill="#1a3a6b" fontSize={11} fontWeight={700}>{fmtDia(f)}</text>
    </g>
  );
};

const REG_CARDS = [
  { id: 'inicio',      icon: '🌅', label: 'Km Inicial',  desc: 'Registra el km al iniciar la jornada',  color: '#fef9c3', border: '#fde047', text: '#713f12', checkKey: 'tieneInicio' },
  { id: 'cierre',      icon: '🌆', label: 'Km Final',     desc: 'Registra el km al terminar la jornada', color: '#eff6ff', border: '#93c5fd', text: '#1e3a8a', checkKey: 'tieneCierre' },
  { id: 'combustible', icon: '⛽', label: 'Combustible',  desc: 'Registra una recarga de combustible',    color: '#fff7ed', border: '#fdba74', text: '#7c2d12', checkKey: 'tieneCombustible' },
  { id: 'historial',   icon: '📋', label: 'Historial',    desc: 'Revisa registros del conductor',         color: '#f0fdf4', border: '#86efac', text: '#14532d', checkKey: null },
];

const fmtFecha = (titulo) => {
  const raw = (titulo || '').split('_')[0];
  if (!raw) return '—';
  const [y, m, d] = raw.split('-');
  return `${d}/${m}/${y?.slice(2)}`;
};

const fmtFechaSol = (f) => {
  if (!f) return '—';
  const [y, m, d] = f.split('-');
  return d && m && y ? `${d}/${m}/${y}` : f;
};

const estadoVehiculo = (estado) => {
  if (!estado) return <span className={styles.badgeGris}>—</span>;
  if (estado === 'Disponible')        return <span className={styles.badgeVerde}>{estado}</span>;
  if (estado === 'En mantenimiento')  return <span className={styles.badgeAmarillo}>{estado}</span>;
  if (estado === 'Fuera de servicio') return <span className={styles.badgeRojo}>{estado}</span>;
  return <span className={styles.badgeGris}>{estado}</span>;
};

// ── Tarjeta compacta de registro ──────────────────────────────────────────────
const RegistroCard = ({ r, onVer, onCheck, checkeando, onQuickObs }) => {
  const kmOk    = r.Km_inicio != null && r.Km_final != null;
  const checked = !!r.Check_Supervisor;
  return (
    <div className={styles.registroCard} onClick={() => onVer(r)}>
      <div className={styles.registroFila}>
        <span className={styles.registroFecha}>{fmtFecha(r.Title)}</span>
        <span className={styles.registroConductor}>{(r.Conductor||'—').split(' ').slice(0,2).join(' ')}</span>
        <span className={styles.registroVehiculo}>{r.Vehiculo_ID||'—'}</span>
        <span className={styles.registroCheckCell} onClick={e => e.stopPropagation()}>
          <div style={{display:'flex',flexDirection:'column',gap:3,alignItems:'flex-end'}}>
            <button
              className={r.Observaciones_Supervisor ? styles.obsQuickBtnActive : styles.obsQuickBtn}
              onClick={() => onQuickObs(r)}
              title={r.Observaciones_Supervisor || 'Agregar observación'}
            >💬</button>
            {!kmOk ? <span className={styles.badgeGris} style={{fontSize:'0.65rem',padding:'2px 5px'}}>—</span>
              : checked
              ? <button className={styles.checkBtnDoneXs} onClick={()=>onCheck(r)} disabled={checkeando===r.id}>{checkeando===r.id?'…':'✓'}</button>
              : <button className={styles.checkBtnXs} onClick={()=>onCheck(r)} disabled={checkeando===r.id}>{checkeando===r.id?'…':'Check'}</button>
            }
          </div>
        </span>
      </div>
      <div className={styles.registroIconos}>
        {r.Km_inicio != null  && <span className={`${styles.ic} ${styles.icIni}`}>🌅 {r.Km_inicio.toLocaleString()}</span>}
        {r.Km_final  != null  && <span className={`${styles.ic} ${styles.icFin}`}>🌆 {r.Km_final.toLocaleString()}</span>}
        {kmOk && <span className={`${styles.ic} ${styles.icRec}`}>↗ {(r.Km_final - r.Km_inicio).toLocaleString()} km</span>}
        {r.Recarga_Combustible && <span className={`${styles.ic} ${styles.icComb}`}>⛽ {r.Galones ?? ''}gal</span>}
        {r.Observaciones       && <span className={`${styles.ic} ${styles.icObs}`}>📝</span>}
        {r.Observaciones_Supervisor && (
          <span className={`${styles.ic} ${styles.icSupObs}`}>
            💬 {r.Observaciones_Supervisor.slice(0,28)}{r.Observaciones_Supervisor.length>28?'…':''}
          </span>
        )}
      </div>
    </div>
  );
};

// ── Modal de detalle de registro ──────────────────────────────────────────────
const RegistroDetalleModal = ({ r, usuario, onClose, onCheck, checkeando, onSaveObs, autoEditObs = false }) => {
  const [obsTexto,  setObsTexto]  = useState(r.Observaciones_Supervisor || '');
  const [editObs,   setEditObs]   = useState(autoEditObs);
  const [guardando, setGuardando] = useState(false);
  const kmOk    = r.Km_inicio != null && r.Km_final != null;
  const checked = !!r.Check_Supervisor;

  const guardarObs = async () => {
    setGuardando(true);
    await onSaveObs(r.id, obsTexto, usuario.Title);
    setGuardando(false);
    setEditObs(false);
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.detalleSheet} onClick={e => e.stopPropagation()}>
        <div className={styles.detalleHeader}>
          <div>
            <p className={styles.detalleFecha}>{fmtFecha(r.Title)} — {r.Vehiculo_ID}</p>
            <p className={styles.detalleConductor}>{r.Conductor}</p>
            {r.Proyecto && <p className={styles.detalleProyecto}>📁 {r.Proyecto}</p>}
          </div>
          <button className={styles.detalleClose} onClick={onClose}>✕</button>
        </div>

        <div className={styles.detalleBody}>
          {(r.Km_inicio != null || r.Km_final != null) && (
            <div className={styles.detalleSec}>
              <p className={styles.detalleSecTit}>Kilometraje</p>
              <div className={styles.detalleGrid}>
                {r.Km_inicio != null && <div className={styles.detalleDato}><span>🌅 Km inicio</span><strong>{r.Km_inicio.toLocaleString()}</strong></div>}
                {r.Km_final  != null && <div className={styles.detalleDato}><span>🌆 Km final</span><strong>{r.Km_final.toLocaleString()}</strong></div>}
                {kmOk && <div className={styles.detalleDato}><span>Recorrido</span><strong>{(r.Km_final-r.Km_inicio).toLocaleString()} km</strong></div>}
              </div>
            </div>
          )}

          {r.Recarga_Combustible && (
            <div className={styles.detalleSec}>
              <p className={styles.detalleSecTit}>⛽ Combustible</p>
              <div className={styles.detalleGrid}>
                {r.Galones    != null && <div className={styles.detalleDato}><span>Galones</span><strong>{r.Galones}</strong></div>}
                {r.Costo      != null && <div className={styles.detalleDato}><span>Costo</span><strong>S/ {r.Costo}</strong></div>}
                {r.Km_recarga != null && <div className={styles.detalleDato}><span>Km recarga</span><strong>{r.Km_recarga.toLocaleString()}</strong></div>}
              </div>
            </div>
          )}

          {r.Observaciones && (
            <div className={styles.detalleSec}>
              <p className={styles.detalleSecTit}>📝 Observación del conductor</p>
              <p className={styles.detalleTexto}>{r.Observaciones}</p>
            </div>
          )}

          <div className={styles.detalleSec}>
            <div className={styles.detalleSecRow}>
              <p className={styles.detalleSecTit}>💬 Obs. supervisor</p>
              {!editObs && (
                <button className={styles.detalleEditBtn} onClick={() => setEditObs(true)}>
                  {r.Observaciones_Supervisor ? 'Editar' : '+ Agregar'}
                </button>
              )}
            </div>
            {editObs ? (
              <>
                <textarea className={styles.obsTextarea} rows={3} value={obsTexto}
                  onChange={e => setObsTexto(e.target.value)} autoFocus />
                <div className={styles.obsBotones}>
                  <button className={styles.btnCancelar} onClick={() => { setEditObs(false); setObsTexto(r.Observaciones_Supervisor||''); }}>Cancelar</button>
                  <button className={styles.btnGuardarObs} onClick={guardarObs} disabled={guardando}>{guardando?'Guardando…':'Guardar'}</button>
                </div>
              </>
            ) : (
              <p className={styles.detalleTexto} style={{ color: r.Observaciones_Supervisor ? '#374151' : '#94a3b8', fontStyle: r.Observaciones_Supervisor ? 'normal' : 'italic' }}>
                {r.Observaciones_Supervisor || 'Sin observación'}
                {r.Obs_Supervisor_Autor && <span style={{ color:'#94a3b8', fontSize:'0.75rem' }}> — {r.Obs_Supervisor_Autor}</span>}
              </p>
            )}
          </div>

          <div className={styles.detalleSec}>
            {!kmOk ? (
              <p className={styles.detalleTexto} style={{color:'#94a3b8',fontStyle:'italic'}}>Km inicio y final necesarios para verificar</p>
            ) : checked ? (
              <div>
                <p className={styles.detalleTexto} style={{color:'#15803d',fontWeight:700}}>✓ Verificado por {r.Check_Supervisor}</p>
                <button className={styles.checkBtnDone} style={{marginTop:8,width:'100%',padding:'10px'}}
                  onClick={() => onCheck(r)} disabled={checkeando === r.id}>
                  {checkeando===r.id?'…':'Quitar verificación'}
                </button>
              </div>
            ) : (
              <button className={styles.checkBtn} style={{width:'100%',padding:'12px'}}
                onClick={() => onCheck(r)} disabled={checkeando===r.id}>
                {checkeando===r.id?'…':'✓ Verificar registro'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Componente principal ──────────────────────────────────────────────────────
const AdminDashboard = ({ usuario, onLogout }) => {
  const [tab,        setTab]        = useState('dashboard');
  const [tabDash,    setTabDash]    = useState('hoy');
  const [tabHistMain, setTabHistMain] = useState('registros');
  const [tabGrafica, setTabGrafica] = useState('km');

  const [registros,    setRegistros]   = useState([]);
  const [conductores,  setConductores] = useState([]);
  const [vehiculos,    setVehiculos]   = useState([]);
  const [solicitudes,  setSolicitudes] = useState([]);
  const [cargando,     setCargando]    = useState(true);
  const [error,        setError]       = useState('');
  const [procesando,   setProcesando]  = useState(null);
  const [checkeando,  setCheckeando]  = useState(null);
  const [confirm,     setConfirm]     = useState(null);
  const [detalle,     setDetalle]     = useState(null);
  const [solicExp,        setSolicExp]        = useState(true);
  const [solicFechaHoy,   setSolicFechaHoy]   = useState(() => hoyISO());
  const [solicHistDesde,  setSolicHistDesde]  = useState('');
  const [solicHistHasta,  setSolicHistHasta]  = useState('');
  const [detalleAutoObs, setDetalleAutoObs] = useState(false);

  // Tab Registro
  const [regConductor,      setRegConductor]      = useState(null);
  const [regProyecto,       setRegProyecto]        = useState('');
  const [regVehiculo,       setRegVehiculo]        = useState(null);
  const [regVistaActiva,    setRegVistaActiva]     = useState(null);
  const [regEstado,         setRegEstado]          = useState({ tieneInicio: false, tieneCierre: false, tieneCombustible: false });
  const [regCargandoEstado, setRegCargandoEstado]  = useState(false);
  const [regRefresh,        setRegRefresh]         = useState(0);
  const [regSolicitudOpen,  setRegSolicitudOpen]   = useState(false);
  const [regKmAlert,        setRegKmAlert]         = useState(false);
  const [regMisSolicitudes, setRegMisSolicitudes]  = useState([]);

  // Filtros historial
  const [histProyecto,  setHistProyecto]  = useState('');
  const [histConductor, setHistConductor] = useState('');
  const [histPreset,    setHistPreset]    = useState('mes');
  const [histDesde,     setHistDesde]     = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`;
  });
  const [histHasta, setHistHasta] = useState(() => hoyISO());

  // Filtros dashboard (global — panel fijo, aplica a todos los sub-tabs de Dashboard)
  const [graficaFiltro,   setGraficaFiltro]  = useState({ preset: 'hoy', ...getPreset('hoy') });
  const [filtroProyecto,  setFiltroProyecto] = useState('');
  const [filtroVehiculos, setFiltroVehiculos] = useState([]);
  const [filtroConductor, setFiltroConductor] = useState('');
  const [excluidos,       setExcluidos]      = useState([]);
  const setGraficaPreset = (p) => setGraficaFiltro({ preset: p, ...getPreset(p) });

  // Cross-filter: click en un gráfico filtra el resto de la vista Analítica
  const [crossFilter, setCrossFilter] = useState(null); // { tipo: 'conductor'|'vehiculo'|'fecha', valor, label }
  const toggleCrossFilter = (tipo, valor, label) =>
    setCrossFilter(prev => (prev?.tipo === tipo && prev?.valor === valor) ? null : { tipo, valor, label });

  useEffect(() => {
    setExcluidos([]); setFiltroVehiculos([]); setCrossFilter(null);
  }, [graficaFiltro.desde, graficaFiltro.hasta, filtroProyecto]);

  useEffect(() => {
    setRegVehiculo(null);
    setRegVistaActiva(null);
    setRegEstado({ tieneInicio: false, tieneCierre: false, tieneCombustible: false });
  }, [regConductor?.id]);

  useEffect(() => {
    if (!regConductor || !regVehiculo) {
      setRegEstado({ tieneInicio: false, tieneCierre: false, tieneCombustible: false });
      return;
    }
    const placa = regVehiculo.Placa || regVehiculo.Title;
    setRegCargandoEstado(true);
    getEstadoDia(regConductor.Title, placa)
      .then(data => setRegEstado(data))
      .catch(() => {})
      .finally(() => setRegCargandoEstado(false));
  }, [regConductor?.id, regVehiculo?.id, regRefresh]);

  const proyectosSup = (usuario.Proyecto || '').split('-').map(p => p.trim()).filter(Boolean);

  const refrescarSolicitudes = () => {
    getSolicitudes().then(sols => {
      if (proyectosSup.length > 0) sols = sols.filter(s => proyectosSup.includes(s.Proyecto));
      setSolicitudes(sols);
    }).catch(() => {});
  };

  // Recarga el historial filtrando en servidor por el rango de fechas actual
  const refrescarRegistros = (desde, hasta) => {
    const d = desde ?? histDesde;
    const h = hasta ?? histHasta;
    setCargando(true);
    getHistorialSupervisor(d, h)
      .then(regs => {
        if (proyectosSup.length > 0)
          regs = regs.filter(r => proyectosSup.includes((r.Proyecto || '').split(' - ')[0].trim()));
        setRegistros(regs);
      })
      .catch(() => {})
      .finally(() => setCargando(false));
  };

  useEffect(() => {
    const desdeInicial = `${new Date().getFullYear()}-${String(new Date().getMonth()+1).padStart(2,'0')}-01`;
    const hastaInicial = hoyISO();
    Promise.all([getHistorialSupervisor(desdeInicial, hastaInicial), getConductores(), getVehiculos(), getSolicitudes()])
      .then(([regs, conds, vehs, sols]) => {
        if (proyectosSup.length > 0) {
          regs  = regs.filter(r  => proyectosSup.includes((r.Proyecto || '').split(' - ')[0].trim()));
          conds = conds.filter(c => proyectosSup.includes(c.Proyecto));
          vehs  = vehs.filter(v  => proyectosSup.includes(v.Proyecto));
        }
        if (proyectosSup.length > 0) {
          sols = sols.filter(s => proyectosSup.includes(s.Proyecto));
        }
        setRegistros(regs);
        setConductores(conds);
        setVehiculos(vehs);
        setSolicitudes(sols);
      })
      .catch(e => setError(e.message))
      .finally(() => setCargando(false));

    const intervalo = setInterval(refrescarSolicitudes, 90_000);
    window.addEventListener('focus', refrescarSolicitudes);
    return () => {
      clearInterval(intervalo);
      window.removeEventListener('focus', refrescarSolicitudes);
    };
  }, []);

  // Re-fetch registros cada vez que el supervisor entra a la pestaña historial
  useEffect(() => {
    if (tab === 'historial') refrescarRegistros();
  }, [tab]);

  // ── KPIs ──────────────────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const hoy = hoyISO();
    const now = new Date();
    const hoyRegs    = registros.filter(r => (r.Title||'').startsWith(hoy));
    const pendientes = registros.filter(r => !r.Check_Supervisor);
    const kmHoy      = hoyRegs.reduce((s,r) => s + (r.Km_inicio!=null&&r.Km_final!=null ? r.Km_final-r.Km_inicio : 0), 0);
    const costoMes   = registros
      .filter(r => { const d=new Date(r.createdDateTime); return d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear(); })
      .reduce((s,r) => s+(r.Costo||0), 0);
    return { hoy: hoyRegs.length, pendientes: pendientes.length, kmHoy, costoMes };
  }, [registros]);

  // ── Registros hoy ─────────────────────────────────────────────────────────
  const registrosHoy = useMemo(() => {
    const hoy = hoyISO();
    return registros
      .filter(r => {
        if (!(r.Title||'').startsWith(hoy)) return false;
        if (filtroProyecto  && r.Proyecto  !== filtroProyecto)  return false;
        if (filtroConductor && r.Conductor !== filtroConductor) return false;
        return true;
      })
      .sort((a,b) => (b.id||'').localeCompare(a.id||''));
  }, [registros, filtroProyecto, filtroConductor]);

  // ── Registros historial (filtro local secundario + orden) ────────────────
  const registrosHist = useMemo(() => {
    return registros
      .filter(r => {
        const fecha = (r.Title||'').split('_')[0];
        if (histDesde && fecha < histDesde) return false;
        if (histHasta && fecha > histHasta) return false;
        if (histProyecto  && r.Proyecto  !== histProyecto)  return false;
        if (histConductor && r.Conductor !== histConductor) return false;
        return true;
      })
      .sort((a,b) => {
        const fa = (a.Title||'').split('_')[0];
        const fb = (b.Title||'').split('_')[0];
        return fb.localeCompare(fa);
      });
  }, [registros, histDesde, histHasta, histProyecto, histConductor]);

  // Paginación del historial
  const [histPagina, setHistPagina] = useState(1);
  const HIST_POR_PAG = 50;
  const histTotalPags = Math.ceil(registrosHist.length / HIST_POR_PAG);
  const registrosHistPag = useMemo(
    () => registrosHist.slice((histPagina - 1) * HIST_POR_PAG, histPagina * HIST_POR_PAG),
    [registrosHist, histPagina]
  );
  useEffect(() => { setHistPagina(1); }, [registrosHist]);

  // ── Listas para filtros ───────────────────────────────────────────────────
  const proyectosDisp   = useMemo(() => [...new Set(registros.map(r=>r.Proyecto).filter(Boolean))].sort(), [registros]);
  const conductoresDisp = useMemo(() => [...new Set(registros.map(r=>r.Conductor).filter(Boolean))].sort(), [registros]);

  // Auto-set supervisor as the active "conductor" when entering registro tab
  useEffect(() => {
    if (tab === 'registro') setRegConductor(usuario);
  }, [tab]);

  // Reset vehicle when project changes
  useEffect(() => { setRegVehiculo(null); }, [regProyecto]);

  // Load supervisor's own solicitudes for the solicitud banner
  useEffect(() => {
    if (tab === 'registro' && usuario?.Title) {
      getMisSolicitudes(usuario.Title)
        .then(sols => setRegMisSolicitudes(sols))
        .catch(() => {});
    }
  }, [tab, usuario?.Title]);

  const regVehiculos = useMemo(() => {
    const pActivo = regProyecto || (proyectosSup.length === 1 ? proyectosSup[0] : '');
    return pActivo ? vehiculos.filter(v => v.Proyecto === pActivo) : vehiculos;
  }, [vehiculos, regProyecto, proyectosSup]);

  // ── Vehículos disponibles en el período/proyecto seleccionado ────────────
  const vehiculosDisp = useMemo(() => {
    const { desde, hasta } = graficaFiltro;
    return [...new Set(registros
      .filter(r => {
        const f = (r.Title||'').split('_')[0];
        if (!f || f < desde || f > hasta) return false;
        if (filtroProyecto && r.Proyecto !== filtroProyecto) return false;
        return !!r.Vehiculo_ID;
      })
      .map(r => r.Vehiculo_ID)
    )].sort();
  }, [registros, graficaFiltro, filtroProyecto]);

  // ── Registros filtrados por el panel global + cross-filter (base de la vista Analítica) ──
  const registrosAnalitica = useMemo(() => {
    const { desde, hasta } = graficaFiltro;
    return registros.filter(r => {
      const f = (r.Title||'').split('_')[0];
      if (!f || f < desde || f > hasta) return false;
      if (filtroProyecto  && r.Proyecto     !== filtroProyecto)  return false;
      if (filtroVehiculos.length > 0 && !filtroVehiculos.includes(r.Vehiculo_ID)) return false;
      if (filtroConductor && r.Conductor    !== filtroConductor) return false;
      if (crossFilter?.tipo === 'conductor' && r.Conductor   !== crossFilter.valor) return false;
      if (crossFilter?.tipo === 'vehiculo'  && r.Vehiculo_ID !== crossFilter.valor) return false;
      if (crossFilter?.tipo === 'fecha'     && f             !== crossFilter.valor) return false;
      return true;
    });
  }, [registros, graficaFiltro, filtroProyecto, filtroVehiculos, filtroConductor, crossFilter]);

  // ── Datos gráficas combustible ────────────────────────────────────────────
  const datosGraficas = useMemo(() => {
    const porDia = {};
    registrosAnalitica.forEach(r => {
      const fecha = (r.Title||'').split('_')[0];
      if(!r.Recarga_Combustible) return;
      if(!porDia[fecha]) porDia[fecha]={fecha,costo:0,galones:0,kmRecSum:0,kmRecCount:0};
      if(r.Costo)      porDia[fecha].costo    += r.Costo;
      if(r.Galones)    porDia[fecha].galones  += r.Galones;
      if(r.Km_recarga){ porDia[fecha].kmRecSum += r.Km_recarga; porDia[fecha].kmRecCount++; }
    });
    return Object.values(porDia)
      .map(d => ({ ...d, kmRecarga: d.kmRecCount > 0 ? Math.round(d.kmRecSum / d.kmRecCount) : 0 }))
      .sort((a,b)=>a.fecha.localeCompare(b.fecha));
  }, [registrosAnalitica]);

  // ── Datos gráfica km diario ───────────────────────────────────────────────
  const datosKm = useMemo(() => {
    const porDia = {};
    registrosAnalitica.forEach(r => {
      const fecha = (r.Title || '').split('_')[0];
      if (!porDia[fecha]) porDia[fecha] = { fecha, km: 0 };
      if (r.Km_inicio != null && r.Km_final != null)
        porDia[fecha].km += r.Km_final - r.Km_inicio;
    });
    return Object.values(porDia).sort((a, b) => a.fecha.localeCompare(b.fecha));
  }, [registrosAnalitica]);

  // ── Promedio km por día de semana ─────────────────────────────────────────
  const promedioSemana = useMemo(() => {
    const orden = [1,2,3,4,5,6,0]; // Lun→Dom
    const acum  = {};
    orden.forEach(i => { acum[i] = { km: 0, count: 0 }; });
    datosKm.forEach(d => {
      const [y,m,day] = d.fecha.split('-').map(Number);
      const dow = new Date(y,m-1,day).getDay();
      acum[dow].km    += d.km;
      acum[dow].count += 1;
    });
    return orden.map(i => ({
      dia:      DIAS_ES[i],
      nombre:   DIAS_NOM[i],
      promedio: acum[i].count > 0 ? Math.round(acum[i].km / acum[i].count) : 0,
      dias:     acum[i].count,
    }));
  }, [datosKm]);

  // ── Datos gráfica conductores ─────────────────────────────────────────────
  const datosConductor = useMemo(() => {
    const { desde, hasta } = graficaFiltro;
    const base = registrosAnalitica;
    const proyectos = [...new Set(
      registros.filter(r=>{const f=(r.Title||'').split('_')[0];return f&&f>=desde&&f<=hasta&&r.Proyecto;}).map(r=>r.Proyecto)
    )].sort();
    const todosConductores = [...new Set(base.map(r=>r.Conductor).filter(Boolean))].sort();
    const conductoresVis   = todosConductores.filter(c=>!excluidos.includes(c));
    const fechasSet = new Set();
    const porCF = {};
    base.forEach(r => {
      if(!r.Conductor||!conductoresVis.includes(r.Conductor)) return;
      const f=(r.Title||'').split('_')[0]; if(!f) return;
      fechasSet.add(f);
      if(!porCF[r.Conductor]) porCF[r.Conductor]={};
      if(r.Km_inicio!=null&&r.Km_final!=null)
        porCF[r.Conductor][f]=(porCF[r.Conductor][f]||0)+r.Km_final-r.Km_inicio;
    });
    const kmPorFecha = [...fechasSet].sort().map(f => {
      const e={fecha:f};
      conductoresVis.forEach(c=>{ e[c]=porCF[c]?.[f]??null; });
      return e;
    });
    const porConductor={};
    base.forEach(r=>{
      if(!r.Conductor||!conductoresVis.includes(r.Conductor)) return;
      if(!porConductor[r.Conductor]) porConductor[r.Conductor]={nombre:r.Conductor,km:0,dias:new Set()};
      if(r.Km_inicio!=null&&r.Km_final!=null){
        porConductor[r.Conductor].km+=r.Km_final-r.Km_inicio;
        const f=(r.Title||'').split('_')[0]; if(f) porConductor[r.Conductor].dias.add(f);
      }
    });
    const esPeriodo = desde!==hasta;
    const abrevNombre = (n) => {
      const p = n.trim().split(/\s+/);
      return p.length > 1 ? `${p[0]} ${p[1][0].toUpperCase()}` : p[0];
    };
    const lista = Object.values(porConductor)
      .map(c=>({conductor:c.nombre.split(' ')[0],nombre:c.nombre,nombreCorto:abrevNombre(c.nombre),km:c.km,dias:c.dias.size,promedio:c.dias.size>0?Math.round(c.km/c.dias.size):0}))
      .sort((a,b)=>b.km-a.km);
    return { lista, kmPorFecha, esPeriodo, todosConductores, conductoresVis, proyectos };
  }, [registrosAnalitica, graficaFiltro, excluidos]);

  // ── Ranking de vehículos (km, galones, costo) ─────────────────────────────
  const datosVehiculo = useMemo(() => {
    const porVehiculo = {};
    registrosAnalitica.forEach(r => {
      const v = r.Vehiculo_ID; if (!v) return;
      if (!porVehiculo[v]) porVehiculo[v] = { vehiculo: v, km: 0, galones: 0, costo: 0, dias: new Set() };
      if (r.Km_inicio != null && r.Km_final != null) {
        porVehiculo[v].km += r.Km_final - r.Km_inicio;
        const f = (r.Title||'').split('_')[0]; if (f) porVehiculo[v].dias.add(f);
      }
      if (r.Galones) porVehiculo[v].galones += r.Galones;
      if (r.Costo)   porVehiculo[v].costo   += r.Costo;
    });
    return Object.values(porVehiculo)
      .map(v => ({ ...v, dias: v.dias.size }))
      .sort((a,b) => b.km - a.km);
  }, [registrosAnalitica]);

  // ── Estado de la flota (catálogo de vehículos, filtrado solo por proyecto) ──
  const datosEstadoFlota = useMemo(() => {
    const base = filtroProyecto ? vehiculos.filter(v => v.Proyecto === filtroProyecto) : vehiculos;
    const porEstado = {};
    base.forEach(v => {
      const e = v.Estado || 'Sin estado';
      porEstado[e] = (porEstado[e] || 0) + 1;
    });
    const colorEstado = { 'Disponible':'#22c55e', 'En mantenimiento':'#f59e0b', 'Fuera de servicio':'#ef4444' };
    return Object.entries(porEstado).map(([estado, cantidad]) => ({ estado, cantidad, color: colorEstado[estado] || '#94a3b8' }));
  }, [vehiculos, filtroProyecto]);

  // ── Gasto por proyecto ────────────────────────────────────────────────────
  const datosGastoProyecto = useMemo(() => {
    const porProyecto = {};
    registrosAnalitica.forEach(r => {
      if (!r.Proyecto || !r.Costo) return;
      porProyecto[r.Proyecto] = (porProyecto[r.Proyecto] || 0) + r.Costo;
    });
    return Object.entries(porProyecto)
      .map(([proyecto, costo]) => ({ proyecto, costo: Math.round(costo * 100) / 100 }))
      .sort((a,b) => b.costo - a.costo);
  }, [registrosAnalitica]);

  // ── Gasto de km específico ────────────────────────────────────────────────
  const datosGastoKm = useMemo(() => {
    const { desde, hasta } = graficaFiltro;

    // Todos los registros con recarga (sin filtro de fecha para capturar la recarga anterior al período)
    const recargas = registros.filter(r =>
      r.Recarga_Combustible && r.Km_recarga && r.Galones &&
      (!filtroProyecto || r.Proyecto === filtroProyecto) &&
      (filtroVehiculos.length === 0 || filtroVehiculos.includes(r.Vehiculo_ID)) &&
      (!filtroConductor || r.Conductor === filtroConductor) &&
      (crossFilter?.tipo !== 'conductor' || r.Conductor === crossFilter.valor) &&
      (crossFilter?.tipo !== 'vehiculo'  || r.Vehiculo_ID === crossFilter.valor)
    );

    // Agrupar por vehículo y ordenar por km
    const porVehiculo = {};
    recargas.forEach(r => {
      const v = r.Vehiculo_ID; if (!v) return;
      if (!porVehiculo[v]) porVehiculo[v] = [];
      porVehiculo[v].push({
        fecha:   (r.Title||'').split('_')[0],
        galones: Number(r.Galones),
        km:      Number(r.Km_recarga),
      });
    });

    const vehiculos  = Object.keys(porVehiculo).sort();
    const porFecha   = {};

    vehiculos.forEach(v => {
      const recs = porVehiculo[v].sort((a,b) => a.km - b.km);
      for (let i = 1; i < recs.length; i++) {
        const prev = recs[i-1], curr = recs[i];
        const dKm = curr.km - prev.km;
        if (dKm <= 0) continue;
        const f = curr.fecha;
        if (f < desde || f > hasta) continue;
        const gasto = parseFloat((curr.galones / dKm).toFixed(6));
        if (!porFecha[f]) porFecha[f] = { fecha: f };
        porFecha[f][v] = gasto;
      }
    });

    const datos = Object.values(porFecha).sort((a,b) => a.fecha.localeCompare(b.fecha));

    // Regresión lineal por vehículo → línea de tendencia
    vehiculos.forEach(v => {
      const pts = datos
        .map((d, i) => d[v] != null ? { x: i, y: d[v] } : null)
        .filter(Boolean);
      if (pts.length < 2) return;
      const n   = pts.length;
      const sx  = pts.reduce((a,p) => a + p.x, 0);
      const sy  = pts.reduce((a,p) => a + p.y, 0);
      const sxy = pts.reduce((a,p) => a + p.x * p.y, 0);
      const sx2 = pts.reduce((a,p) => a + p.x * p.x, 0);
      const den = n * sx2 - sx * sx;
      if (den === 0) return;
      const slope     = (n * sxy - sx * sy) / den;
      const intercept = (sy - slope * sx) / n;
      datos.forEach((d, i) => {
        d[`${v}_trend`] = parseFloat((slope * i + intercept).toFixed(6));
      });
    });

    return { datos, vehiculos };
  }, [registros, graficaFiltro, filtroProyecto, filtroVehiculos, filtroConductor, crossFilter]);

  // ── Precio por km ─────────────────────────────────────────────────────────
  const datosPrecioKm = useMemo(() => {
    const { desde, hasta } = graficaFiltro;

    const recargas = registros.filter(r =>
      r.Recarga_Combustible && r.Km_recarga && r.Costo &&
      (!filtroProyecto || r.Proyecto === filtroProyecto) &&
      (filtroVehiculos.length === 0 || filtroVehiculos.includes(r.Vehiculo_ID)) &&
      (!filtroConductor || r.Conductor === filtroConductor) &&
      (crossFilter?.tipo !== 'conductor' || r.Conductor === crossFilter.valor) &&
      (crossFilter?.tipo !== 'vehiculo'  || r.Vehiculo_ID === crossFilter.valor)
    );

    const porVehiculo = {};
    recargas.forEach(r => {
      const v = r.Vehiculo_ID; if (!v) return;
      if (!porVehiculo[v]) porVehiculo[v] = [];
      porVehiculo[v].push({
        fecha:  (r.Title||'').split('_')[0],
        costo:  Number(r.Costo),
        km:     Number(r.Km_recarga),
      });
    });

    const vehiculos = Object.keys(porVehiculo).sort();
    const porFecha  = {};

    vehiculos.forEach(v => {
      const recs = porVehiculo[v].sort((a,b) => a.km - b.km);
      for (let i = 1; i < recs.length; i++) {
        const prev = recs[i-1], curr = recs[i];
        const dKm = curr.km - prev.km;
        if (dKm <= 0) continue;
        const f = curr.fecha;
        if (f < desde || f > hasta) continue;
        const precio = parseFloat((curr.costo / dKm).toFixed(4));
        if (!porFecha[f]) porFecha[f] = { fecha: f };
        porFecha[f][v] = precio;
      }
    });

    const datos = Object.values(porFecha).sort((a,b) => a.fecha.localeCompare(b.fecha));

    // Regresión lineal por vehículo
    vehiculos.forEach(v => {
      const pts = datos
        .map((d, i) => d[v] != null ? { x: i, y: d[v] } : null)
        .filter(Boolean);
      if (pts.length < 2) return;
      const n   = pts.length;
      const sx  = pts.reduce((a,p) => a + p.x, 0);
      const sy  = pts.reduce((a,p) => a + p.y, 0);
      const sxy = pts.reduce((a,p) => a + p.x * p.y, 0);
      const sx2 = pts.reduce((a,p) => a + p.x * p.x, 0);
      const den = n * sx2 - sx * sx;
      if (den === 0) return;
      const slope     = (n * sxy - sx * sy) / den;
      const intercept = (sy - slope * sx) / n;
      datos.forEach((d, i) => {
        d[`${v}_trend`] = parseFloat((slope * i + intercept).toFixed(4));
      });
    });

    return { datos, vehiculos };
  }, [registros, graficaFiltro, filtroProyecto, filtroVehiculos, filtroConductor, crossFilter]);

  // ── Preset historial ──────────────────────────────────────────────────────
  const aplicarPresetHist = (preset) => {
    setHistPreset(preset);
    if (preset === 'todo') { setHistDesde(''); setHistHasta(''); return; }
    const { desde, hasta } = getPreset(preset);
    setHistDesde(desde);
    setHistHasta(hasta);
  };

  // ── Descarga PDF ──────────────────────────────────────────────────────────
  const descargarPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.setTextColor(26, 58, 107);
    doc.text('ATC Móvil — Historial de Registros', 14, 16);
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    let y = 26;
    doc.text(`Supervisor: ${usuario.Title}`, 14, y); y += 6;
    if (proyectosSup.length > 0) { doc.text(`Proyecto${proyectosSup.length > 1 ? 's' : ''}: ${proyectosSup.join(', ')}`, 14, y); y += 6; }
    const periodo = histDesde && histHasta
      ? `${histDesde}  al  ${histHasta}`
      : histDesde ? `Desde ${histDesde}` : histHasta ? `Hasta ${histHasta}` : 'Todo el período';
    doc.text(`Período: ${periodo}`, 14, y); y += 6;
    if (histConductor) { doc.text(`Conductor: ${histConductor}`, 14, y); y += 6; }
    doc.text(
      `Generado: ${new Date().toLocaleDateString('es-PE', { day:'2-digit', month:'long', year:'numeric' })}  •  ${registrosHist.length} registros`,
      14, y
    ); y += 6;
    autoTable(doc, {
      startY: y + 2,
      head: [['Fecha','Conductor','Vehículo','Proyecto','Km Ini','Km Fin','Recorrido','Gal','Costo S/','Observación','✓']],
      body: registrosHist.map(r => {
        const kmOk = r.Km_inicio != null && r.Km_final != null;
        return [
          fmtFecha(r.Title),
          (r.Conductor||'—').split(' ').slice(0,2).join(' '),
          r.Vehiculo_ID||'—',
          r.Proyecto||'—',
          r.Km_inicio != null ? r.Km_inicio.toLocaleString() : '—',
          r.Km_final  != null ? r.Km_final.toLocaleString()  : '—',
          kmOk ? `${(r.Km_final - r.Km_inicio).toLocaleString()} km` : '—',
          r.Galones != null ? String(r.Galones) : '—',
          r.Costo ? `S/ ${r.Costo}` : '—',
          r.Observaciones || '',
          r.Check_Supervisor ? '✓' : '',
        ];
      }),
      styles:             { fontSize: 7, cellPadding: 2 },
      headStyles:         { fillColor: [26, 58, 107], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [245, 248, 255] },
      columnStyles: {
        0:  { cellWidth: 18 },
        1:  { cellWidth: 34 },
        2:  { cellWidth: 22 },
        3:  { cellWidth: 34 },
        4:  { cellWidth: 17, halign: 'right' },
        5:  { cellWidth: 17, halign: 'right' },
        6:  { cellWidth: 22, halign: 'right' },
        7:  { cellWidth: 12, halign: 'center' },
        8:  { cellWidth: 18, halign: 'right' },
        9:  { cellWidth: 'auto' },
        10: { cellWidth: 10, halign: 'center' },
      },
      margin: { left: 14, right: 14 },
    });
    doc.save(`historial_${proyectosSup.join('-')||'ATC'}_${hoyISO()}.pdf`);
  };

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleSolicitud = async (sol, accion) => {
    setProcesando(sol.id);
    try {
      await aprobarSolicitud(sol.id, accion, usuario.Title, sol.Monto, sol.Placa, sol.Conductor);
      // Optimistic update inmediato
      setSolicitudes(prev => prev.map(s =>
        s.id === sol.id
          ? { ...s, Estado: accion === 'aprobar' ? 'Aprobado' : 'Rechazado', Supervisor: accion === 'aprobar' ? usuario.Title : s.Supervisor }
          : s
      ));
      // Refresh desde servidor para reflejar cualquier cambio de estado adicional
      refrescarSolicitudes();
    } catch { alert('Error al procesar la solicitud'); }
    finally  { setProcesando(null); }
  };

  const handleCheck    = (r) => setConfirm({ registro: r });
  const handleQuickObs = (r) => { setDetalle(r); setDetalleAutoObs(true); };

  const confirmarCheck = async () => {
    const r = confirm.registro;
    setConfirm(null);
    setCheckeando(r.id);
    const estaChecked = !!r.Check_Supervisor;
    try {
      await marcarCheck(r.id, !estaChecked, estaChecked ? '' : usuario.Title);
      const upd = { Check: !estaChecked, Check_Supervisor: estaChecked?'':usuario.Title };
      setRegistros(prev => prev.map(x => x.id===r.id ? {...x,...upd} : x));
      if (detalle?.id === r.id) setDetalle(prev => ({...prev,...upd}));
    } catch { alert('Error al actualizar el check'); }
    finally  { setCheckeando(null); }
  };

  const handleSaveObs = async (id, texto, supervisor) => {
    try {
      await guardarObsSupervisor(id, texto, supervisor);
      const upd = { Observaciones_Supervisor: texto, Obs_Supervisor_Autor: supervisor };
      setRegistros(prev => prev.map(x => x.id===id ? {...x,...upd} : x));
      if (detalle?.id === id) setDetalle(prev => ({...prev,...upd}));
    } catch { alert('Error al guardar la observación'); }
  };

  if (cargando) return <div className={styles.page}><div className={styles.center}>Cargando panel…</div></div>;

  if (tab === 'registro' && regVistaActiva) {
    const volverAlPanel = () => { setRegVistaActiva(null); setRegRefresh(n => n + 1); };
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            <img src="/ATC_LOGO_supervisor.png" alt="ATC" className={styles.navLogo} />
            <div>
              <p className={styles.headerTitle}>Registrando como supervisor</p>
              <p className={styles.headerSub}>{usuario.Title}{regProyecto ? ` · ${regProyecto}` : ''}</p>
            </div>
          </div>
          <div className={styles.headerRight}>
            <button className={styles.backBtn} onClick={volverAlPanel}>← Volver al panel</button>
            <button className={styles.logoutBtn} onClick={onLogout}>Salir</button>
          </div>
        </header>
        {regVistaActiva === 'historial'
          ? <Historial usuario={usuario} vehiculoSeleccionado={regVehiculo} esSupervisor={false} />
          : <RegistroForm
              usuario={{ ...usuario, Proyecto: regProyecto || proyectosSup[0] || usuario.Proyecto }}
              accion={regVistaActiva}
              vehiculoInicial={regVehiculo}
              onVolver={volverAlPanel}
            />
        }
      </div>
    );
  }

  return (
    <>
    <div className={styles.page}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <img src="/ATC_LOGO_supervisor.png" alt="ATC" className={styles.navLogo} />
          <div>
            <p className={styles.headerTitle}>Panel de Supervisor</p>
            <p className={styles.headerSub}>{proyectosSup.length > 0 ? `Proyecto${proyectosSup.length > 1 ? 's' : ''}: ${proyectosSup.join(' · ')}` : 'ATC Control de Flota'}</p>
          </div>
        </div>
        <div className={styles.headerRight}>
          <span className={styles.supervisorName}>{usuario.Title}</span>
          <button className={styles.logoutBtn} onClick={onLogout}>Salir</button>
        </div>
      </header>

      <div className={styles.body}>
        {error && <div className={styles.errorBox}>⚠ {error}</div>}

        {/* Tabs principales — Gráficas ahora es sub-tab de Historial */}
        <div className={styles.tabs}>
          {[['dashboard','🏠 Dashboard'],['historial','📋 Historial'],['registro','✏️ Registro']].map(([id,label]) => (
            <button key={id} className={`${styles.tab} ${tab===id?styles.tabActive:''}`} onClick={()=>setTab(id)}>{label}</button>
          ))}
        </div>

        {/* ════════════ DASHBOARD ════════════ */}
        {tab === 'dashboard' && (
          <>
            <div className={styles.kpiGrid}>
              <div className={styles.kpiCard}><p className={styles.kpiValor}>{kpis.hoy}</p><p className={styles.kpiLabel}>Registros hoy</p></div>
              <div className={`${styles.kpiCard} ${styles.kpiCardWarn}`}><p className={styles.kpiValor}>{kpis.pendientes}</p><p className={styles.kpiLabel}>Sin verificar</p></div>
              <div className={`${styles.kpiCard} ${styles.kpiCardGreen}`}><p className={styles.kpiValor}>{kpis.kmHoy.toLocaleString()}</p><p className={styles.kpiLabel}>Km hoy</p></div>
              <div className={`${styles.kpiCard} ${styles.kpiCardPurple}`}><p className={styles.kpiValor}>S/ {kpis.costoMes.toLocaleString('es-PE',{minimumFractionDigits:2})}</p><p className={styles.kpiLabel}>Gasto mes</p></div>
            </div>

            <div className={styles.subTabs}>
              {[['hoy','📅 Actividad'],['analitica','📊 Analítica'],['conductores','👤 Conductores'],['vehiculos','🚗 Vehículos']].map(([id,label]) => (
                <button key={id} className={`${styles.subTab} ${tabDash===id?styles.subTabActive:''}`} onClick={()=>setTabDash(id)}>{label}</button>
              ))}
            </div>

            {/* ── Panel de filtros fijo — aplica a toda la pestaña Dashboard ── */}
            <div className={styles.filtrosPanelSticky}>
              <div className={styles.rangoFechaRow}>
                <div className={styles.rangoFechaItem}>
                  <span className={styles.rangoFechaLabel}>Desde</span>
                  <input type="date" className={styles.filtroInput} value={graficaFiltro.desde}
                    max={graficaFiltro.hasta}
                    onChange={e=>setGraficaFiltro(prev=>({...prev,preset:'custom',desde:e.target.value}))} />
                </div>
                <div className={styles.rangoFechaItem}>
                  <span className={styles.rangoFechaLabel}>Hasta</span>
                  <input type="date" className={styles.filtroInput} value={graficaFiltro.hasta}
                    min={graficaFiltro.desde} max={hoyISO()}
                    onChange={e=>setGraficaFiltro(prev=>({...prev,preset:'custom',hasta:e.target.value}))} />
                </div>
                <div className={styles.rangoFechaItem}>
                  <span className={styles.rangoFechaLabel}>Proyecto</span>
                  <select className={styles.filtroSelect} value={filtroProyecto} onChange={e=>setFiltroProyecto(e.target.value)}>
                    <option value="">Todos</option>
                    {proyectosDisp.map(p=><option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div className={styles.rangoFechaItem}>
                  <span className={styles.rangoFechaLabel}>Conductor</span>
                  <select className={styles.filtroSelect} value={filtroConductor} onChange={e=>setFiltroConductor(e.target.value)}>
                    <option value="">Todos</option>
                    {conductoresDisp.map(c=><option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className={styles.rangoFechaItem}>
                  <span className={styles.rangoFechaLabel}>Vehículo</span>
                  <MultiSelectVehiculos
                    opciones={vehiculosDisp}
                    seleccionados={filtroVehiculos}
                    onChange={setFiltroVehiculos}
                  />
                </div>
              </div>
              {crossFilter && (
                <div className={styles.crossFilterChip}>
                  Filtrado por: <strong>{crossFilter.label}</strong>
                  <button onClick={() => setCrossFilter(null)}>✕</button>
                </div>
              )}
            </div>

            {tabDash === 'hoy' && (
              <>
                <div className={styles.filtros} style={{marginBottom:12}}>
                  <span className={styles.conteo}>{registrosHoy.length} registros hoy</span>
                </div>
                {registrosHoy.length === 0
                  ? <p className={styles.vacio}>Sin registros hoy.</p>
                  : (
                    <>
                      <div className={`${styles.tablaWrapper} ${styles.desktopOnly}`}>
                        <table className={styles.tabla}>
                          <thead><tr><th>Fecha</th><th>Conductor</th><th>Vehículo</th><th>Proyecto</th><th>Registros</th><th>Check</th></tr></thead>
                          <tbody>
                            {registrosHoy.map(r => {
                              const kmOk = r.Km_inicio != null && r.Km_final != null;
                              const checked = !!r.Check_Supervisor;
                              return (
                                <tr key={r.id} className={checked ? styles.rowVerificado : ''} style={{cursor:'pointer'}} onClick={() => setDetalle(r)}>
                                  <td><strong>{fmtFecha(r.Title)}</strong></td>
                                  <td>{(r.Conductor||'—').split(' ').slice(0,2).join(' ')}</td>
                                  <td>{r.Vehiculo_ID||'—'}</td>
                                  <td style={{fontSize:'0.78rem',color:'#64748b'}}>{r.Proyecto||'—'}</td>
                                  <td>
                                    <div className={styles.registroIconos}>
                                      {r.Km_inicio != null && <span className={`${styles.ic} ${styles.icIni}`}>🌅 {r.Km_inicio.toLocaleString()}</span>}
                                      {r.Km_final  != null && <span className={`${styles.ic} ${styles.icFin}`}>🌆 {r.Km_final.toLocaleString()}</span>}
                                      {kmOk && <span className={`${styles.ic} ${styles.icRec}`}>↗ {(r.Km_final - r.Km_inicio).toLocaleString()} km</span>}
                                      {r.Recarga_Combustible && <span className={`${styles.ic} ${styles.icComb}`}>⛽ {r.Galones ?? ''}gal</span>}
                                      {r.Observaciones && <span className={`${styles.ic} ${styles.icObs}`}>📝</span>}
                                      {r.Observaciones_Supervisor && (
                                        <span className={`${styles.ic} ${styles.icSupObs}`}>
                                          💬 {r.Observaciones_Supervisor.slice(0,25)}{r.Observaciones_Supervisor.length>25?'…':''}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td onClick={e => e.stopPropagation()}>
                                    <div style={{display:'flex',gap:5,alignItems:'center',justifyContent:'flex-end'}}>
                                      <button
                                        className={r.Observaciones_Supervisor ? styles.obsQuickBtnActive : styles.obsQuickBtn}
                                        onClick={() => handleQuickObs(r)}
                                        title={r.Observaciones_Supervisor || 'Agregar observación'}
                                      >💬</button>
                                      {!kmOk
                                        ? <span className={styles.badgeGris} style={{fontSize:'0.65rem',padding:'2px 5px'}}>—</span>
                                        : checked
                                        ? <button className={styles.checkBtnDoneXs} onClick={() => handleCheck(r)} disabled={checkeando === r.id}>{checkeando === r.id ? '…' : '✓'}</button>
                                        : <button className={styles.checkBtnXs} onClick={() => handleCheck(r)} disabled={checkeando === r.id}>{checkeando === r.id ? '…' : 'Check'}</button>
                                      }
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <div className={styles.mobileOnly}>
                        {registrosHoy.map(r => (
                          <RegistroCard key={r.id} r={r} onVer={setDetalle} onCheck={handleCheck} checkeando={checkeando} onQuickObs={handleQuickObs} />
                        ))}
                      </div>
                    </>
                  )
                }

                {/* ── Solicitudes pendientes (todas las En espera) ── */}
                {(() => {
                  const pendientes = solicitudes
                    .filter(s =>
                      s.Estado === 'En espera' &&
                      (!filtroProyecto  || s.Proyecto  === filtroProyecto) &&
                      (!filtroConductor || s.Conductor === filtroConductor)
                    )
                    .sort((a, b) => (a.Fecha_Solicitud || '').localeCompare(b.Fecha_Solicitud || ''));
                  if (solicitudes.filter(s => s.Estado === 'En espera').length === 0) return null;
                  return (
                    <div style={{marginTop:16, borderRadius:10, overflow:'hidden', boxShadow:'0 1px 6px rgba(0,0,0,0.08)'}}>
                      <div className={styles.solicHeader} onClick={() => setSolicExp(v => !v)}>
                        <span className={styles.solicHeaderTitle}>
                          💰 Solicitudes pendientes
                          {pendientes.length > 0 && <span className={styles.solicCount}>{pendientes.length}</span>}
                        </span>
                        <span className={styles.solicToggle}>{solicExp ? '▲' : '▼'}</span>
                      </div>
                      {solicExp && (
                        <>
                          {pendientes.length === 0
                            ? <p style={{textAlign:'center',padding:'16px',color:'#94a3b8',fontSize:'0.85rem',background:'#fff',margin:0}}>
                                Sin solicitudes pendientes.
                              </p>
                            : (
                              <div className={styles.tablaWrapper} style={{borderRadius:'0 0 10px 10px', boxShadow:'none'}}>
                                <table className={styles.tabla}>
                                  <thead>
                                    <tr style={{background:'#fef3c7'}}>
                                      <th style={{color:'#92400e'}}>Fecha solicitud</th>
                                      <th style={{color:'#92400e'}}>Conductor</th>
                                      <th style={{color:'#92400e'}}>Placa</th>
                                      <th style={{color:'#92400e'}}>Monto</th>
                                      <th style={{color:'#92400e'}} className={styles.desktopOnly}>Km Inicio</th>
                                      <th style={{color:'#92400e'}}>Acciones</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {pendientes.map(sol => (
                                      <tr key={sol.id}>
                                        <td style={{fontSize:'0.78rem',color:'#92400e',whiteSpace:'nowrap',fontWeight:600}}>
                                          {sol.Fecha_Solicitud ? new Date(sol.Fecha_Solicitud + 'T00:00:00').toLocaleDateString('es-PE', {day:'2-digit',month:'2-digit',year:'numeric'}) : '—'}
                                        </td>
                                        <td><strong>{(sol.Conductor||'').split(' ').slice(0,2).join(' ')}</strong></td>
                                        <td>{sol.Placa}</td>
                                        <td><strong>S/ {Number(sol.Monto).toLocaleString('es-PE',{minimumFractionDigits:2})}</strong></td>
                                        <td className={styles.desktopOnly} style={{fontSize:'0.78rem',color:'#64748b'}}>
                                          {sol.Km_Inicio_Dia != null ? sol.Km_Inicio_Dia.toLocaleString() + ' km' : '—'}
                                        </td>
                                        <td onClick={e => e.stopPropagation()}>
                                          <div style={{display:'flex', gap:5}}>
                                            <button className={styles.checkBtnXs} style={{background:'#15803d'}}
                                              onClick={() => handleSolicitud(sol, 'aprobar')}
                                              disabled={procesando === sol.id}>
                                              {procesando === sol.id ? '…' : 'Aprobar'}
                                            </button>
                                            <button className={styles.checkBtnXs} style={{background:'#b91c1c'}}
                                              onClick={() => handleSolicitud(sol, 'rechazar')}
                                              disabled={procesando === sol.id}>
                                              {procesando === sol.id ? '…' : 'Rechazar'}
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )
                          }
                        </>
                      )}
                    </div>
                  );
                })()}
              </>
            )}

            {tabDash === 'analitica' && (
              <>
                <div className={styles.subTabs}>
                  {[['km','📏 Km Diario'],['combustible','⛽ Combustible'],['conductor','👤 Por Conductor'],['flota','🚚 Flota']].map(([id,label]) => (
                    <button key={id} className={`${styles.subTab} ${tabGrafica===id?styles.subTabActive:''}`} onClick={()=>setTabGrafica(id)}>{label}</button>
                  ))}
                </div>

                {tabGrafica === 'km' && (
                  <>
                    <div className={styles.graficaCard}>
                      <p className={styles.seccionTitulo}>Km recorridos por día</p>
                      <p style={{fontSize:11,color:'#94a3b8',margin:'0 0 4px'}}>Click en una barra para filtrar el resto de la vista por ese día.</p>
                      {datosKm.length===0 ? <p className={styles.vacio}>Sin datos para el período seleccionado.</p> : (
                        <ResponsiveContainer width="100%" height={260}>
                          <BarChart data={datosKm} margin={{top:22,right:10,left:10,bottom:10}}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                            <XAxis dataKey="fecha" tick={<CustomKmTick />} height={45} />
                            <YAxis tick={{fontSize:10}} unit=" km"
                              label={{value:'Km',angle:-90,position:'insideLeft',offset:10,style:{fontSize:10,fill:'#888'}}} />
                            <Tooltip labelFormatter={fmtTooltipFecha} formatter={v=>[`${v.toLocaleString()} km`,'Recorrido']} />
                            <Bar dataKey="km" name="Km" fill="#1a3a6b" radius={[4,4,0,0]} cursor="pointer"
                              onClick={(data) => toggleCrossFilter('fecha', data.fecha, fmtTooltipFecha(data.fecha))}>
                              <LabelList dataKey="km" position="top" style={{fontSize:9,fill:'#374151'}}
                                formatter={v=>v>0?v.toLocaleString():''} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>

                    {datosKm.length > 1 && (
                      <div className={styles.graficaCard}>
                        <p className={styles.graficaTitulo}>Promedio de km por día de semana</p>
                        <ResponsiveContainer width="100%" height={210}>
                          <BarChart data={promedioSemana} margin={{top:22,right:10,left:10,bottom:5}}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                            <XAxis dataKey="dia" tick={{fontSize:13,fontWeight:700}} />
                            <YAxis tick={{fontSize:10}} unit=" km"
                              label={{value:'Prom. km',angle:-90,position:'insideLeft',offset:14,style:{fontSize:9,fill:'#888'}}} />
                            <Tooltip
                              formatter={(v,_,p)=>[`${v.toLocaleString()} km (${p.payload.dias} día${p.payload.dias!==1?'s':''})`,p.payload.nombre]}
                              labelFormatter={()=>''} />
                            <Bar dataKey="promedio" name="Promedio km" fill="#3b82f6" radius={[4,4,0,0]}>
                              <LabelList dataKey="promedio" position="top" style={{fontSize:9,fill:'#374151'}}
                                formatter={v=>v>0?v.toLocaleString():''} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </>
                )}

                {tabGrafica === 'combustible' && (
                  datosGraficas.length === 0
                    ? <p className={styles.vacio}>Sin registros de combustible para el período seleccionado.</p>
                    : <>
                      {/* Galones */}
                      <div className={styles.graficaCard}>
                        <p className={styles.seccionTitulo}>Galones cargados por día</p>
                        <p style={{fontSize:11,color:'#94a3b8',margin:'0 0 4px'}}>Click en una barra para filtrar el resto de la vista por ese día.</p>
                        <ResponsiveContainer width="100%" height={240}>
                          <BarChart data={datosGraficas} margin={{top:22,right:10,left:10,bottom:10}}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                            <XAxis dataKey="fecha" tick={<CustomKmTick />} height={45} />
                            <YAxis tick={{fontSize:10}} unit=" gal"
                              label={{value:'Gal',angle:-90,position:'insideLeft',offset:10,style:{fontSize:10,fill:'#888'}}} />
                            <Tooltip content={<TooltipGalones />} />
                            <Bar dataKey="galones" name="Galones" fill="#22c55e" radius={[4,4,0,0]} cursor="pointer"
                              onClick={(data) => toggleCrossFilter('fecha', data.fecha, fmtTooltipFecha(data.fecha))}>
                              <LabelList dataKey="galones" position="top" style={{fontSize:9,fill:'#374151'}}
                                formatter={v=>v>0?`${v} gal`:''} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>

                      {/* Gasto km específico */}
                      <div className={styles.graficaCard}>
                        <p className={styles.seccionTitulo}>Gasto de km específico (gal/km)</p>
                        <p style={{fontSize:11,color:'#94a3b8',margin:'0 0 12px'}}>
                          Gal cargados ÷ (Km actual − Km anterior) · por vehículo
                        </p>
                        {datosGastoKm.datos.length === 0
                          ? <p className={styles.vacio}>Sin suficientes recargas consecutivas. Amplía el rango de fechas.</p>
                          : (
                            <ResponsiveContainer width="100%" height={260}>
                              <LineChart data={datosGastoKm.datos} margin={{top:10,right:20,left:16,bottom:10}}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                                <XAxis dataKey="fecha" tick={<CustomKmTick />} height={45} />
                                <YAxis tick={{fontSize:10}} tickFormatter={v=>v.toFixed(4)}
                                  label={{value:'gal/km',angle:-90,position:'insideLeft',offset:18,style:{fontSize:9,fill:'#888'}}} />
                                <Tooltip labelFormatter={fmtTooltipFecha}
                                  formatter={(v,name)=>[`${Number(v).toFixed(5)} gal/km`, name]} />
                                <Legend wrapperStyle={{fontSize:11,paddingTop:8}} />
                                {datosGastoKm.vehiculos.map((v,i) => (
                                  <Line key={v} type="monotone" dataKey={v} name={v}
                                    stroke={COLORES[i%COLORES.length]} strokeWidth={2}
                                    dot={{r:4}} activeDot={{r:6}} connectNulls={true} />
                                ))}
                                {datosGastoKm.vehiculos.map((v,i) => (
                                  <Line key={`${v}_trend`} type="linear" dataKey={`${v}_trend`}
                                    name={`${v} tendencia`}
                                    stroke={COLORES[i%COLORES.length]} strokeWidth={1.5}
                                    strokeDasharray="6 3" dot={false} activeDot={false}
                                    legendType="none" connectNulls={true} />
                                ))}
                              </LineChart>
                            </ResponsiveContainer>
                          )
                        }
                      </div>

                      {/* Precio por km */}
                      <div className={styles.graficaCard}>
                        <p className={styles.seccionTitulo}>Precio por km (S/·km)</p>
                        <p style={{fontSize:11,color:'#94a3b8',margin:'0 0 12px'}}>
                          Costo cargado ÷ (Km actual − Km anterior) · por vehículo
                        </p>
                        {datosPrecioKm.datos.length === 0
                          ? <p className={styles.vacio}>Sin suficientes recargas con costo registrado. Amplía el rango de fechas.</p>
                          : (
                            <ResponsiveContainer width="100%" height={260}>
                              <LineChart data={datosPrecioKm.datos} margin={{top:10,right:20,left:20,bottom:10}}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                                <XAxis dataKey="fecha" tick={<CustomKmTick />} height={45} />
                                <YAxis tick={{fontSize:10}} tickFormatter={v=>`S/${v.toFixed(2)}`}
                                  label={{value:'S/·km',angle:-90,position:'insideLeft',offset:22,style:{fontSize:9,fill:'#888'}}} />
                                <Tooltip labelFormatter={fmtTooltipFecha}
                                  formatter={(v,name)=>[`S/ ${Number(v).toFixed(4)} / km`, name]} />
                                <Legend wrapperStyle={{fontSize:11,paddingTop:8}} />
                                {datosPrecioKm.vehiculos.map((v,i) => (
                                  <Line key={v} type="monotone" dataKey={v} name={v}
                                    stroke={COLORES[i%COLORES.length]} strokeWidth={2}
                                    dot={{r:4}} activeDot={{r:6}} connectNulls={true} />
                                ))}
                                {datosPrecioKm.vehiculos.map((v,i) => (
                                  <Line key={`${v}_trend`} type="linear" dataKey={`${v}_trend`}
                                    stroke={COLORES[i%COLORES.length]} strokeWidth={1.5}
                                    strokeDasharray="6 3" dot={false} activeDot={false}
                                    legendType="none" connectNulls={true} />
                                ))}
                              </LineChart>
                            </ResponsiveContainer>
                          )
                        }
                      </div>
                    </>
                )}

                {tabGrafica === 'conductor' && (
                  <>
                    <div className={styles.graficaCard}>
                      {datosConductor.todosConductores.length > 0 && (
                        <div className={styles.conductorChips}>
                          {datosConductor.todosConductores.map((c,i) => {
                            const vis = !excluidos.includes(c);
                            return (
                              <button key={c}
                                className={`${styles.conductorChip} ${vis?styles.conductorChipOn:styles.conductorChipOff}`}
                                style={vis?{borderColor:COLORES[i%COLORES.length],color:COLORES[i%COLORES.length]}:{}}
                                onClick={()=>setExcluidos(prev=>prev.includes(c)?prev.filter(x=>x!==c):[...prev,c])}>
                                <span className={styles.conductorChipDot} style={{background:vis?COLORES[i%COLORES.length]:'#d1d5db'}} />
                                {c.split(' ')[0]}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className={styles.graficaCard}>
                      <p className={styles.graficaTitulo}>Km acumulados por conductor</p>
                      <p style={{fontSize:11,color:'#94a3b8',margin:'0 0 4px'}}>Click en una barra para filtrar el resto de la vista por ese conductor.</p>
                      {datosConductor.lista.length === 0
                        ? <p className={styles.vacio}>Sin datos para el período seleccionado.</p>
                        : (
                        <ResponsiveContainer width="100%" height={Math.max(180, datosConductor.lista.length * 52)}>
                          <BarChart
                            layout="vertical"
                            data={datosConductor.lista}
                            margin={{top:8,right:60,left:10,bottom:8}}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" horizontal={false} />
                            <XAxis type="number" tick={{fontSize:10}} unit=" km"
                              tickFormatter={v=>v.toLocaleString()} />
                            <YAxis type="category" dataKey="nombreCorto"
                              tick={{fontSize:11, fontWeight:600, fill:'#374151'}}
                              width={90} />
                            <Tooltip
                              formatter={(v, _, p) => [
                                `${v.toLocaleString()} km${datosConductor.esPeriodo ? ` · ${p.payload.dias} días · prom. ${p.payload.promedio.toLocaleString()} km/día` : ''}`,
                                'Km recorridos',
                              ]}
                              labelFormatter={()=>''}
                            />
                            <Bar dataKey="km" name="Km recorridos" radius={[0,4,4,0]} maxBarSize={36} cursor="pointer"
                              onClick={(data) => toggleCrossFilter('conductor', data.nombre, data.nombre)}>
                              {datosConductor.lista.map((c, i) => {
                                const idx = datosConductor.todosConductores.indexOf(c.nombre);
                                return <Cell key={c.nombre} fill={COLORES[idx % COLORES.length]} />;
                              })}
                              <LabelList dataKey="km" position="right"
                                style={{fontSize:10, fill:'#374151', fontWeight:600}}
                                formatter={v => v > 0 ? v.toLocaleString() : ''} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>

                    {datosConductor.kmPorFecha.length > 0 && datosConductor.conductoresVis.length > 0 && (
                      <div className={styles.graficaCard}>
                        <p className={styles.graficaTitulo}>Recorrido por conductor por día</p>
                        <ResponsiveContainer width="100%" height={260}>
                          <LineChart data={datosConductor.kmPorFecha} margin={{top:10,right:20,left:10,bottom:10}}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                            <XAxis dataKey="fecha" tick={<CustomKmTick />} height={45}
                              interval={Math.max(0, Math.ceil(datosConductor.kmPorFecha.length / 14) - 1)} />
                            <YAxis tick={{fontSize:10}} unit=" km"
                              label={{value:'Km',angle:-90,position:'insideLeft',offset:10,style:{fontSize:10,fill:'#888'}}} />
                            <Tooltip labelFormatter={fmtTooltipFecha}
                              formatter={(v,name)=>[v!=null?`${v.toLocaleString()} km`:'—', name]} />
                            <Legend wrapperStyle={{fontSize:11,paddingTop:8}}
                              formatter={name=>name.split(' ')[0]} />
                            {datosConductor.conductoresVis.map((c,i)=>(
                              <Line key={c} type="monotone" dataKey={c} name={c}
                                stroke={COLORES[i%COLORES.length]} strokeWidth={2}
                                dot={{r:4,fill:COLORES[i%COLORES.length],strokeWidth:0}}
                                activeDot={{r:6}} connectNulls={true} />
                            ))}
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    )}

                    {datosConductor.lista.length > 0 && (
                      <div className={styles.graficaCard}>
                        <p className={styles.graficaTitulo}>Resumen de km por conductor</p>
                        <table className={styles.tablaCompacta}>
                          <thead>
                            <tr>
                              <th>#</th><th>Conductor</th><th>Km total</th>
                              {datosConductor.esPeriodo && <th>Días</th>}
                              {datosConductor.esPeriodo && <th>Prom./día</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {datosConductor.lista.map((c,i) => {
                              const idx = datosConductor.todosConductores.indexOf(c.nombre);
                              return (
                                <tr key={i}>
                                  <td className={styles.tcNum}>{i+1}</td>
                                  <td><span className={styles.tcDot} style={{background:COLORES[idx%COLORES.length]}} /><strong>{c.nombre}</strong></td>
                                  <td className={styles.tcKm}>{c.km.toLocaleString()} km</td>
                                  {datosConductor.esPeriodo && <td className={styles.tcNum}>{c.dias}d</td>}
                                  {datosConductor.esPeriodo && <td className={styles.tcKm}>{c.promedio.toLocaleString()} km</td>}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}

                {tabGrafica === 'flota' && (
                  <div className={styles.analiticaGrid}>
                    <div className={styles.graficaCard}>
                      <p className={styles.graficaTitulo}>Estado de la flota</p>
                      {datosEstadoFlota.length === 0 ? <p className={styles.vacio}>Sin vehículos para este proyecto.</p> : (
                        <ResponsiveContainer width="100%" height={220}>
                          <PieChart>
                            <Pie data={datosEstadoFlota} dataKey="cantidad" nameKey="estado" cx="50%" cy="50%"
                              innerRadius={50} outerRadius={80} paddingAngle={2}
                              label={({estado, cantidad}) => `${cantidad}`}>
                              {datosEstadoFlota.map(d => <Cell key={d.estado} fill={d.color} />)}
                            </Pie>
                            <Tooltip formatter={(v,name)=>[`${v} vehículo${v!==1?'s':''}`, name]} />
                            <Legend wrapperStyle={{fontSize:11}} />
                          </PieChart>
                        </ResponsiveContainer>
                      )}
                    </div>

                    <div className={styles.graficaCard}>
                      <p className={styles.graficaTitulo}>Top vehículos por km recorrido</p>
                      <p style={{fontSize:11,color:'#94a3b8',margin:'0 0 4px'}}>Click en una barra para filtrar el resto de la vista por ese vehículo.</p>
                      {datosVehiculo.length === 0 ? <p className={styles.vacio}>Sin datos para el período seleccionado.</p> : (
                        <ResponsiveContainer width="100%" height={Math.max(180, Math.min(datosVehiculo.length,10) * 42)}>
                          <BarChart layout="vertical" data={datosVehiculo.slice(0,10)} margin={{top:8,right:50,left:10,bottom:8}}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" horizontal={false} />
                            <XAxis type="number" tick={{fontSize:10}} unit=" km" tickFormatter={v=>v.toLocaleString()} />
                            <YAxis type="category" dataKey="vehiculo" tick={{fontSize:11, fontWeight:600, fill:'#374151'}} width={70} />
                            <Tooltip formatter={(v,_,p)=>[`${v.toLocaleString()} km · ${p.payload.galones||0} gal · S/ ${(p.payload.costo||0).toLocaleString('es-PE',{minimumFractionDigits:2})}`,'Vehículo']} labelFormatter={()=>''} />
                            <Bar dataKey="km" name="Km recorrido" fill="#3b82f6" radius={[0,4,4,0]} maxBarSize={30} cursor="pointer"
                              onClick={(data) => toggleCrossFilter('vehiculo', data.vehiculo, data.vehiculo)}>
                              <LabelList dataKey="km" position="right" style={{fontSize:10, fill:'#374151', fontWeight:600}} formatter={v=>v>0?v.toLocaleString():''} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>

                    {!filtroProyecto && (
                      <div className={styles.graficaCard}>
                        <p className={styles.graficaTitulo}>Gasto por proyecto</p>
                        {datosGastoProyecto.length === 0 ? <p className={styles.vacio}>Sin gastos registrados en el período.</p> : (
                          <ResponsiveContainer width="100%" height={Math.max(140, datosGastoProyecto.length * 42)}>
                            <BarChart layout="vertical" data={datosGastoProyecto} margin={{top:8,right:60,left:10,bottom:8}}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" horizontal={false} />
                              <XAxis type="number" tick={{fontSize:10}} tickFormatter={v=>`S/${v.toLocaleString()}`} />
                              <YAxis type="category" dataKey="proyecto" tick={{fontSize:11, fontWeight:600, fill:'#374151'}} width={100} />
                              <Tooltip formatter={v=>[`S/ ${Number(v).toLocaleString('es-PE',{minimumFractionDigits:2})}`,'Gasto']} labelFormatter={()=>''} />
                              <Bar dataKey="costo" name="Gasto" fill="#f97316" radius={[0,4,4,0]} maxBarSize={30}>
                                <LabelList dataKey="costo" position="right" style={{fontSize:10, fill:'#374151', fontWeight:600}} formatter={v=>v>0?`S/ ${v.toLocaleString()}`:''} />
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ── Drill-down: registros detrás del filtro/selección actual ── */}
                {(() => {
                  const lista = [...registrosAnalitica].sort((a,b) => (b.Title||'').localeCompare(a.Title||''));
                  const truncado = lista.length > 200;
                  const visibles = truncado ? lista.slice(0,200) : lista;
                  return (
                    <div className={styles.graficaCard}>
                      <p className={styles.graficaTitulo}>
                        {crossFilter ? `Registros — ${crossFilter.label}` : 'Registros del período filtrado'} ({lista.length})
                      </p>
                      {visibles.length === 0 ? <p className={styles.vacio}>Sin registros para los filtros seleccionados.</p> : (
                        <>
                          <div className={`${styles.tablaWrapper} ${styles.desktopOnly}`}>
                            <table className={styles.tabla}>
                              <thead><tr><th>Fecha</th><th>Conductor</th><th>Vehículo</th><th>Proyecto</th><th>Registros</th><th>Check</th></tr></thead>
                              <tbody>
                                {visibles.map(r => {
                                  const kmOk = r.Km_inicio != null && r.Km_final != null;
                                  const checked = !!r.Check_Supervisor;
                                  return (
                                    <tr key={r.id} className={checked ? styles.rowVerificado : ''} style={{cursor:'pointer'}} onClick={() => setDetalle(r)}>
                                      <td><strong>{fmtFecha(r.Title)}</strong></td>
                                      <td>{(r.Conductor||'—').split(' ').slice(0,2).join(' ')}</td>
                                      <td>{r.Vehiculo_ID||'—'}</td>
                                      <td style={{fontSize:'0.78rem',color:'#64748b'}}>{r.Proyecto||'—'}</td>
                                      <td>
                                        <div className={styles.registroIconos}>
                                          {r.Km_inicio != null && <span className={`${styles.ic} ${styles.icIni}`}>🌅 {r.Km_inicio.toLocaleString()}</span>}
                                          {r.Km_final  != null && <span className={`${styles.ic} ${styles.icFin}`}>🌆 {r.Km_final.toLocaleString()}</span>}
                                          {kmOk && <span className={`${styles.ic} ${styles.icRec}`}>↗ {(r.Km_final - r.Km_inicio).toLocaleString()} km</span>}
                                          {r.Recarga_Combustible && <span className={`${styles.ic} ${styles.icComb}`}>⛽ {r.Galones ?? ''}gal</span>}
                                        </div>
                                      </td>
                                      <td onClick={e => e.stopPropagation()}>
                                        {!kmOk
                                          ? <span className={styles.badgeGris} style={{fontSize:'0.65rem',padding:'2px 5px'}}>—</span>
                                          : checked
                                          ? <button className={styles.checkBtnDoneXs} onClick={() => handleCheck(r)} disabled={checkeando === r.id}>{checkeando === r.id ? '…' : '✓'}</button>
                                          : <button className={styles.checkBtnXs} onClick={() => handleCheck(r)} disabled={checkeando === r.id}>{checkeando === r.id ? '…' : 'Check'}</button>
                                        }
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                          <div className={styles.mobileOnly}>
                            {visibles.map(r => (
                              <RegistroCard key={r.id} r={r} onVer={setDetalle} onCheck={handleCheck} checkeando={checkeando} onQuickObs={handleQuickObs} />
                            ))}
                          </div>
                          {truncado && <p className={styles.vacio} style={{marginTop:8}}>Mostrando los 200 más recientes de {lista.length} — usa Historial → Lista para el listado completo.</p>}
                        </>
                      )}
                    </div>
                  );
                })()}
              </>
            )}

            {tabDash === 'conductores' && (
              <>
                {datosConductor.lista.length > 0 && (
                  <div className={styles.graficaCard}>
                    <p className={styles.graficaTitulo}>Km recorridos en el período filtrado</p>
                    <ResponsiveContainer width="100%" height={Math.max(160, Math.min(datosConductor.lista.length,8) * 42)}>
                      <BarChart layout="vertical" data={datosConductor.lista.slice(0,8)} margin={{top:8,right:60,left:10,bottom:8}}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" horizontal={false} />
                        <XAxis type="number" tick={{fontSize:10}} unit=" km" tickFormatter={v=>v.toLocaleString()} />
                        <YAxis type="category" dataKey="nombreCorto" tick={{fontSize:11, fontWeight:600, fill:'#374151'}} width={90} />
                        <Tooltip formatter={(v)=>[`${v.toLocaleString()} km`,'Km recorridos']} labelFormatter={()=>''} />
                        <Bar dataKey="km" name="Km recorridos" fill="#1a3a6b" radius={[0,4,4,0]} maxBarSize={30}>
                          <LabelList dataKey="km" position="right" style={{fontSize:10, fill:'#374151', fontWeight:600}} formatter={v=>v>0?v.toLocaleString():''} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <div className={styles.tablaWrapper}>
                <table className={styles.tabla}>
                  <thead><tr><th>Nombre</th><th>DNI</th><th>Correo</th><th>Cargo</th><th>Proyecto</th></tr></thead>
                  <tbody>
                    {conductores.map(c => {
                      const cargo = (c.Cargo||'').toLowerCase().trim();
                      const badge = cargo==='supervisor'
                        ? <span className={styles.badgeAmarillo}>Supervisor</span>
                        : cargo==='mantenimiento'
                        ? <span className={styles.badgeRojo}>Mantenimiento</span>
                        : <span className={styles.badgeVerde}>Conductor</span>;
                      return (
                        <tr key={c.id}>
                          <td><strong>{c.Title}</strong></td>
                          <td>{c.ID_conductor||'—'}</td>
                          <td style={{fontSize:'0.75rem'}}>{c.Correo||'—'}</td>
                          <td>{badge}</td>
                          <td>{c.Proyecto||'—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </>
            )}

            {tabDash === 'vehiculos' && (
              <>
                <div className={styles.analiticaGrid}>
                  <div className={styles.graficaCard}>
                    <p className={styles.graficaTitulo}>Estado de la flota</p>
                    {datosEstadoFlota.length === 0 ? <p className={styles.vacio}>Sin vehículos para este proyecto.</p> : (
                      <ResponsiveContainer width="100%" height={200}>
                        <PieChart>
                          <Pie data={datosEstadoFlota} dataKey="cantidad" nameKey="estado" cx="50%" cy="50%"
                            innerRadius={45} outerRadius={75} paddingAngle={2}
                            label={({cantidad}) => `${cantidad}`}>
                            {datosEstadoFlota.map(d => <Cell key={d.estado} fill={d.color} />)}
                          </Pie>
                          <Tooltip formatter={(v,name)=>[`${v} vehículo${v!==1?'s':''}`, name]} />
                          <Legend wrapperStyle={{fontSize:11}} />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                  {datosVehiculo.length > 0 && (
                    <div className={styles.graficaCard}>
                      <p className={styles.graficaTitulo}>Top vehículos por km (período filtrado)</p>
                      <ResponsiveContainer width="100%" height={Math.max(160, Math.min(datosVehiculo.length,8) * 42)}>
                        <BarChart layout="vertical" data={datosVehiculo.slice(0,8)} margin={{top:8,right:50,left:10,bottom:8}}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" horizontal={false} />
                          <XAxis type="number" tick={{fontSize:10}} unit=" km" tickFormatter={v=>v.toLocaleString()} />
                          <YAxis type="category" dataKey="vehiculo" tick={{fontSize:11, fontWeight:600, fill:'#374151'}} width={70} />
                          <Tooltip formatter={(v)=>[`${v.toLocaleString()} km`,'Km recorrido']} labelFormatter={()=>''} />
                          <Bar dataKey="km" name="Km recorrido" fill="#3b82f6" radius={[0,4,4,0]} maxBarSize={28}>
                            <LabelList dataKey="km" position="right" style={{fontSize:10, fill:'#374151', fontWeight:600}} formatter={v=>v>0?v.toLocaleString():''} />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
                <div className={styles.tablaWrapper}>
                <table className={styles.tabla}>
                  <thead><tr><th>Placa</th><th>Modelo</th><th>Estado</th><th>Proyecto</th><th>Subproyecto</th><th>Km actual</th></tr></thead>
                  <tbody>
                    {vehiculos.map(v => (
                      <tr key={v.id}>
                        <td><strong>{v.Title||v.Placa}</strong></td>
                        <td>{v.Modelo||'—'}</td>
                        <td>{estadoVehiculo(v.Estado)}</td>
                        <td>{v.Proyecto||'—'}</td>
                        <td>{v.Subproyecto||'—'}</td>
                        <td>{v.Km_actual!=null?v.Km_actual.toLocaleString():'—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </>
        )}

        {/* ════════════ HISTORIAL ════════════ */}
        {tab === 'historial' && (
          <>
            {/* Sub-tabs principales: Registros | Solicitudes */}
            <div className={styles.subTabs}>
              {[['registros','📋 Registros'],['solicitudes','💰 Solicitudes']].map(([id,label]) => (
                <button key={id} className={`${styles.subTab} ${tabHistMain===id?styles.subTabActive:''}`} onClick={()=>setTabHistMain(id)}>{label}</button>
              ))}
            </div>

            {/* ── Sub-tab: Registros ── */}
            {tabHistMain === 'registros' && (
              <>
                {/* Presets de tiempo */}
                <div className={styles.filtros} style={{marginBottom:8}}>
                  <div className={styles.filtroBtns}>
                    {[['hoy','Hoy'],['ayer','Ayer'],['semana','Semana'],['mes','Mes'],['todo','Todo']].map(([p,l]) => (
                      <button key={p} className={`${styles.filtroBtn} ${histPreset===p?styles.filtroBtnActive:''}`}
                        onClick={() => aplicarPresetHist(p)}>{l}</button>
                    ))}
                  </div>
                </div>

                {/* Rango personalizado + filtros + PDF */}
                <div className={styles.filtros} style={{marginBottom:14}}>
                  <div className={styles.rangoFechaRow}>
                    <div className={styles.rangoFechaItem}>
                      <span className={styles.rangoFechaLabel}>Desde</span>
                      <input type="date" className={styles.filtroInput} value={histDesde}
                        max={histHasta || undefined}
                        onChange={e => { setHistDesde(e.target.value); setHistPreset('custom'); }} />
                    </div>
                    <div className={styles.rangoFechaItem}>
                      <span className={styles.rangoFechaLabel}>Hasta</span>
                      <input type="date" className={styles.filtroInput} value={histHasta}
                        min={histDesde || undefined} max={hoyISO()}
                        onChange={e => { setHistHasta(e.target.value); setHistPreset('custom'); }} />
                    </div>
                  </div>
                  <select className={styles.filtroSelect} value={histProyecto} onChange={e=>setHistProyecto(e.target.value)}>
                    <option value="">Todos los proyectos</option>
                    {proyectosDisp.map(p=><option key={p} value={p}>{p}</option>)}
                  </select>
                  <select className={styles.filtroSelect} value={histConductor} onChange={e=>setHistConductor(e.target.value)}>
                    <option value="">Todos los conductores</option>
                    {conductoresDisp.map(c=><option key={c} value={c}>{c}</option>)}
                  </select>
                  <span className={styles.conteo}>
                    {registrosHist.length} registros
                    {histTotalPags > 1 && ` · pág. ${histPagina}/${histTotalPags}`}
                  </span>
                  <button className={styles.refreshBtn} onClick={() => refrescarRegistros(histDesde, histHasta)} disabled={cargando} title="Actualizar datos">
                    {cargando ? '…' : '↻'} Actualizar
                  </button>
                  {registrosHist.length > 0 && (
                    <button className={styles.pdfBtn} onClick={descargarPDF}>⬇ PDF</button>
                  )}
                </div>

                {registrosHist.length === 0
                  ? <p className={styles.vacio}>Sin registros para el período seleccionado.</p>
                  : (
                    <>
                      {/* Tabla desktop */}
                      <div className={`${styles.tablaWrapper} ${styles.desktopOnly}`}>
                        <table className={styles.tabla}>
                          <thead>
                            <tr>
                              <th>Fecha</th><th>Conductor</th><th>Vehículo</th><th>Proyecto</th>
                              <th>Km Ini</th><th>Km Fin</th><th>Recorrido</th>
                              <th>⛽ Gal</th><th>Costo</th>
                              <th>Obs. conductor</th><th>Obs. supervisor</th><th>Check</th>
                            </tr>
                          </thead>
                          <tbody>
                            {registrosHistPag.map(r => {
                              const kmOk    = r.Km_inicio != null && r.Km_final != null;
                              const checked = !!r.Check_Supervisor;
                              return (
                                <tr key={r.id} className={checked ? styles.rowVerificado : ''} style={{cursor:'pointer'}} onClick={() => setDetalle(r)}>
                                  <td><strong>{fmtFecha(r.Title)}</strong></td>
                                  <td>{r.Conductor||'—'}</td>
                                  <td>{r.Vehiculo_ID||'—'}</td>
                                  <td>{r.Proyecto||'—'}</td>
                                  <td>{r.Km_inicio != null ? r.Km_inicio.toLocaleString() : '—'}</td>
                                  <td>{r.Km_final  != null ? r.Km_final.toLocaleString()  : '—'}</td>
                                  <td>{kmOk ? `${(r.Km_final - r.Km_inicio).toLocaleString()} km` : '—'}</td>
                                  <td>{r.Galones != null ? r.Galones : '—'}</td>
                                  <td>{r.Costo ? `S/ ${r.Costo}` : '—'}</td>
                                  <td className={styles.tdObs}>{r.Observaciones||'—'}</td>
                                  <td className={styles.tdObs}>{r.Observaciones_Supervisor||'—'}</td>
                                  <td onClick={e => e.stopPropagation()}>
                                    {!kmOk
                                      ? <span className={styles.badgeGris} style={{fontSize:'0.65rem',padding:'2px 5px'}}>—</span>
                                      : checked
                                      ? <button className={styles.checkBtnDoneXs} onClick={() => handleCheck(r)} disabled={checkeando === r.id}>{checkeando === r.id ? '…' : '✓'}</button>
                                      : <button className={styles.checkBtnXs} onClick={() => handleCheck(r)} disabled={checkeando === r.id}>{checkeando === r.id ? '…' : 'Check'}</button>
                                    }
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Cards móvil */}
                      <div className={styles.mobileOnly}>
                        {registrosHistPag.map(r => {
                          const kmOk    = r.Km_inicio != null && r.Km_final != null;
                          const checked = !!r.Check_Supervisor;
                          return (
                            <div key={r.id} className={styles.histCard} onClick={() => setDetalle(r)}>
                              <div className={styles.histCardHeader}>
                                <span className={styles.histCardTitle}>{fmtFecha(r.Title)} — {r.Vehiculo_ID||'—'}</span>
                                <div className={styles.histCardBadges}>
                                  {r.Recarga_Combustible && <span className={styles.histBadge}>⛽</span>}
                                  {checked
                                    ? <span className={styles.histBadgeCheck}>✓ Verificado</span>
                                    : <span className={styles.histBadgePend}>Pendiente</span>
                                  }
                                </div>
                              </div>
                              <p className={styles.histCardConductor}>{r.Conductor}</p>
                              <div className={styles.histStats}>
                                {r.Km_inicio != null && <div className={styles.histStat}><span className={styles.histStatLabel}>Km inicio</span><span className={styles.histStatValue}>{r.Km_inicio.toLocaleString()}</span></div>}
                                {r.Km_final  != null && <div className={styles.histStat}><span className={styles.histStatLabel}>Km final</span><span className={styles.histStatValue}>{r.Km_final.toLocaleString()}</span></div>}
                                {kmOk && <div className={styles.histStat}><span className={styles.histStatLabel}>Recorrido</span><span className={styles.histStatValue}>{(r.Km_final - r.Km_inicio).toLocaleString()} km</span></div>}
                              </div>
                              {r.Recarga_Combustible && (
                                <div className={styles.histFuelRow}>
                                  <span>⛽ {r.Galones ?? '—'} gal</span>
                                  <span>S/ {r.Costo ?? '—'}</span>
                                  {r.Km_recarga && <span>Km: {r.Km_recarga.toLocaleString()}</span>}
                                </div>
                              )}
                              {r.Observaciones && <p className={styles.histObs}><strong>Obs:</strong> {r.Observaciones}</p>}
                              {r.Observaciones_Supervisor && <p className={styles.histObsSup}><strong>💬</strong> {r.Observaciones_Supervisor}</p>}
                              <button
                                className={checked ? styles.checkBtnDone : styles.checkBtn}
                                onClick={e => { e.stopPropagation(); handleCheck(r); }}
                                disabled={!kmOk || checkeando === r.id}
                                style={{marginTop:8,width:'100%',padding:'10px'}}
                              >
                                {checkeando === r.id ? '…' : checked ? '✓ Verificado' : 'Verificar registro'}
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {/* Paginación historial */}
                      {histTotalPags > 1 && (
                        <div className={styles.pagination}>
                          <button
                            className={styles.pageBtn}
                            onClick={() => setHistPagina(p => Math.max(1, p - 1))}
                            disabled={histPagina === 1}
                          >← Anterior</button>
                          <span className={styles.pageInfo}>{histPagina} / {histTotalPags}</span>
                          <button
                            className={styles.pageBtn}
                            onClick={() => setHistPagina(p => Math.min(histTotalPags, p + 1))}
                            disabled={histPagina === histTotalPags}
                          >Siguiente →</button>
                        </div>
                      )}
                    </>
                  )
                }
              </>
            )}

            {/* ── Sub-tab: Solicitudes (historial) ── */}
            {tabHistMain === 'solicitudes' && (() => {
              const solsHist = solicitudes.filter(s =>
                s.Estado === 'Aprobado' || s.Estado === 'Rechazado' ||
                s.Estado === 'Depositado' || s.Estado === 'Cerrado'
              ).filter(s => {
                const f = s.Fecha_Solicitud || '';
                if (solicHistDesde && f < solicHistDesde) return false;
                if (solicHistHasta && f > solicHistHasta) return false;
                return true;
              }).sort((a, b) => (b.Fecha_Solicitud || '').localeCompare(a.Fecha_Solicitud || ''));

              return (
                <>
                  <div className={styles.solicFiltroFecha} style={{marginTop:12}}>
                    <span className={styles.solicFiltroLabel}>Desde</span>
                    <input type="date" className={styles.solicFiltroInput}
                      value={solicHistDesde} onChange={e => setSolicHistDesde(e.target.value)} />
                    <span className={styles.solicFiltroLabel}>Hasta</span>
                    <input type="date" className={styles.solicFiltroInput}
                      value={solicHistHasta} onChange={e => setSolicHistHasta(e.target.value)} />
                    {(solicHistDesde || solicHistHasta) && (
                      <button className={styles.solicFiltroClear}
                        onClick={() => { setSolicHistDesde(''); setSolicHistHasta(''); }}>
                        ✕ Limpiar
                      </button>
                    )}
                    <span className={styles.conteo} style={{marginLeft:'auto'}}>{solsHist.length} solicitudes</span>
                  </div>
                  {solsHist.length === 0
                    ? <p className={styles.vacio}>Sin solicitudes en este período.</p>
                    : (
                      <div className={styles.tablaWrapper} style={{marginTop:8}}>
                        <table className={styles.tabla}>
                          <thead>
                            <tr>
                              <th>Fecha</th>
                              <th>Conductor</th>
                              <th>Placa</th>
                              <th>Monto</th>
                              <th className={styles.desktopOnly}>Km Inicio</th>
                              <th>Estado</th>
                              <th className={styles.desktopOnly}>Supervisor</th>
                            </tr>
                          </thead>
                          <tbody>
                            {solsHist.map(sol => (
                              <tr key={sol.id}>
                                <td style={{whiteSpace:'nowrap'}}>{fmtFechaSol(sol.Fecha_Solicitud)}</td>
                                <td><strong>{(sol.Conductor||'').split(' ').slice(0,2).join(' ')}</strong></td>
                                <td>{sol.Placa}</td>
                                <td><strong>S/ {Number(sol.Monto).toLocaleString('es-PE',{minimumFractionDigits:2})}</strong></td>
                                <td className={styles.desktopOnly} style={{fontSize:'0.78rem',color:'#64748b'}}>
                                  {sol.Km_Inicio_Dia != null ? sol.Km_Inicio_Dia.toLocaleString() + ' km' : '—'}
                                </td>
                                <td>
                                  {sol.Estado === 'Aprobado'
                                    ? <span className={styles.badgeVerde}>Aprobado</span>
                                    : <span className={styles.badgeRojo}>Rechazado</span>}
                                </td>
                                <td className={styles.desktopOnly} style={{fontSize:'0.78rem',color:'#64748b'}}>
                                  {sol.Supervisor || '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  }
                </>
              );
            })()}
          </>
        )}

        {/* ════════════ REGISTRO ════════════ */}
        {tab === 'registro' && (
          <div>

            {/* ── SELECTOR DE CONDUCTOR — comentado: el supervisor registra con su propio nombre ──
            <div className={styles.graficaCard}>
              <p className={styles.graficaTitulo}>Selecciona el conductor</p>
              <select
                className={styles.filtroSelect}
                style={{ width: '100%', fontSize: '0.9rem', padding: '10px 12px' }}
                value={regConductor?.id === '__supervisor__' ? '__supervisor__' : (regConductor?.id ?? '')}
                onChange={e => {
                  if (!e.target.value) {
                    setRegConductor(null);
                  } else if (e.target.value === '__supervisor__') {
                    setRegConductor({ ...usuario, id: '__supervisor__' });
                  } else {
                    const c = conductores.find(x => String(x.id) === e.target.value);
                    setRegConductor(c ?? null);
                  }
                }}
              >
                <option value="">— Elige un conductor —</option>
                <option value="__supervisor__">⭐ {usuario.Title} (yo — emergencia)</option>
                {conductores.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.Title}{c.Cargo ? ` (${c.Cargo})` : ''}
                  </option>
                ))}
              </select>
            </div>
            ── FIN SELECTOR CONDUCTOR ── */}

            {/* Info del supervisor (registra a su propio nombre) */}
            <div className={styles.graficaCard} style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'linear-gradient(135deg, #1a3a6b, #0a1e45)', color: '#fff', fontSize: '1.2rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {usuario.Title?.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem', color: '#0a1e45' }}>{usuario.Title}</p>
                  <p style={{ margin: '3px 0 0', fontSize: '0.75rem', color: '#64748b' }}>Supervisor · registrando a su nombre</p>
                </div>
              </div>
            </div>

            {/* Selector de proyecto (solo si el supervisor tiene más de uno) */}
            {proyectosSup.length > 1 && (
              <div className={styles.graficaCard}>
                <p className={styles.graficaTitulo}>Selecciona el proyecto</p>
                <select
                  className={styles.filtroSelect}
                  style={{ width: '100%', fontSize: '0.9rem', padding: '10px 12px' }}
                  value={regProyecto}
                  onChange={e => setRegProyecto(e.target.value)}
                >
                  <option value="">— Elige un proyecto —</option>
                  {proyectosSup.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            )}

            {/* Selector de vehículo (visible cuando ya hay proyecto o solo hay uno) */}
            {(proyectosSup.length <= 1 || regProyecto) && (
              <div className={styles.graficaCard}>
                <p className={styles.graficaTitulo}>Selecciona el vehículo</p>
                <select
                  className={styles.filtroSelect}
                  style={{ width: '100%', fontSize: '0.9rem', padding: '10px 12px' }}
                  value={regVehiculo?.id ?? ''}
                  onChange={e => {
                    const v = regVehiculos.find(x => String(x.id) === e.target.value);
                    setRegVehiculo(v ?? null);
                  }}
                >
                  <option value="">— Elige una placa —</option>
                  {regVehiculos.map(v => {
                    const proy = [v.Proyecto, v.Subproyecto].filter(Boolean).join(' · ');
                    return (
                      <option key={v.id} value={v.id}>
                        {v.Placa || v.Title}{proy ? ` — ${proy}` : ''}
                      </option>
                    );
                  })}
                </select>
                {regCargandoEstado && <p style={{ margin: '8px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>Verificando registros de hoy...</p>}
              </div>
            )}

            {/* Acciones de registro */}
            {regVehiculo && (
              <>
                <p style={{ fontSize: '0.88rem', fontWeight: 600, color: '#666', textAlign: 'center', margin: '20px 0 14px' }}>¿Qué deseas registrar?</p>
                <button className={styles.solicitudBanner} onClick={() => {
                  if (!regEstado.tieneInicio) { setRegKmAlert(true); return; }
                  setRegKmAlert(false); setRegSolicitudOpen(true);
                }}>
                  <span className={styles.solicitudBannerIcon}>💰</span>
                  <div className={styles.solicitudBannerText}>
                    <p className={styles.solicitudBannerTitulo}>Solicitar dinero para combustible</p>
                    <p className={styles.solicitudBannerDesc}>Envía una solicitud de fondos a logística</p>
                  </div>
                  <span className={styles.solicitudBannerArrow}>›</span>
                </button>
                {regKmAlert && (
                  <div className={styles.kmAlert}>
                    <div className={styles.kmAlertBody}>
                      <span className={styles.kmAlertIcon}>⚠️</span>
                      <div>
                        <p className={styles.kmAlertTitulo}>Km Inicial no registrado</p>
                        <p className={styles.kmAlertDesc}>Debes registrar el Km Inicial del día antes de solicitar dinero para combustible.</p>
                      </div>
                    </div>
                    <div className={styles.kmAlertBtns}>
                      <button className={styles.kmAlertBtnPrimary} onClick={() => { setRegKmAlert(false); setRegVistaActiva('inicio'); }}>Registrar ahora →</button>
                      <button className={styles.kmAlertBtnClose} onClick={() => setRegKmAlert(false)}>✕</button>
                    </div>
                  </div>
                )}

                <div className={styles.regGrid}>
                  {REG_CARDS.map(card => {
                    const { tieneInicio, tieneCierre } = regEstado;
                    const completado = card.checkKey && regEstado[card.checkKey];

                    let desactivado = false;
                    let razonBloqueo = '';
                    if (regCargandoEstado) {
                      desactivado  = card.id !== 'historial';
                      razonBloqueo = 'Cargando estado...';
                    } else if (card.id === 'inicio') {
                      desactivado  = tieneInicio;
                      razonBloqueo = 'Ya registrado hoy';
                    } else if (card.id === 'cierre') {
                      if (!tieneInicio) { desactivado = true; razonBloqueo = 'Registra el Km Inicial primero'; }
                      else if (tieneCierre) { desactivado = true; razonBloqueo = 'Ya registrado hoy'; }
                    } else if (card.id === 'combustible') {
                      if (!tieneInicio) { desactivado = true; razonBloqueo = 'Registra el Km Inicial primero'; }
                    }

                    return (
                      <button
                        key={card.id}
                        className={`${styles.regCard} ${desactivado ? styles.regCardDisabled : ''}`}
                        style={{
                          background:  desactivado ? '#f0f3f8' : card.color,
                          borderColor: completado   ? '#22c55e' : desactivado ? '#d1d5db' : card.border,
                          color:       desactivado  ? '#aaa'    : card.text,
                        }}
                        onClick={() => !desactivado && setRegVistaActiva(card.id)}
                        disabled={desactivado}
                        title={razonBloqueo}
                      >
                        <span style={{ fontSize: '2.2rem', lineHeight: 1 }}>{card.icon}</span>
                        <span style={{ fontSize: '0.95rem', fontWeight: 700 }}>{card.label}</span>
                        <span style={{ fontSize: '0.72rem', opacity: 0.75, lineHeight: 1.4 }}>{card.desc}</span>
                        {completado   && <span className={styles.regCheckBadge}>✓ Registrado hoy</span>}
                        {desactivado  && <span className={styles.regLockBadge}>🔒 {razonBloqueo}</span>}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

      </div>
    </div>

    {regSolicitudOpen && (
      <SolicitudModal
        usuario={{ ...usuario, Proyecto: regProyecto || proyectosSup[0] || usuario.Proyecto }}
        vehiculos={regVehiculos}
        vehiculoSeleccionado={regVehiculo}
        kmInicio={regEstado.registro?.Km_inicio ?? null}
        hoy={hoyISO()}
        onClose={() => setRegSolicitudOpen(false)}
        activos={presupuestosActivos(computeSaldos(regMisSolicitudes))}
      />
    )}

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

    {detalle && (
      <RegistroDetalleModal
        r={detalle}
        usuario={usuario}
        onClose={() => { setDetalle(null); setDetalleAutoObs(false); }}
        onCheck={handleCheck}
        checkeando={checkeando}
        onSaveObs={handleSaveObs}
        autoEditObs={detalleAutoObs}
      />
    )}
    </>
  );
};

export default AdminDashboard;
