import { useState, useEffect, useMemo } from 'react';
import { getSolicitudes, getHistorialSupervisor, aprobarSolicitud, getConductores, getVehiculos, getStatsKm } from '../api/graphApi';
import {
  ResponsiveContainer, BarChart, Bar,
  LineChart, Line, Legend, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, LabelList,
} from 'recharts';
import styles from './LogisticaDashboard.module.css';

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

const fmtFecha = (iso) => {
  if (!iso) return '—';
  const d = iso.substring(0, 10).split('-');   // soporta "YYYY-MM-DD" y "YYYY-MM-DDTHH:mm:ssZ"
  return d.length === 3 ? `${d[2]}/${d[1]}/${d[0]}` : iso;
};

const fmtMonto = (v) =>
  Number(v || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const sf2 = (n) => n === 0 ? 0 : +Number(n).toPrecision(2);

// Date embedded in km Title: "YYYY-MM-DD_PLACA_DNI"
const regFecha = (reg) => (reg.Title || '').substring(0, 10);

const ESTADO_COLORES = { 'Disponible':'#16a34a', 'En mantenimiento':'#d97706', 'Fuera de servicio':'#dc2626' };
const MESES_ES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

const BadgeEstado = ({ estado }) => {
  const cls = {
    'En espera':  styles.badgeEspera,
    'Aprobado':   styles.badgeAprobado,
    'Rechazado':  styles.badgeRechazado,
    'Depositado': styles.badgeDepositado,
    'Cerrado':    styles.badgeCerrado,
  }[estado] || styles.badgeEspera;
  return <span className={cls}>{estado || 'En espera'}</span>;
};

const NAV = [
  { key: 'diarios',    icon: '📋', label: 'Registros diarios'      },
  { key: 'recargas',   icon: '⛽', label: 'Recargas de combustible' },
  { key: 'solicitudes',icon: '💰', label: 'Solicitudes de dinero'   },
  { key: 'flota',      icon: '👥', label: 'Conductores'             },
  { key: 'dashboard',  icon: '📊', label: 'Dashboard'               },
];

const LogisticaDashboard = ({ usuario, onLogout }) => {
  const soloLectura = (usuario.rol || '').toLowerCase() === 'contabilidad';
  const [tab,        setTab]        = useState('diarios');
  const [registros,  setRegistros]  = useState([]);
  const [solicitudes,setSolicitudes] = useState([]);
  const [cargando,   setCargando]   = useState(true);
  const [error,      setError]      = useState('');

  const [filtroEstado,     setFiltroEstado]     = useState('Todos');
  const [filtroProyecto,   setFiltroProyecto]   = useState('');
  const [filtroDesde,      setFiltroDesde]      = useState('');
  const [filtroHasta,      setFiltroHasta]      = useState('');
  const [busqueda,         setBusqueda]         = useState('');
  const [filtroPeriodo,    setFiltroPeriodo]    = useState('hoy'); // 'hoy'|'7d'|'mes'|'todo'|'dia'|'periodo'
  const [filtroDia,        setFiltroDia]        = useState(hoyISO);
  const [filtroConductor,  setFiltroConductor]  = useState('');
  const [filtroVehiculo,   setFiltroVehiculo]   = useState('');
  const [crossFilter,      setCrossFilter]      = useState(null); // { tipo: 'conductor'|'vehiculo'|'fecha', valor, label }
  const toggleCrossFilter = (tipo, valor, label) =>
    setCrossFilter(prev => (prev?.tipo === tipo && prev?.valor === valor) ? null : { tipo, valor, label });
  const [listaConductores, setListaConductores] = useState([]);
  const [listaVehiculos,   setListaVehiculos]   = useState([]);
  const [modalReg,         setModalReg]         = useState(null);
  const [modalFotos,       setModalFotos]       = useState(null);
  const [modalFotosFilter, setModalFotosFilter] = useState('all'); // 'all' | 'km' | 'recarga' | 'boleta'
  const [fotosExpanded,    setFotosExpanded]    = useState(false);
  const [modalSol,       setModalSol]       = useState(null);
  const [accionPend,     setAccionPend]     = useState(null); // { sol, tipo }
  const [motivoRechazo,  setMotivoRechazo]  = useState('');
  const [procesando,     setProcesando]     = useState(false);
  const [fechaSup,           setFechaSup]           = useState(hoyISO);
  const [filtroSupProyecto,  setFiltroSupProyecto]  = useState('');
  const [filtroSupPlaca,     setFiltroSupPlaca]     = useState('');
  const [filtroSupEstado,    setFiltroSupEstado]    = useState('');
  const [filtroSupActividad, setFiltroSupActividad] = useState('');
  const [modalFlota,         setModalFlota]         = useState(null);
  const [statsKm,            setStatsKm]            = useState({});
  const [statsVeh,           setStatsVeh]           = useState({});
  const [showNotif,          setShowNotif]          = useState(false);
  const [todosCargados,      setTodosCargados]      = useState(false);
  const [cargandoTodo,       setCargandoTodo]       = useState(false);

  const cargar = () => {
    setCargando(true);
    setError('');
    Promise.all([
      getSolicitudes(),
      getHistorialSupervisor(hoyISO()),       // solo hoy → carga rápida
      getConductores().catch(() => []),
      getVehiculos().catch(() => []),
      getStatsKm().catch(() => ({ byConductor: {}, byVeh: {} })),
    ])
      .then(([sols, regs, conds, vehs, stats]) => {
        setSolicitudes(sols);
        setRegistros(regs);
        setTodosCargados(false);
        setListaConductores(conds.sort((a,b) => (a.Title||'').localeCompare(b.Title||'')));
        setListaVehiculos(vehs.sort((a,b) => (a.Placa||a.Title||'').localeCompare(b.Placa||b.Title||'')));
        setStatsKm(stats.byConductor || {});
        setStatsVeh(stats.byVeh || {});
      })
      .catch(() => setError('Error al cargar datos. Verifica la conexión.'))
      .finally(() => setCargando(false));
  };

  const cargarTodo = () => {
    if (todosCargados || cargandoTodo) return;
    setCargandoTodo(true);
    getHistorialSupervisor()                  // sin filtro de fecha → todos
      .then(regs => {
        setRegistros(regs);
        setTodosCargados(true);
      })
      .catch(() => {})
      .finally(() => setCargandoTodo(false));
  };

  useEffect(() => { cargar(); }, []);
  useEffect(() => { setFotosExpanded(false); }, [modalReg]);
  useEffect(() => { setCrossFilter(null); }, [filtroProyecto, filtroDesde, filtroHasta, filtroConductor, filtroVehiculo]);

  // Una vez que termina la carga rápida de hoy, carga el historial completo
  // en background para que el lookup de km_inicio previo funcione.
  useEffect(() => {
    if (!cargando && !todosCargados && !cargandoTodo) cargarTodo();
  }, [cargando]);

  // ── Lookup: solicitud por fecha|placa|conductor ───────────────────────────
  // Join key built from actual fields (not parsing Title strings)
  const solByKey = useMemo(() => {
    const m = new Map();
    solicitudes.forEach(s => {
      const k = `${s.Fecha_Solicitud}|${(s.Placa || '').toUpperCase()}|${(s.Conductor || '').toLowerCase().trim()}`;
      m.set(k, s);
    });
    return m;
  }, [solicitudes]);

  // Lookup por Title (para vincular recarga → solicitud por ID_Solicitudes_combustible)
  const solByTitle = useMemo(() => {
    const m = new Map();
    solicitudes.forEach(s => { if (s.Title) m.set(s.Title, s); });
    return m;
  }, [solicitudes]);

  const getSol = (reg) => {
    const fecha = regFecha(reg);
    const k = `${fecha}|${(reg.Vehiculo_ID || '').toUpperCase()}|${(reg.Conductor || '').toLowerCase().trim()}`;
    return solByKey.get(k) || null;
  };

  // Lookup inverso: recarga de combustible por fecha|placa|conductor
  const consumoByKey = useMemo(() => {
    const m = new Map();
    registros.filter(r => r.Recarga_Combustible).forEach(r => {
      const k = `${regFecha(r)}|${(r.Vehiculo_ID || '').toUpperCase()}|${(r.Conductor || '').toLowerCase().trim()}`;
      const prev = m.get(k) || { costo: 0, galones: 0 };
      m.set(k, { costo: prev.costo + Number(r.Costo || 0), galones: prev.galones + Number(r.Galones || 0) });
    });
    return m;
  }, [registros]);

  const getConsumo = (sol) => {
    const k = `${sol.Fecha_Solicitud}|${(sol.Placa || '').toUpperCase()}|${(sol.Conductor || '').toLowerCase().trim()}`;
    return consumoByKey.get(k) || null;
  };

  // ── Proyectos (union de ambas listas) ─────────────────────────────────────
  const proyectos = useMemo(() => {
    const s = new Set([
      ...registros.map(r => r.Proyecto),
      ...solicitudes.map(s => s.Proyecto),
    ].filter(Boolean));
    return [...s].sort();
  }, [registros, solicitudes]);

  // ── Helpers de matching por Title ────────────────────────────────────────
  // Registros Title: YYYY-MM-DD_PLACA_ID → split('_') → [fecha, placa, id...]
  // Solicitudes Title: P-PLACA-ID-YYYYMMDD → split('-') → ['P', placa, id, fecha]
  const mkRegMatcher = (fc, fv) => (r) => {
    if (fc || fv) {
      const parts = (r.Title || '').split('_');
      if (fc) {
        const idFromTitle = parts.slice(2).join('_');
        const nameMatch   = (r.Conductor || '').toLowerCase().trim() === fc.toLowerCase().trim();
        if (!nameMatch && idFromTitle !== fc) return false;
      }
      if (fv) {
        const plateFromTitle = (parts[1] || '').toUpperCase();
        const plateFromField = (r.Vehiculo_ID || '').toUpperCase();
        if (plateFromTitle !== fv.toUpperCase() && plateFromField !== fv.toUpperCase()) return false;
      }
    }
    return true;
  };

  const mkSolMatcher = (fc, fv) => (s) => {
    if (fc || fv) {
      const parts = (s.Title || '').split('-'); // ['P','PLACA','ID','YYYYMMDD']
      if (fc) {
        const idFromTitle = parts[2] || '';
        const nameMatch   = (s.Conductor || '').toLowerCase().trim() === fc.toLowerCase().trim();
        if (!nameMatch && idFromTitle !== fc) return false;
      }
      if (fv) {
        const plateFromTitle = (parts[1] || '').toUpperCase();
        const plateFromField = (s.Placa || '').toUpperCase();
        if (plateFromTitle !== fv.toUpperCase() && plateFromField !== fv.toUpperCase()) return false;
      }
    }
    return true;
  };

  // ── KPIs: basados en solicitudes filtradas ────────────────────────────────
  const solsBase = useMemo(() => {
    const matchSol = mkSolMatcher(filtroConductor, filtroVehiculo);
    return solicitudes.filter(s => {
      if (filtroProyecto && s.Proyecto !== filtroProyecto) return false;
      if (!matchSol(s)) return false;
      const f = s.Fecha_Solicitud || '';
      if (filtroDesde && f < filtroDesde) return false;
      if (filtroHasta && f > filtroHasta) return false;
      if (busqueda) {
        const q = busqueda.toLowerCase();
        if (!`${s.Conductor} ${s.Placa} ${s.Proyecto}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solicitudes, filtroProyecto, filtroDesde, filtroHasta, busqueda, filtroConductor, filtroVehiculo]);

  const kpis = useMemo(() => {
    const byE   = (e) => solsBase.filter(s => s.Estado === e);
    const monto = (arr) => arr.reduce((a, s) => a + Number(s.Monto || 0), 0);
    const espera   = byE('En espera');
    const aprobado = byE('Aprobado');
    return {
      total:         solsBase.length,
      montoTotal:    monto(solsBase),
      espera:        espera.length,
      montoEspera:   monto(espera),
      aprobado:      aprobado.length,
      montoAprobado: monto(aprobado),
      rechazado:     byE('Rechazado').length,
    };
  }, [solsBase]);

  // ── Registros filtrados (tabla) ───────────────────────────────────────────
  const regsFiltrados = useMemo(() => {
    const matchReg = mkRegMatcher(filtroConductor, filtroVehiculo);
    return registros
      .filter(r => {
        const fecha = regFecha(r);
        if (filtroProyecto && r.Proyecto !== filtroProyecto) return false;
        if (!matchReg(r)) return false;
        if (filtroDesde && fecha < filtroDesde) return false;
        if (filtroHasta && fecha > filtroHasta) return false;
        if (busqueda) {
          const q = busqueda.toLowerCase();
          if (!`${r.Conductor} ${r.Vehiculo_ID} ${r.Proyecto}`.toLowerCase().includes(q)) return false;
        }
        if (filtroEstado !== 'Todos') {
          const sol = getSol(r);
          if (!sol || sol.Estado !== filtroEstado) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registros, filtroProyecto, filtroDesde, filtroHasta, busqueda, filtroEstado, solByKey, filtroConductor, filtroVehiculo]);

  // ── Datos para gráficas ───────────────────────────────────────────────────
  // Mismo filtro de fechas/proyecto/conductor/vehículo — sin estado ni búsqueda
  const regsGraf = useMemo(() => {
    const matchReg = mkRegMatcher(filtroConductor, filtroVehiculo);
    return registros.filter(r => {
      const f = regFecha(r);
      if (!f) return false;
      if (filtroProyecto && r.Proyecto !== filtroProyecto) return false;
      if (!matchReg(r)) return false;
      if (filtroDesde && f < filtroDesde) return false;
      if (filtroHasta && f > filtroHasta) return false;
      if (crossFilter?.tipo === 'conductor' && r.Conductor   !== crossFilter.valor) return false;
      if (crossFilter?.tipo === 'vehiculo'  && r.Vehiculo_ID !== crossFilter.valor) return false;
      if (crossFilter?.tipo === 'fecha'     && f             !== crossFilter.valor) return false;
      if (crossFilter?.tipo === 'mes'       && f.slice(0,7)  !== crossFilter.valor) return false;
      return true;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registros, filtroProyecto, filtroDesde, filtroHasta, filtroConductor, filtroVehiculo, crossFilter]);

  // ── Período anterior comparable (para % de variación en los KPIs) ────────
  const periodoAnterior = useMemo(() => {
    if (!filtroDesde || !filtroHasta) return null; // 'todo' no tiene ventana anterior comparable
    const d1 = new Date(filtroDesde), d2 = new Date(filtroHasta);
    const dias = Math.round((d2 - d1) / 86400000) + 1;
    const prevHasta = new Date(d1); prevHasta.setDate(prevHasta.getDate() - 1);
    const prevDesde = new Date(prevHasta); prevDesde.setDate(prevDesde.getDate() - (dias - 1));
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    return { desde: iso(prevDesde), hasta: iso(prevHasta) };
  }, [filtroDesde, filtroHasta]);

  const regsGrafAnterior = useMemo(() => {
    if (!periodoAnterior) return [];
    const matchReg = mkRegMatcher(filtroConductor, filtroVehiculo);
    return registros.filter(r => {
      const f = regFecha(r);
      if (!f || f < periodoAnterior.desde || f > periodoAnterior.hasta) return false;
      if (filtroProyecto && r.Proyecto !== filtroProyecto) return false;
      return matchReg(r);
    });
  }, [registros, periodoAnterior, filtroProyecto, filtroConductor, filtroVehiculo]);

  const fmtEje = (iso) => { const p=(iso||'').split('-'); return p.length===3?`${p[2]}/${p[1]}`:iso; };
  const fmtMes = (ym) => { const [y,m] = (ym||'').split('-'); return m ? `${MESES_ES[Number(m)-1]} ${y}` : ym; };
  const corto  = (nombre) => (nombre||'').split(' ').slice(0,2).join(' ');

  const kmPorMes = useMemo(() => {
    const m = {};
    regsGraf.forEach(r => {
      const mes = regFecha(r).slice(0,7);
      const km = (Number(r.Km_final)>0 && Number(r.Km_inicio)>0) ? Number(r.Km_final)-Number(r.Km_inicio) : 0;
      if (!m[mes]) m[mes] = { mes, km: 0 };
      m[mes].km += km;
    });
    return Object.values(m).sort((a,b)=>a.mes.localeCompare(b.mes));
  }, [regsGraf]);

  const kmPorConductor = useMemo(() => {
    const m = {};
    regsGraf.forEach(r => {
      const km = (Number(r.Km_final)>0 && Number(r.Km_inicio)>0) ? Number(r.Km_final)-Number(r.Km_inicio) : 0;
      const c = corto(r.Conductor);
      if (!m[c]) m[c] = { conductor: c, full: r.Conductor, km: 0 };
      m[c].km += km;
    });
    return Object.values(m).sort((a,b)=>b.km-a.km).slice(0,10);
  }, [regsGraf]);

  const kmPorVehiculo = useMemo(() => {
    const m = {};
    regsGraf.forEach(r => {
      const v = r.Vehiculo_ID; if (!v) return;
      const km = (Number(r.Km_final)>0 && Number(r.Km_inicio)>0) ? Number(r.Km_final)-Number(r.Km_inicio) : 0;
      if (!m[v]) m[v] = { vehiculo: v, km: 0, galones: 0, costo: 0 };
      m[v].km += km;
      if (r.Recarga_Combustible) {
        m[v].galones += Number(r.Galones||0);
        m[v].costo   += Number(r.Costo||0);
      }
    });
    return Object.values(m).sort((a,b)=>b.km-a.km).slice(0,10);
  }, [regsGraf]);

  const datosEstadoFlota = useMemo(() => {
    const base = filtroProyecto ? listaVehiculos.filter(v => v.Proyecto === filtroProyecto) : listaVehiculos;
    const m = {};
    base.forEach(v => {
      const e = v.Estado || 'Sin estado';
      m[e] = (m[e] || 0) + 1;
    });
    return Object.entries(m).map(([estado, cantidad]) => ({ estado, cantidad, color: ESTADO_COLORES[estado] || '#94a3b8' }));
  }, [listaVehiculos, filtroProyecto]);

  const galonsPorDia = useMemo(() => {
    const m = {};
    regsGraf.filter(r=>r.Recarga_Combustible).forEach(r => {
      const f = regFecha(r);
      if (!m[f]) m[f] = { fecha: f, galones: 0, costo: 0 };
      m[f].galones += Number(r.Galones||0);
      m[f].costo   += Number(r.Costo||0);
    });
    return Object.values(m).sort((a,b)=>a.fecha.localeCompare(b.fecha));
  }, [regsGraf]);

  const solicPorDia = useMemo(() => {
    const m = {};
    solsBase.forEach(s => {
      const f = s.Fecha_Solicitud||'';
      if (!f) return;
      if (!m[f]) m[f] = { fecha: f, monto: 0, count: 0 };
      m[f].monto += Number(s.Monto||0);
      m[f].count += 1;
    });
    return Object.values(m).sort((a,b)=>a.fecha.localeCompare(b.fecha));
  }, [solsBase]);

  const solicPorConductor = useMemo(() => {
    const m = {};
    solsBase.forEach(s => {
      const c = corto(s.Conductor);
      if (!m[c]) m[c] = { conductor: c, monto: 0, count: 0 };
      m[c].monto += Number(s.Monto||0);
      m[c].count += 1;
    });
    return Object.values(m).sort((a,b)=>b.monto-a.monto).slice(0,10);
  }, [solsBase]);

  // Gasto de km específico: gal/100km y S//km por vehículo (recargas consecutivas)
  const gastoKmVeh = useMemo(() => {
    const byVeh = {};
    [...regsGraf]
      .filter(r => r.Recarga_Combustible && Number(r.Km_recarga) > 0)
      .sort((a,b) => (a.Vehiculo_ID||'').localeCompare(b.Vehiculo_ID||'') || regFecha(a).localeCompare(regFecha(b)))
      .forEach(r => {
        const v = r.Vehiculo_ID || 'Sin placa';
        if (!byVeh[v]) byVeh[v] = [];
        byVeh[v].push({ km: Number(r.Km_recarga), gal: Number(r.Galones||0), costo: Number(r.Costo||0) });
      });
    const result = [];
    Object.entries(byVeh).forEach(([v, recs]) => {
      if (recs.length < 2) return;
      let sumGal = 0, sumCosto = 0, sumKm = 0;
      for (let i = 1; i < recs.length; i++) {
        const d = recs[i].km - recs[i-1].km;
        if (d > 0) { sumGal += recs[i].gal; sumCosto += recs[i].costo; sumKm += d; }
      }
      if (sumKm > 0) result.push({
        vehiculo:   v,
        galPor100: +(sumGal / sumKm * 100).toFixed(2),
        sPorKm:    +(sumCosto / sumKm).toFixed(3),
      });
    });
    return result.sort((a,b) => b.galPor100 - a.galPor100);
  }, [regsGraf]);

  // Gasto de km específico time-series: gal/km y S//km por vehículo, una fila por fecha de recarga
  const gastoKmTimeSeries = useMemo(() => {
    const byVeh = {};
    [...regsGraf]
      .filter(r => r.Recarga_Combustible && Number(r.Km_recarga) > 0)
      .sort((a,b) => regFecha(a).localeCompare(regFecha(b)))
      .forEach(r => {
        const v = r.Vehiculo_ID || 'Sin placa';
        if (!byVeh[v]) byVeh[v] = [];
        byVeh[v].push({ fecha: regFecha(r), km: Number(r.Km_recarga), gal: Number(r.Galones||0), costo: Number(r.Costo||0) });
      });
    const pointsByDate = {};
    const vehicles = [];
    Object.entries(byVeh).forEach(([v, recs]) => {
      if (recs.length < 2) return;
      vehicles.push(v);
      for (let i = 1; i < recs.length; i++) {
        const d = recs[i].km - recs[i-1].km;
        if (d > 0 && d < 5000) {
          const fecha = recs[i].fecha;
          if (!pointsByDate[fecha]) pointsByDate[fecha] = { fecha };
          pointsByDate[fecha][`${v}_gal`] = +(recs[i].gal / d).toFixed(4);
          pointsByDate[fecha][`${v}_s`]   = +(recs[i].costo / d).toFixed(3);
        }
      }
    });
    const data = Object.values(pointsByDate).sort((a,b) => a.fecha.localeCompare(b.fecha));
    return { data, vehicles };
  }, [regsGraf]);

  const VEH_COLORS = ['#1e3a8a','#3b82f6','#dc2626','#16a34a','#9333ea','#ea580c','#0891b2','#be185d'];

  // ── Último km_final registrado por vehículo (antes del día supervisado) ──
  // km_inicio hoy debería ser igual a km_final de la última sesión del mismo vehículo.
  // registros viene ordenado por id desc (más reciente primero), así que el primer
  // match por vehículo con fecha < fechaSup es el más reciente.

  // ── Supervisión / Conductores ─────────────────────────────────────────────

  // Fuente de verdad: la lista Conductores (todos los 18+)
  // con la última placa conocida tomada de registros
  const conductoresActivos = useMemo(() => {
    const placaByC = {};
    registros.filter(r => r.Conductor && r.Vehiculo_ID).forEach(r => {
      placaByC[r.Conductor] = r.Vehiculo_ID;
    });
    if (listaConductores.length > 0) {
      return listaConductores
        .filter(c => c.Title)
        .map(c => ({ conductor: c.Title, placa: placaByC[c.Title] || '' }))
        .sort((a, b) => a.conductor.localeCompare(b.conductor));
    }
    // Fallback si la lista no cargó
    const m = {};
    registros.filter(r => r.Conductor).forEach(r => {
      if (!m[r.Conductor]) m[r.Conductor] = { conductor: r.Conductor, placa: r.Vehiculo_ID || '' };
    });
    return Object.values(m).sort((a, b) => a.conductor.localeCompare(b.conductor));
  }, [listaConductores, registros]);

  // statsKm viene de getStatsKm() — calcula prom + σ sobre TODOS los registros históricos
  // usando paginación en el backend. Aquí solo lo aliasamos para que rowsSupervision lo use.
  const promedioKmByConductor = statsKm;

  // Filas del panel: un objeto por conductor activo con estado y alertas
  const rowsSupervision = useMemo(() => {
    // Después de las 17:00 o en fechas pasadas la jornada está cerrada → se alarma si falta km final
    const isHoy = fechaSup === hoyISO();
    const jornadaCerrada = !isHoy || new Date().getHours() >= 17;

    const byC = {};
    registros.filter(r => regFecha(r) === fechaSup).forEach(r => {
      const c = r.Conductor; if (!c) return;
      if (!byC[c]) byC[c] = [];
      byC[c].push(r);
    });

    return conductoresActivos.map(({ conductor, placa: placaDefault }) => {
      const regsC = byC[conductor] || [];
      const stats = promedioKmByConductor[conductor]?.km ?? statsVeh[placaDefault?.toUpperCase?.() || '']?.km ?? null;

      let kmInicio = null, kmFinal = null, placa = placaDefault, proyecto = '';
      let recarga = false, recargaKm = null, recargaGalones = 0, recargaCosto = 0;
      regsC.forEach(r => {
        const i = Number(r.Km_inicio) || 0;
        const f = Number(r.Km_final)  || 0;
        if (i > 0 && kmInicio === null) {
          kmInicio = i;
          const vehTitle = (r.Title || '').split('_')[1] || '';
          placa    = (r.Vehiculo_ID || vehTitle || placaDefault).trim().toUpperCase();
          proyecto = r.Proyecto || '';
        }
        if (f > 0) kmFinal = f;
        if (r.Recarga_Combustible) {
          recarga = true;
          const g = Number(r.Galones)    || 0;
          const c = Number(r.Costo)      || 0;
          const k = Number(r.Km_recarga) || 0;
          recargaGalones += g;
          recargaCosto   += c;
          if (k > 0 && recargaKm === null) recargaKm = k;
        }
      });

      const km = (kmInicio !== null && kmFinal !== null) ? kmFinal - kmInicio : null;

      // ── Lookup km_inicio: último registro del mismo vehículo ANTES de hoy ──
      // Buscamos el último registro donde aparece la placa (sin filtrar por km_final).
      // Luego preguntamos si ESE registro tiene km_final; si no lo tiene es alerta diferente.
      let prevKmFinal      = undefined;
      let prevConductor    = undefined;
      let prevFecha        = undefined;
      let kmInicioStatus   = null;
      let _dbgCandidatos   = 0;

      if (kmInicio !== null && placa) {
        const placaUp = placa.toUpperCase();
        const candidatos = registros
          .filter(r => {
            const vehField = (r.Vehiculo_ID || '').trim().toUpperCase();
            const vehTitle = ((r.Title || '').split('_')[1] || '').toUpperCase();
            return (vehField === placaUp || vehTitle === placaUp) && regFecha(r) < fechaSup;
          })
          .sort((a, b) => {
            const dCmp = regFecha(b).localeCompare(regFecha(a));
            if (dCmp !== 0) return dCmp;
            return (parseInt(b.id) || 0) - (parseInt(a.id) || 0);
          });

        _dbgCandidatos = candidatos.length;
        const prevReg  = candidatos[0];
        if (!prevReg) {
          kmInicioStatus = 'no_prev';
        } else {
          prevConductor  = prevReg.Conductor || '';
          prevFecha      = regFecha(prevReg);
          const pf       = Number(prevReg.Km_final) || 0;
          if (pf <= 0) {
            kmInicioStatus = 'prev_sin_final';
          } else {
            prevKmFinal    = pf;
            kmInicioStatus = 'ok';
          }
        }
      }

      // diff = km_inicio_hoy − km_final_prev (debe ser 0 si todo está bien)
      const kmInicioDiff = (kmInicioStatus === 'ok') ? kmInicio - prevKmFinal : undefined;

      const alertas = [];

      // Km final no registrado: solo es alerta si la jornada ya cerró (≥ 17:00 o día pasado)
      if (kmInicio !== null && kmFinal === null && jornadaCerrada)
        alertas.push({ nivel: 'urgente', msg: 'Km final no registrado — el día no fue cerrado' });

      if (km !== null && km < 0)
        alertas.push({ nivel: 'error', msg: `Km final (${kmFinal?.toLocaleString()}) menor que inicio (${kmInicio?.toLocaleString()})` });
      if (km !== null && km > 450)
        alertas.push({ nivel: 'urgente', msg: `${km.toLocaleString()} km en un día — cifra imposible` });

      if (km !== null && stats !== null && km <= 450) {
        const { prom, stdDev } = stats;
        const alto = prom + stdDev;
        const bajo = Math.max(0, prom - stdDev);
        if (km > alto)
          alertas.push({ nivel: 'urgente',     msg: `${km} km supera el rango esperado (prom: ${sf2(prom)} km, σ: ${sf2(stdDev)}, rango: ${sf2(bajo)}–${sf2(alto)})` });
        else if (km > 0 && km < bajo)
          alertas.push({ nivel: 'advertencia', msg: `${km} km está bajo el rango esperado (prom: ${sf2(prom)} km, σ: ${sf2(stdDev)}, rango: ${sf2(bajo)}–${sf2(alto)})` });
      }

      let estado;
      if (regsC.length === 0)                                 estado = 'sin_reg';
      else if (kmInicio !== null && kmFinal === null)
        estado = jornadaCerrada ? 'incompleto' : 'en_ruta';
      else if (alertas.some(a => a.nivel !== 'advertencia')) estado = 'anomalia';
      else                                                    estado = 'completo';

      return { conductor, placa, proyecto, kmInicio, kmFinal, km, stats, recarga, alertas, estado,
               recargaKm, recargaGalones: recargaGalones || null, recargaCosto: recargaCosto || null,
               prevKmFinal, prevConductor, prevFecha, kmInicioStatus, kmInicioDiff, _dbgCandidatos };
    });
  }, [conductoresActivos, registros, fechaSup, promedioKmByConductor, statsVeh]);

  // DEBUG TEMPORAL — eliminar cuando el problema esté resuelto
  useEffect(() => {
    if (rowsSupervision.length === 0) return;
    console.table(
      rowsSupervision
        .filter(r => r.kmInicio !== null)
        .map(r => ({
          conductor:    r.conductor,
          placa:        r.placa,
          kmInicio:     r.kmInicio,
          prevKmFinal:  r.prevKmFinal ?? '(no encontrado)',
          coincide:     r.prevKmFinal !== undefined ? r.kmInicio === r.prevKmFinal : 'sin prev',
        }))
    );
  }, [rowsSupervision]);

  const anomaliasUrgentes = useMemo(() =>
    rowsSupervision.filter(r => r.estado === 'anomalia' || r.estado === 'incompleto'),
  [rowsSupervision]);

  // Alertas para el navbar: siempre basadas en HOY (independiente de fechaSup)
  const alertasNavbar = useMemo(() => {
    const hoy = hoyISO();
    const hora = new Date().getHours();
    if (hora < 17) return []; // antes de las 5 PM no hay alertas de cierre

    const byC = {};
    registros.filter(r => regFecha(r) === hoy).forEach(r => {
      const c = r.Conductor; if (!c) return;
      if (!byC[c]) byC[c] = { kmInicio: null, kmFinal: null, placa: '' };
      const i = Number(r.Km_inicio) || 0;
      const f = Number(r.Km_final)  || 0;
      if (i > 0) { byC[c].kmInicio = i; byC[c].placa = r.Vehiculo_ID || ''; }
      if (f > 0) byC[c].kmFinal = f;
    });

    const result = [];
    conductoresActivos.forEach(({ conductor, placa: defPlaca }) => {
      const d = byC[conductor];
      if (!d) return;
      const msgs = [];

      if (d.kmInicio !== null && d.kmFinal === null)
        msgs.push('Km final no registrado');

      if (d.kmInicio !== null && d.kmFinal !== null) {
        const km = d.kmFinal - d.kmInicio;
        if (km < 0)   msgs.push(`Km final (${d.kmFinal}) menor que inicio (${d.kmInicio})`);
        if (km > 450) msgs.push(`${km} km en un día — cifra imposible`);
        const placaUp = (d.placa || defPlaca || '').toUpperCase();
        const st = statsKm[conductor]?.km ?? statsVeh[placaUp]?.km;
        if (st && km > 0 && km <= 450) {
          const alto = st.prom + st.stdDev;
          if (km > alto) msgs.push(`${km} km supera rango esperado (máx: ${sf2(alto)})`);
        }
      }

      if (msgs.length > 0) result.push({
        conductor,
        placa: d.placa || defPlaca,
        msgs,
        tipo: d.kmFinal === null ? 'incompleto' : 'anomalia',
      });
    });
    return result;
  }, [registros, conductoresActivos, statsKm, statsVeh]);

  const proyectosSup = useMemo(() =>
    [...new Set(rowsSupervision.map(r => r.proyecto).filter(Boolean))].sort(),
  [rowsSupervision]);

  const placasSup = useMemo(() =>
    [...new Set(rowsSupervision.map(r => r.placa).filter(Boolean))].sort(),
  [rowsSupervision]);

  // Conductores que tienen al menos un registro en el mes actual (para filtro "activos mes")
  const conductoresMes = useMemo(() => {
    const mes = hoyISO().substring(0, 7); // 'YYYY-MM'
    const s = new Set();
    registros.forEach(r => {
      if (regFecha(r).startsWith(mes) && r.Conductor) s.add(r.Conductor);
    });
    return s;
  }, [registros]);

  const rowsSupFiltradas = useMemo(() =>
    rowsSupervision.filter(r => {
      if (filtroSupProyecto  && r.proyecto !== filtroSupProyecto)          return false;
      if (filtroSupPlaca     && r.placa    !== filtroSupPlaca)             return false;
      if (filtroSupEstado    && r.estado   !== filtroSupEstado)            return false;
      if (filtroSupActividad === 'hoy' && r.estado === 'sin_reg')          return false;
      if (filtroSupActividad === 'mes' && !conductoresMes.has(r.conductor)) return false;
      return true;
    }),
  [rowsSupervision, filtroSupProyecto, filtroSupPlaca, filtroSupEstado, filtroSupActividad, conductoresMes]);

  // ── Helpers de filtros ────────────────────────────────────────────────────
  const setPeriodo = (modo) => {
    setFiltroPeriodo(modo);
    const hoy = hoyISO();
    if (modo === 'hoy') {
      setFiltroDesde(hoy); setFiltroHasta(hoy);
    } else if (modo === '7d') {
      const d = new Date(); d.setDate(d.getDate() - 6);
      const iso = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      setFiltroDesde(iso); setFiltroHasta(hoy);
      cargarTodo();
    } else if (modo === 'mes') {
      const d = new Date();
      setFiltroDesde(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`);
      setFiltroHasta(hoy);
      cargarTodo();
    } else if (modo === 'todo') {
      setFiltroDesde(''); setFiltroHasta('');
      cargarTodo();
    } else if (modo === 'dia') {
      const dia = filtroDia || hoy;
      setFiltroDesde(dia); setFiltroHasta(dia);
      if (dia !== hoy) cargarTodo();
    }
    // 'periodo': el usuario elige con los date pickers
  };

  const handleDiaChange = (val) => {
    setFiltroDia(val);
    setFiltroDesde(val);
    setFiltroHasta(val);
    if (val !== hoyISO()) cargarTodo();
  };

  const hayFiltros = filtroEstado !== 'Todos' || filtroProyecto || filtroDesde || filtroHasta
    || busqueda || filtroConductor || filtroVehiculo;

  const limpiar = () => {
    setFiltroEstado('Todos'); setFiltroProyecto('');
    setFiltroDesde(''); setFiltroHasta('');
    setBusqueda(''); setFiltroConductor(''); setFiltroVehiculo('');
    setFiltroPeriodo('todo'); setFiltroDia(hoyISO());
    setFiltroSupProyecto(''); setFiltroSupPlaca('');
  };

  const toggleEstado = (e) => setFiltroEstado(prev => prev === e ? 'Todos' : e);

  // ── Barra de filtros inline (por pestaña) ────────────────────────────────
  const PERIODOS = [
    { key: 'hoy',     label: 'Hoy'     },
    { key: '7d',      label: '7d'      },
    { key: 'mes',     label: 'Mes'     },
    { key: 'todo',    label: 'Todo'    },
    { key: 'dia',     label: 'Por día' },
    { key: 'periodo', label: 'Período' },
  ];

  const TabFilterBar = ({ showSearch = false, showEstado = false, count = '' }) => (
    <div className={styles.tfBar}>

      {/* Segmento de período */}
      <div className={styles.tfSegment}>
        {PERIODOS.map(({ key, label }) => (
          <button key={key}
            className={`${styles.tfSeg} ${filtroPeriodo === key ? styles.tfSegActive : ''}`}
            onClick={() => setPeriodo(key)}>
            {label}
          </button>
        ))}
      </div>

      {/* Date pickers condicionales */}
      {filtroPeriodo === 'dia' && (
        <>
          <span className={styles.tfSep} />
          <input type="date" className={styles.tfDate}
            value={filtroDia} onChange={e => handleDiaChange(e.target.value)} />
        </>
      )}
      {filtroPeriodo === 'periodo' && (
        <>
          <span className={styles.tfSep} />
          <div className={styles.tfDates}>
            <input type="date" className={styles.tfDate} value={filtroDesde}
              onChange={e => setFiltroDesde(e.target.value)} />
            <span className={styles.tfDateArrow}>→</span>
            <input type="date" className={styles.tfDate} value={filtroHasta}
              onChange={e => setFiltroHasta(e.target.value)} />
          </div>
        </>
      )}

      <span className={styles.tfSep} />

      {/* Proyecto */}
      <select className={styles.tfSelect} value={filtroProyecto}
        onChange={e => setFiltroProyecto(e.target.value)}>
        <option value="">Proyecto</option>
        {proyectos.map(p => <option key={p} value={p}>{p}</option>)}
      </select>

      {/* Conductor */}
      <select className={styles.tfSelect} value={filtroConductor}
        onChange={e => setFiltroConductor(e.target.value)}>
        <option value="">Conductor</option>
        {listaConductores.map(c => (
          <option key={c.id || c.Title} value={c.ID_conductor || c.Title}>{c.Title}</option>
        ))}
      </select>

      {/* Vehículo */}
      <select className={styles.tfSelect} value={filtroVehiculo}
        onChange={e => setFiltroVehiculo(e.target.value)}>
        <option value="">Vehículo</option>
        {listaVehiculos.map(v => {
          const placa = v.Placa || v.Title || '';
          return <option key={v.id || placa} value={placa}>{placa}</option>;
        })}
      </select>

      {/* Búsqueda libre */}
      {showSearch && (
        <>
          <span className={styles.tfSep} />
          <input type="text" className={styles.tfSearch}
            placeholder="Buscar…" value={busqueda}
            onChange={e => setBusqueda(e.target.value)} />
        </>
      )}

      {/* Chips de estado (solo en Solicitudes) */}
      {showEstado && (
        <>
          <span className={styles.tfSep} />
          <div className={styles.tfEstados}>
            {['Todos','En espera','Aprobado','Rechazado','Depositado'].map(e => (
              <button key={e}
                className={`${styles.tfEstado} ${filtroEstado === e ? styles.tfEstadoActive : ''}`}
                onClick={() => setFiltroEstado(e)}>
                {e}
              </button>
            ))}
          </div>
        </>
      )}

      {/* Acciones + contador */}
      <div className={styles.tfActions}>
        {hayFiltros && (
          <button className={styles.tfClear} onClick={limpiar} title="Limpiar filtros">✕</button>
        )}
        <button className={styles.tfRefresh} onClick={cargar} disabled={cargando}>
          {cargando ? '…' : '↻'}
        </button>
        {cargandoTodo
          ? <span className={styles.tfCount}>Cargando todos…</span>
          : count && <span className={styles.tfCount}>{count}</span>}
      </div>
    </div>
  );

  // ── Modal de detalle ─────────────────────────────────────────────────────
  const renderModal = () => {
    const reg = modalReg;
    if (!reg) return null;

    // Solicitud vinculada: primero por ID_Solicitudes_combustible, fallback por fecha/placa/conductor
    const sol = (reg.ID_Solicitudes_combustible ? solByTitle.get(reg.ID_Solicitudes_combustible) : null) || getSol(reg);

    const tieneKmFinal  = reg.Km_final && Number(reg.Km_final) > 0;
    const kmRecorridos  = tieneKmFinal && reg.Km_inicio ? Number(reg.Km_final) - Number(reg.Km_inicio) : null;
    const tieneRecarga  = Number(reg.Galones) > 0;
    const tieneDev      = Number(reg.Monto_devolucion) > 0;

    // Fotos disponibles en este registro
    const fotosReg = [
      { label: 'Km Inicial',  url: reg.Km_inicial_Foto },
      { label: 'Km Final',    url: reg.Km_final_Foto   },
      { label: 'Factura',     url: reg.Recibo           },
      { label: 'Comprobante', url: reg.Foto_Devolucion  },
    ].filter(f => f.url);

    // Saldo de la solicitud vinculada (Gastado = combustible, Devuelto = lo
    // regresado a ATC — ambos salen del Monto para que el saldo sea real)
    const solMonto    = sol ? Number(sol.Monto    || 0) : 0;
    const solGastado  = sol ? Number(sol.Gastado  || 0) : 0;
    const solDevuelto = sol ? Number(sol.Devuelto || 0) : 0;
    const solSaldo    = Math.max(0, solMonto - solGastado - solDevuelto);

    return (
      <div className={styles.modalOverlay} onClick={() => setModalReg(null)}>
        <div className={styles.modal} onClick={e => e.stopPropagation()}>
          <div className={styles.modalHeader}>
            <div>
              <p className={styles.modalConductor}>{reg.Conductor}</p>
              <p className={styles.modalSub}>{reg.Vehiculo_ID}{reg.Proyecto ? ` · ${reg.Proyecto}` : ''} · {fmtFecha(regFecha(reg))}</p>
            </div>
            <button className={styles.modalClose} onClick={() => setModalReg(null)}>✕</button>
          </div>

          <div className={styles.modalBody}>
            {/* Registro km */}
            <div className={styles.modalSection}>
              <p className={styles.modalSectionTitle}>📍 Registro de km</p>
              <div className={styles.modalGrid}>
                <div className={styles.modalField}>
                  <span className={styles.modalFieldLabel}>Km Inicio</span>
                  <span className={styles.modalFieldVal}>{reg.Km_inicio ? Number(reg.Km_inicio).toLocaleString() : '—'}</span>
                </div>
                <div className={styles.modalField}>
                  <span className={styles.modalFieldLabel}>Km Final</span>
                  <span className={styles.modalFieldVal}>
                    {tieneKmFinal ? Number(reg.Km_final).toLocaleString() : <span className={styles.pendiente}>En ruta</span>}
                  </span>
                </div>
                {kmRecorridos !== null && (
                  <div className={styles.modalField}>
                    <span className={styles.modalFieldLabel}>Recorrido</span>
                    <span className={styles.modalFieldVal}>{kmRecorridos.toLocaleString()} km</span>
                  </div>
                )}
                {tieneRecarga && (
                  <>
                    <div className={styles.modalField}>
                      <span className={styles.modalFieldLabel}>⛽ Galones</span>
                      <span className={styles.modalFieldVal}>{Number(reg.Galones).toFixed(2)} gal</span>
                    </div>
                    <div className={styles.modalField}>
                      <span className={styles.modalFieldLabel}>Costo combustible</span>
                      <span className={styles.modalFieldVal}>S/ {fmtMonto(reg.Costo)}</span>
                    </div>
                    {Number(reg.Km_recarga) > 0 && (
                      <div className={styles.modalField}>
                        <span className={styles.modalFieldLabel}>Km en recarga</span>
                        <span className={styles.modalFieldVal}>{Number(reg.Km_recarga).toLocaleString()}</span>
                      </div>
                    )}
                  </>
                )}
                {tieneDev && (
                  <div className={styles.modalField}>
                    <span className={styles.modalFieldLabel}>💵 Devolución a ATC</span>
                    <span className={styles.modalFieldVal}>S/ {fmtMonto(reg.Monto_devolucion)}</span>
                  </div>
                )}
                {reg.Check_Supervisor && (
                  <div className={`${styles.modalField} ${styles.modalFieldFull}`}>
                    <span className={styles.modalFieldLabel}>Revisó</span>
                    <span className={styles.modalFieldVal}>{reg.Check_Supervisor}</span>
                  </div>
                )}
                {reg.Observaciones && (
                  <div className={`${styles.modalField} ${styles.modalFieldFull}`}>
                    <span className={styles.modalFieldLabel}>Observaciones</span>
                    <span className={styles.modalFieldVal}>{reg.Observaciones}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Solicitud de presupuesto vinculada */}
            {sol ? (
              <div className={styles.modalSection}>
                <p className={styles.modalSectionTitle}>💰 Solicitud vinculada</p>
                <div className={styles.modalGrid}>
                  <div className={styles.modalField}>
                    <span className={styles.modalFieldLabel}>Estado</span>
                    <BadgeEstado estado={sol.Estado} />
                  </div>
                  <div className={styles.modalField}>
                    <span className={styles.modalFieldLabel}>ID</span>
                    <span className={`${styles.modalFieldVal} ${styles.solicVinculada}`}>{sol.Title}</span>
                  </div>
                  <div className={styles.modalField}>
                    <span className={styles.modalFieldLabel}>Monto depositado</span>
                    <span className={`${styles.modalFieldVal} ${styles.modalMonto}`}>S/ {fmtMonto(solMonto)}</span>
                  </div>
                  <div className={styles.modalField}>
                    <span className={styles.modalFieldLabel}>Gastado (combustible)</span>
                    <span className={styles.modalFieldVal}>S/ {fmtMonto(solGastado)}</span>
                  </div>
                  {solDevuelto > 0 && (
                    <div className={styles.modalField}>
                      <span className={styles.modalFieldLabel}>Devuelto a ATC</span>
                      <span className={styles.modalFieldVal}>S/ {fmtMonto(solDevuelto)}</span>
                    </div>
                  )}
                  <div className={styles.modalField}>
                    <span className={styles.modalFieldLabel}>Saldo restante</span>
                    <span className={`${styles.modalFieldVal} ${solSaldo > 0 ? styles.modalMonto : ''}`}>
                      S/ {fmtMonto(solSaldo)}
                    </span>
                  </div>
                  {sol.FechaDepositado && (
                    <div className={styles.modalField}>
                      <span className={styles.modalFieldLabel}>Fecha depósito</span>
                      <span className={styles.modalFieldVal}>{fmtFecha(sol.FechaDepositado)}</span>
                    </div>
                  )}
                  {sol.FechaCierre && (
                    <div className={styles.modalField}>
                      <span className={styles.modalFieldLabel}>Fecha cierre</span>
                      <span className={styles.modalFieldVal}>{fmtFecha(sol.FechaCierre)}</span>
                    </div>
                  )}
                  {sol.Supervisor && (
                    <div className={`${styles.modalField} ${styles.modalFieldFull}`}>
                      <span className={styles.modalFieldLabel}>
                        {sol.Estado === 'Rechazado' ? 'Rechazó' : sol.Estado === 'En espera' ? 'Asignado a' : 'Aprobó'}
                      </span>
                      <span className={styles.modalFieldVal}>{sol.Supervisor}</span>
                    </div>
                  )}
                  {sol.ObsRechazo && (
                    <div className={`${styles.modalField} ${styles.modalFieldFull}`}>
                      <span className={styles.modalFieldLabel}>Motivo rechazo</span>
                      <span className={`${styles.modalFieldVal} ${styles.modalObs}`}>{sol.ObsRechazo}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : reg.Recarga_Combustible ? (
              <div className={styles.modalSection}>
                <p className={styles.modalSectionTitle}>💰 Solicitud vinculada</p>
                <p className={styles.modalEmpty}>Sin solicitud vinculada a esta recarga.</p>
              </div>
            ) : null}

            {/* Fotos del registro — colapsable */}
            {fotosReg.length > 0 && (
              <div className={styles.modalSection}>
                <button
                  className={styles.fotosAccordion}
                  onClick={() => setFotosExpanded(v => !v)}
                >
                  <span>📷 Fotos del registro ({fotosReg.length})</span>
                  <span className={styles.fotosAccordionChev}>{fotosExpanded ? '▲' : '▼'}</span>
                </button>
                {fotosExpanded && (
                  <div className={styles.modalFotosGrid}>
                    {fotosReg.map(({ label, url }) => (
                      <div key={label} className={styles.modalFotoItem}>
                        <a href={fotoProxy(url)} target="_blank" rel="noreferrer">
                          <img src={fotoProxy(url)} alt={label} className={styles.modalFotoThumb} />
                        </a>
                        <span className={styles.modalFotoLabel}>{label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ── Modal de fotos ───────────────────────────────────────────────────────
  const fotoProxy = (url) =>
    url ? `${import.meta.env.VITE_API_URL}/foto.php?url=${encodeURIComponent(url)}` : null;

  const renderModalFotos = () => {
    const reg = modalFotos;
    if (!reg) return null;
    const todasFotos = [
      { label: 'Km Inicial',   url: reg.Km_inicial_Foto,  tipo: 'km'      },
      { label: 'Km Final',     url: reg.Km_final_Foto,    tipo: 'km'      },
      { label: 'Boleta',       url: reg.Recibo,            tipo: 'boleta'  },
      { label: 'Comprobante',  url: reg.Foto_Devolucion,   tipo: 'recarga' },
    ].filter(f => f.url);
    const fotos = modalFotosFilter === 'km'      ? todasFotos.filter(f => f.tipo === 'km')
                : modalFotosFilter === 'recarga'  ? todasFotos.filter(f => f.tipo === 'recarga')
                : modalFotosFilter === 'boleta'   ? todasFotos.filter(f => f.tipo === 'boleta')
                : todasFotos;

    const handleDescargar = (proxy, label) => {
      const a = document.createElement('a');
      a.href = proxy;
      a.download = `${label}_${reg.Conductor}_${regFecha(reg)}.jpg`;
      a.click();
    };

    const handleCompartir = async (proxy, label) => {
      if (navigator.share) {
        try {
          const resp = await fetch(proxy);
          const blob = await resp.blob();
          const file = new File([blob], `${label}.jpg`, { type: blob.type });
          await navigator.share({ files: [file], title: `${label} — ${reg.Conductor}` });
        } catch { /* cancelado por el usuario */ }
      } else {
        await navigator.clipboard.writeText(proxy).catch(() => {});
        alert('Enlace copiado al portapapeles');
      }
    };

    return (
      <div className={styles.modalOverlay} onClick={() => { setModalFotos(null); setModalFotosFilter('all'); }}>
        <div className={`${styles.modal} ${styles.modalFotos}`} onClick={e => e.stopPropagation()}>
          <div className={styles.modalHeader}>
            <div>
              <p className={styles.modalConductor}>Fotos del registro</p>
              <p className={styles.modalSub}>{reg.Conductor} · {reg.Vehiculo_ID} · {fmtFecha(regFecha(reg))}</p>
            </div>
            <button className={styles.modalClose} onClick={() => { setModalFotos(null); setModalFotosFilter('all'); }}>✕</button>
          </div>
          <div className={styles.modalBody}>
            <div className={styles.fotosGrid}>
              {fotos.map(({ label, url }) => {
                const proxy = fotoProxy(url);
                return (
                  <div key={label} className={styles.fotoCard}>
                    <p className={styles.fotoLabel}>{label}</p>
                    <div className={styles.fotoImgWrap}>
                      <div className={styles.fotoSkeleton} />
                      <a href={proxy} target="_blank" rel="noreferrer" style={{ display: 'contents' }}>
                        <img
                          src={proxy}
                          alt={label}
                          className={styles.fotoImg}
                          title="Click para abrir en nueva pestaña"
                          onLoad={e  => { e.target.parentElement.previousElementSibling.style.display = 'none'; e.target.style.opacity = '1'; }}
                          onError={e => { e.target.parentElement.previousElementSibling.style.display = 'none'; e.target.style.display = 'none'; e.target.parentElement.nextElementSibling.style.display = 'flex'; }}
                          style={{ opacity: 0, transition: 'opacity .25s', cursor: 'zoom-in' }}
                        />
                      </a>
                      <div className={styles.fotoFallback} style={{ display: 'none' }}>
                        No se pudo cargar la imagen.
                        <a href={proxy} target="_blank" rel="noreferrer" className={styles.fotoLink}>Abrir en nueva pestaña ↗</a>
                      </div>
                    </div>
                    <div className={styles.fotoBtns}>
                      <button className={styles.fotoAccionBtn} onClick={() => handleDescargar(proxy, label)}>
                        ⬇ Descargar
                      </button>
                      <button className={styles.fotoAccionBtn} onClick={() => handleCompartir(proxy, label)}>
                        ↗ Compartir
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ── Tab: Registros diarios ────────────────────────────────────────────────
  const renderDiarios = () => (
    <div className={styles.section}>
      <div className={styles.stickyZone}>
        <TabFilterBar showSearch count={`${regsFiltrados.length} / ${registros.length} registros`} />
      </div>

      {cargando && (
        <div className={styles.stateWrap}>
          <div className={styles.spinner} />
          <p>Cargando registros…</p>
        </div>
      )}
      {error && (
        <div className={styles.errorBanner}>
          <span>{error}</span>
          <button onClick={cargar}>Reintentar</button>
        </div>
      )}
      {!cargando && !error && regsFiltrados.length === 0 && (
        <div className={styles.stateWrap}>
          <span className={styles.stateIcon}>📋</span>
          <p>Sin registros para estos filtros.</p>
          {hayFiltros && <button className={styles.btnLimpiar} onClick={limpiar}>Limpiar filtros</button>}
        </div>
      )}

      {!cargando && !error && regsFiltrados.length > 0 && (
        <>
          <div className={styles.dashKpiRow}>
            {[
              { label: 'Registros',         val: regsFiltrados.length + ' registros' },
              { label: 'Km totales',         val: regsFiltrados.reduce((a,r)=>{const k=Number(r.Km_final)-Number(r.Km_inicio);return a+(k>0?k:0);},0).toLocaleString()+' km' },
              { label: 'Vehículos activos',  val: new Set(regsFiltrados.map(r=>r.Vehiculo_ID).filter(Boolean)).size+' unidades' },
              { label: 'Completados',        val: regsFiltrados.filter(r=>Number(r.Km_final)>0).length+' de '+regsFiltrados.length },
            ].map(({label,val})=>(
              <div key={label} className={styles.dashKpi}>
                <span className={styles.dashKpiVal}>{val}</span>
                <span className={styles.dashKpiLabel}>{label}</span>
              </div>
            ))}
          </div>

          <p className={styles.clickHint}>Toca una fila para ver el detalle completo</p>

          {/* Desktop table */}
          <div className={styles.tableWrap}>
            <table className={styles.tabla}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Conductor / Proyecto</th>
                  <th>Placa</th>
                  <th>Km Inicio</th>
                  <th>Km Final</th>
                  <th>📷</th>
                  <th>✓ Supervisor</th>
                </tr>
              </thead>
              <tbody>
                {regsFiltrados.map(reg => {
                  const tieneKmFinal = reg.Km_final && Number(reg.Km_final) > 0;
                  return (
                    <tr key={reg.id} className={styles.trClickable} onClick={() => setModalReg(reg)}>
                      <td className={styles.tdMuted}>{fmtFecha(regFecha(reg))}</td>
                      <td>
                        <strong>{reg.Conductor || '—'}</strong>
                        {reg.Proyecto && <span className={styles.tdProyecto}>{reg.Proyecto}</span>}
                      </td>
                      <td>{reg.Vehiculo_ID || '—'}</td>
                      <td className={styles.tdNum}>{reg.Km_inicio ? `${Number(reg.Km_inicio).toLocaleString()} km` : '—'}</td>
                      <td className={styles.tdNum}>
                        {tieneKmFinal
                          ? `${Number(reg.Km_final).toLocaleString()} km`
                          : <span className={styles.pendiente}>En ruta</span>}
                      </td>
                      <td>
                        {(reg.Km_inicial_Foto || reg.Km_final_Foto) ? (
                          <button className={styles.fotoBtn}
                            onClick={e => { e.stopPropagation(); setModalFotosFilter('km'); setModalFotos(reg); }}
                            title="Ver fotos km">📷</button>
                        ) : <span className={styles.tdSub}>—</span>}
                      </td>
                      <td>
                        {reg.Check_Supervisor
                          ? <div className={styles.checkCell}>
                              <span className={styles.checkMark}>✓</span>
                              <span className={styles.checkSup}>{reg.Check_Supervisor}</span>
                            </div>
                          : <span className={styles.tdSub}>—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className={styles.cards}>
            {regsFiltrados.map(reg => {
              const tieneKmFinal = reg.Km_final && Number(reg.Km_final) > 0;
              return (
                <div key={reg.id} className={styles.card} onClick={() => setModalReg(reg)}>
                  <div className={styles.cardTop}>
                    <div>
                      <strong>{reg.Conductor || '—'}</strong>
                      {reg.Proyecto && <span className={styles.cardProyecto}>{reg.Proyecto}</span>}
                      <span className={styles.cardPlaca}>{reg.Vehiculo_ID}</span>
                    </div>
                    <span className={styles.cardFecha}>{fmtFecha(regFecha(reg))}</span>
                  </div>
                  <div className={styles.cardBody}>
                    <div className={styles.cardRow}>
                      <span>Km Inicio</span>
                      <span>{reg.Km_inicio ? Number(reg.Km_inicio).toLocaleString() : '—'}</span>
                    </div>
                    <div className={styles.cardRow}>
                      <span>Km Final</span>
                      {tieneKmFinal
                        ? <span>{Number(reg.Km_final).toLocaleString()}</span>
                        : <span className={styles.pendiente}>En ruta</span>}
                    </div>
                    {(reg.Km_inicial_Foto || reg.Km_final_Foto) && (
                      <div className={styles.cardRow}>
                        <span>📷 Fotos km</span>
                        <button className={styles.fotoBtn}
                          onClick={e => { e.stopPropagation(); setModalFotosFilter('km'); setModalFotos(reg); }}>
                          Ver
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );

  // ── Tab: Recargas de combustible ──────────────────────────────────────────
  const renderRecargas = () => {
    const recargas = regsFiltrados.filter(r => r.Recarga_Combustible);
    return (
      <div className={styles.section}>
        <div className={styles.stickyZone}>
          <TabFilterBar showSearch count={`${recargas.length} recargas`} />
        </div>

        {cargando && (
          <div className={styles.stateWrap}>
            <div className={styles.spinner} />
            <p>Cargando recargas…</p>
          </div>
        )}
        {error && (
          <div className={styles.errorBanner}>
            <span>{error}</span>
            <button onClick={cargar}>Reintentar</button>
          </div>
        )}
        {!cargando && !error && recargas.length === 0 && (
          <div className={styles.stateWrap}>
            <span className={styles.stateIcon}>⛽</span>
            <p>Sin recargas para estos filtros.</p>
            {hayFiltros && <button className={styles.btnLimpiar} onClick={limpiar}>Limpiar filtros</button>}
          </div>
        )}

        {!cargando && !error && recargas.length > 0 && (
          <>
            <div className={styles.dashKpiRow}>
              {[
                { label: 'Recargas',           val: recargas.filter(r=>Number(r.Galones)>0).length+' recargas' },
                { label: 'Galones cargados',    val: recargas.reduce((a,r)=>a+Number(r.Galones||0),0).toFixed(1)+' gal' },
                { label: 'Costo combustible',   val: 'S/ '+fmtMonto(recargas.reduce((a,r)=>a+Number(r.Costo||0),0)) },
                { label: 'Total devuelto',       val: 'S/ '+fmtMonto(recargas.reduce((a,r)=>a+Number(r.Monto_devolucion||0),0)) },
              ].map(({label,val})=>(
                <div key={label} className={styles.dashKpi}>
                  <span className={styles.dashKpiVal}>{val}</span>
                  <span className={styles.dashKpiLabel}>{label}</span>
                </div>
              ))}
            </div>

            <p className={styles.clickHint}>Toca una fila para ver el detalle completo</p>

            {/* Desktop table */}
            <div className={styles.tableWrap}>
              <table className={styles.tabla}>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Conductor / Proyecto</th>
                    <th>Placa</th>
                    <th>Km Inicio</th>
                    <th>Galones</th>
                    <th>Costo</th>
                    <th>📷</th>
                    <th>✓ Supervisor</th>
                  </tr>
                </thead>
                <tbody>
                  {recargas.map(reg => {
                    const esDev    = Number(reg.Monto_devolucion) > 0 && !Number(reg.Galones);
                    const tieneDev = Number(reg.Monto_devolucion) > 0;
                    const tieneRec = Number(reg.Galones) > 0;
                    return (
                      <tr key={reg.id}
                        className={`${styles.trClickable} ${esDev ? styles.rowDevolucion : ''}`}
                        onClick={() => setModalReg(reg)}>
                        <td className={styles.tdMuted}>{fmtFecha(regFecha(reg))}</td>
                        <td>
                          <strong>{reg.Conductor || '—'}</strong>
                          {reg.Proyecto && <span className={styles.tdProyecto}>{reg.Proyecto}</span>}
                        </td>
                        <td>{reg.Vehiculo_ID || '—'}</td>
                        <td className={styles.tdNum}>
                          {reg.Km_inicio ? `${Number(reg.Km_inicio).toLocaleString()} km` : '—'}
                          {tieneRec && reg.Km_final && Number(reg.Km_final) > 0 && (
                            <span className={styles.tdSub} style={{ display: 'block' }}>
                              fin: {Number(reg.Km_final).toLocaleString()} km
                            </span>
                          )}
                        </td>
                        <td className={styles.tdNum}>
                          {tieneRec
                            ? <span className={styles.recargaBadge}>{Number(reg.Galones).toFixed(2)} gal</span>
                            : <span className={styles.tdSub}>—</span>}
                        </td>
                        <td>
                          {tieneRec && Number(reg.Costo) > 0 && (
                            <span className={styles.recargaCosto}>S/ {fmtMonto(reg.Costo)}</span>
                          )}
                          {tieneDev && (
                            <div className={styles.devolucionCell} style={{ marginTop: tieneRec ? 4 : 0 }}>
                              <span className={styles.devolucionBadge}>💵 Dev.</span>
                              <span className={styles.recargaCosto}>S/ {fmtMonto(reg.Monto_devolucion)}</span>
                            </div>
                          )}
                          {!tieneRec && !tieneDev && <span className={styles.tdSub}>—</span>}
                        </td>
                        <td>
                          {reg.Recibo
                            ? <button className={styles.fotoBtn}
                                onClick={e => { e.stopPropagation(); setModalFotosFilter('boleta'); setModalFotos(reg); }}
                                title="Ver boleta">📷</button>
                            : <span className={styles.tdSub}>—</span>}
                        </td>
                        <td>
                          {reg.Check_Supervisor
                            ? <div className={styles.checkCell}>
                                <span className={styles.checkMark}>✓</span>
                                <span className={styles.checkSup}>{reg.Check_Supervisor}</span>
                              </div>
                            : <span className={styles.tdSub}>—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className={styles.cards}>
              {recargas.map(reg => {
                const esDev    = Number(reg.Monto_devolucion) > 0 && !Number(reg.Galones);
                const tieneDev = Number(reg.Monto_devolucion) > 0;
                const tieneRec = Number(reg.Galones) > 0;
                return (
                  <div key={reg.id}
                    className={`${styles.card} ${esDev ? styles.cardDevolucion : ''}`}
                    onClick={() => setModalReg(reg)}>
                    <div className={styles.cardTop}>
                      <div>
                        <strong>{reg.Conductor || '—'}</strong>
                        {tieneDev && <span className={styles.devolucionBadge} style={{ fontSize: '0.68rem', padding: '1px 6px' }}>Devolución</span>}
                        {reg.Proyecto && <span className={styles.cardProyecto}>{reg.Proyecto}</span>}
                        <span className={styles.cardPlaca}>{reg.Vehiculo_ID}</span>
                      </div>
                      <span className={styles.cardFecha}>{fmtFecha(regFecha(reg))}</span>
                    </div>
                    <div className={styles.cardBody}>
                      <div className={styles.cardRow}>
                        <span>Km Inicio</span>
                        <span>{reg.Km_inicio ? Number(reg.Km_inicio).toLocaleString() : '—'}</span>
                      </div>
                      {tieneRec && (
                        <>
                          <div className={styles.cardRow}>
                            <span>⛽ Galones</span>
                            <span className={styles.recargaBadge}>{Number(reg.Galones || 0).toFixed(2)} gal</span>
                          </div>
                          {Number(reg.Costo || 0) > 0 && (
                            <div className={styles.cardRow}>
                              <span>Costo</span>
                              <strong>S/ {fmtMonto(reg.Costo)}</strong>
                            </div>
                          )}
                        </>
                      )}
                      {tieneDev && (
                        <div className={styles.cardRow}>
                          <span>💵 Monto devuelto</span>
                          <strong>S/ {fmtMonto(reg.Monto_devolucion)}</strong>
                        </div>
                      )}
                      {(reg.Recibo || reg.Foto_Devolucion) && (
                        <div className={styles.cardRow}>
                          <span>📷 Fotos</span>
                          <span className={styles.tdSub}>Ver en detalle →</span>
                        </div>
                      )}
                      {reg.ID_Solicitudes_combustible && (
                        <div className={styles.cardRow}>
                          <span>Solicitud</span>
                          <span className={styles.solicVinculada}>{reg.ID_Solicitudes_combustible}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    );
  };

  const renderPlaceholder = (icon, title, desc) => (
    <div className={styles.placeholder}>
      <span className={styles.placeholderIcon}>{icon}</span>
      <h3 className={styles.placeholderTitle}>{title}</h3>
      <p className={styles.placeholderDesc}>{desc}</p>
    </div>
  );

  // ── Tab: Supervisión ──────────────────────────────────────────────────────
  const renderSupervision = () => {
    const conteo = {
      completo:   rowsSupervision.filter(r => r.estado === 'completo').length,
      en_ruta:    rowsSupervision.filter(r => r.estado === 'en_ruta').length,
      incompleto: rowsSupervision.filter(r => r.estado === 'incompleto').length,
      sin_reg:    rowsSupervision.filter(r => r.estado === 'sin_reg').length,
      anomalia:   rowsSupervision.filter(r => r.estado === 'anomalia').length,
    };

    const EstadoChip = ({ estado }) => {
      const map = {
        completo:   { cls: styles.chipCompleto,   txt: '✓ Completo'      },
        en_ruta:    { cls: styles.chipEnRuta,     txt: '● En ruta'       },
        incompleto: { cls: styles.chipIncompleto, txt: '⚠ Incompleto'    },
        sin_reg:    { cls: styles.chipSinReg,     txt: '— Sin registrar' },
        anomalia:   { cls: styles.chipAnomalia,   txt: '⚠ Anomalía'      },
      };
      const { cls, txt } = map[estado] || map.sin_reg;
      return <span className={`${styles.estadoChipSup} ${cls}`}>{txt}</span>;
    };

    const hayFiltrosSup = filtroSupProyecto || filtroSupPlaca || filtroSupEstado || filtroSupActividad;
    const limpiarFiltrosSup = () => {
      setFiltroSupProyecto('');
      setFiltroSupPlaca('');
      setFiltroSupEstado('');
      setFiltroSupActividad('');
    };

    // ── StatCell — análisis 1σ/2σ para galones y costo de recarga ──────────
    // val: valor medido · stKey: 'galones'|'costo' · unit: 'gal'|'S/'
    const StatCell = ({ val, conductor, placa = '', stKey, unit = '', decimals = 2, fallback = null }) => {
      if (!val) return fallback;
      const placaUp = placa.toUpperCase();
      const st = statsKm[conductor]?.[stKey] ?? statsVeh[placaUp]?.[stKey];
      if (!st) return <div><span>{val.toFixed(decimals)} {unit}</span></div>;

      const low1  = Math.max(0, st.prom - st.stdDev);
      const high1 = st.prom + st.stdDev;
      const low2  = Math.max(0, st.prom - 2 * st.stdDev);
      const high2 = st.prom + 2 * st.stdDev;

      let cls = styles.kmVerde, sub = null;
      if (val < low2 || val > high2) {
        cls = styles.kmRojo;
        sub = 'posible error de escritura';
      } else if (val < low1 || val > high1) {
        cls = styles.kmAmarillo;
        sub = 'fuera del rango esperado';
      }

      const subCls = cls === styles.kmRojo    ? styles.kmIntervalRojo
                   : cls === styles.kmAmarillo ? styles.kmIntervalAmarillo : styles.kmIntervalGris;
      const fmt  = (n) => unit === 'S/' ? `S/ ${n.toFixed(decimals)}` : `${n.toFixed(decimals)} ${unit}`;
      const fmtI = (n) => unit === 'S/' ? `S/ ${sf2(n)}` : `${sf2(n)} ${unit}`;

      return (
        <div>
          <span className={cls}>{fmt(val)}</span>
          <span className={`${styles.kmInterval} ${subCls}`}>
            esp: {fmtI(low1)}–{fmtI(high1)}
          </span>
          {sub && <span className={`${styles.kmInterval} ${subCls}`}>{sub}</span>}
        </div>
      );
    };

    // ── KmInicioCell ───────────────────────────────────────────────────────
    // Pipeline: km_inicio_hoy vs km_final del último registro del mismo vehículo.
    //   diff = 0                        → verde (perfecto)
    //   0 < diff < kmInicio/2           → amarillo (posible uso no registrado)
    //   kmInicio/2 ≤ diff < kmInicio    → naranja  (uso no registrado)
    //   diff ≥ kmInicio OR diff < 0     → rojo     (error de escritura o imposible)
    //   prev sin km_final               → naranja  (jornada anterior sin cierre)
    //   sin registro previo             → sin color
    const KmInicioCell = ({ val, kmInicioStatus, kmInicioDiff, fallback = null }) => {
      if (val === null) return fallback;
      const num = val.toLocaleString();

      if (!kmInicioStatus || kmInicioStatus === 'no_prev') {
        return <div><span>{num}</span></div>;
      }
      if (kmInicioStatus === 'prev_sin_final') {
        return (
          <div>
            <span className={styles.kmNaranja}>{num}</span>
            <span className={`${styles.kmInterval} ${styles.kmIntervalNaranja}`}>reg. anterior sin km final</span>
          </div>
        );
      }
      // status === 'ok' → tenemos diff
      const diff = kmInicioDiff;
      let cls, sub;
      if (diff === 0) {
        cls = styles.kmVerde;
        sub = null;
      } else if (diff > 0 && diff < val / 2) {
        cls = styles.kmAmarillo;
        sub = `+${diff.toLocaleString()} km sin registrar`;
      } else if (diff > 0 && diff < val) {
        cls = styles.kmNaranja;
        sub = `+${diff.toLocaleString()} km uso no registrado`;
      } else {
        cls = styles.kmRojo;
        sub = diff < 0
          ? `odómetro retrocedió (${diff.toLocaleString()})`
          : `+${diff.toLocaleString()} — posible error de escritura`;
      }
      return (
        <div>
          <span className={cls}>{num}</span>
          {sub && <span className={`${styles.kmInterval} ${
            cls === styles.kmAmarillo ? styles.kmIntervalAmarillo :
            cls === styles.kmNaranja  ? styles.kmIntervalNaranja  :
                                        styles.kmIntervalRojo
          }`}>{sub}</span>}
        </div>
      );
    };

    // ── KmFinalCell ────────────────────────────────────────────────────────
    // Intervalo 1σ: [km_inicio + max(0, prom−σ),  km_inicio + prom+σ]   → verde
    // Intervalo 2σ: [km_inicio + max(0, prom−2σ), km_inicio + prom+2σ]  → amarillo
    // Fuera de 2σ                                                        → rojo
    // Si no hay km_final: muestra fallback + intervalo esperado en gris
    const KmFinalCell = ({ val, kmInicio, conductor, placa = '', fallback = null }) => {
      const placaUp = placa.toUpperCase();
      const st = statsKm[conductor]?.km ?? statsVeh[placaUp]?.km;

      // Calcula los límites si hay estadísticas y km_inicio conocido
      let low1 = null, high1 = null, low2 = null, high2 = null;
      let dispLow = null, dispHigh = null;
      if (st && kmInicio !== null) {
        low1  = Math.round(kmInicio + Math.max(0, st.prom - st.stdDev));
        high1 = Math.round(kmInicio + st.prom + st.stdDev);
        low2  = Math.round(kmInicio + Math.max(0, st.prom - 2 * st.stdDev));
        high2 = Math.round(kmInicio + st.prom + 2 * st.stdDev);
        const p = sf2(st.prom), s = sf2(st.stdDev);
        dispLow  = Math.round(kmInicio + Math.max(0, p - s));
        dispHigh = Math.round(kmInicio + p + s);
      }

      const espTxt = dispLow !== null
        ? `esp: ${dispLow.toLocaleString()}–${dispHigh.toLocaleString()}`
        : null;

      // Sin km_final: fallback + intervalo esperado como pista
      if (val === null) {
        return (
          <div>
            {fallback}
            {espTxt && <span className={styles.kmInterval}>{espTxt}</span>}
          </div>
        );
      }

      // Con km_final: color según zona
      if (low1 === null) {
        return <div><span>{val.toLocaleString()}</span></div>;
      }

      let cls = styles.kmVerde;
      let sub = null;
      if (val < low2 || val > high2) {
        cls = styles.kmRojo;
        sub = `fuera del rango — posible error de escritura`;
      } else if (val < low1 || val > high1) {
        cls = styles.kmAmarillo;
        sub = `fuera del rango esperado — posible emergencia`;
      }

      const subCls = cls === styles.kmRojo    ? styles.kmIntervalRojo
                   : cls === styles.kmAmarillo ? styles.kmIntervalAmarillo : '';

      return (
        <div>
          <span className={cls}>{val.toLocaleString()}</span>
          <span className={`${styles.kmInterval} ${subCls || styles.kmIntervalGris}`}>
            {espTxt}
          </span>
          {sub && <span className={`${styles.kmInterval} ${subCls}`}>{sub}</span>}
        </div>
      );
    };

    return (
      <div className={styles.section}>
        <div className={styles.stickyZone}>

        {/* Header fecha + filtros */}
        <div className={styles.supHeader}>
          <div>
            <p className={styles.supTitle}>Supervisión diaria</p>
            <p className={styles.supSub}>{rowsSupervision.length} conductores · {rowsSupFiltradas.length} mostrados</p>
          </div>
          <div className={styles.supHeaderRight}>
            {/* Filtros de actividad */}
            <div className={styles.supActividadBtns}>
              {[
                { key: 'hoy', label: 'Activos hoy' },
                { key: 'mes', label: 'Activos mes'  },
              ].map(({ key, label }) => (
                <button key={key}
                  className={`${styles.supActBtn} ${filtroSupActividad === key ? styles.supActBtnOn : ''}`}
                  onClick={() => setFiltroSupActividad(v => v === key ? '' : key)}>
                  {label}
                </button>
              ))}
            </div>
            <select className={styles.tfSelect} value={filtroSupProyecto}
              onChange={e => setFiltroSupProyecto(e.target.value)}>
              <option value="">Proyecto</option>
              {proyectosSup.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            <select className={styles.tfSelect} value={filtroSupPlaca}
              onChange={e => setFiltroSupPlaca(e.target.value)}>
              <option value="">Placa</option>
              {placasSup.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            {hayFiltrosSup && (
              <button className={styles.tfClear} onClick={limpiarFiltrosSup}
                title="Limpiar filtros">✕</button>
            )}
            <span className={styles.supDateWrap}>
              <input type="date" className={styles.supDateInput}
                value={fechaSup} onChange={e => setFechaSup(e.target.value)} />
              <button className={styles.supHoyBtn} onClick={() => setFechaSup(hoyISO())}>Hoy</button>
            </span>
          </div>
        </div>

        {/* Pills resumen — clic para filtrar por estado */}
        <div className={styles.supResumen}>
          {[
            { key: 'completo',   label: 'Completo',      val: conteo.completo,   cls: styles.pillCompleto   },
            { key: 'en_ruta',    label: 'En ruta',       val: conteo.en_ruta,    cls: styles.pillEnRuta     },
            { key: 'incompleto', label: 'Incompleto',    val: conteo.incompleto, cls: styles.pillIncompleto },
            { key: 'sin_reg',    label: 'Sin registrar', val: conteo.sin_reg,    cls: styles.pillSinReg     },
            { key: 'anomalia',   label: 'Anomalías',     val: conteo.anomalia,   cls: styles.pillAnomalia   },
          ].map(({ key, label, val, cls }) => (
            <button key={key}
              className={`${styles.supPill} ${cls} ${filtroSupEstado === key ? styles.pillActivo : ''}`}
              onClick={() => setFiltroSupEstado(v => v === key ? '' : key)}>
              <span className={styles.supPillNum}>{val}</span>
              <span className={styles.supPillLabel}>{label}</span>
            </button>
          ))}
        </div>
        </div>{/* /stickyZone */}

        {/* DEBUG TEMPORAL — borrar cuando esté resuelto */}
        <details style={{ margin: '8px 0', fontSize: '12px', fontFamily: 'monospace' }}>
          <summary style={{ cursor: 'pointer', color: '#6b7280', padding: '4px 0' }}>
            🔍 DEBUG: lookup km_inicio ({rowsSupervision.filter(r => r.kmInicio !== null).length} con registro hoy)
          </summary>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', marginTop: 4 }}>
              <thead>
                <tr style={{ background: '#f3f4f6' }}>
                  {['Conductor','Placa','kmInicio hoy','status','#cand','fecha prev','prevKmFinal','diff','conductor prev'].map(h => (
                    <th key={h} style={{ border: '1px solid #d1d5db', padding: '3px 6px', textAlign: 'left' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rowsSupervision.filter(r => r.kmInicio !== null).map(r => (
                  <tr key={r.conductor}>
                    <td style={{ border: '1px solid #d1d5db', padding: '3px 6px' }}>{r.conductor}</td>
                    <td style={{ border: '1px solid #d1d5db', padding: '3px 6px' }}>{r.placa || '—'}</td>
                    <td style={{ border: '1px solid #d1d5db', padding: '3px 6px' }}>{r.kmInicio?.toLocaleString()}</td>
                    <td style={{ border: '1px solid #d1d5db', padding: '3px 6px' }}>{r.kmInicioStatus ?? '—'}</td>
                    <td style={{ border: '1px solid #d1d5db', padding: '3px 6px' }}>{r._dbgCandidatos ?? '—'}</td>
                    <td style={{ border: '1px solid #d1d5db', padding: '3px 6px' }}>{r.prevFecha ?? '—'}</td>
                    <td style={{ border: '1px solid #d1d5db', padding: '3px 6px' }}>{r.prevKmFinal?.toLocaleString() ?? '—'}</td>
                    <td style={{ border: '1px solid #d1d5db', padding: '3px 6px' }}>
                      {r.kmInicioDiff === undefined ? '—'
                        : r.kmInicioDiff === 0 ? '✅ 0'
                        : `❌ ${r.kmInicioDiff > 0 ? '+' : ''}${r.kmInicioDiff.toLocaleString()}`}
                    </td>
                    <td style={{ border: '1px solid #d1d5db', padding: '3px 6px' }}>{r.prevConductor ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        {/* Alertas urgentes: incompletos + anomalías */}
        {anomaliasUrgentes.length > 0 && (
          <div className={styles.alertasBox}>
            <p className={styles.alertasBoxTitle}>
              ⚠️ {anomaliasUrgentes.length} alerta{anomaliasUrgentes.length > 1 ? 's' : ''} que requiere{anomaliasUrgentes.length > 1 ? 'n' : ''} revisión
            </p>
            <div className={styles.alertasList}>
              {anomaliasUrgentes.map(r => (
                <div key={r.conductor} className={styles.alertaRow}>
                  <div className={styles.alertaWho}>
                    <strong>{r.conductor}</strong>
                    {r.placa && <span className={styles.alertaPlaca}>{r.placa}</span>}
                    {r.proyecto && <span className={styles.alertaPlaca}>{r.proyecto}</span>}
                  </div>
                  <div className={styles.alertaMsgs}>
                    {r.alertas.map((a, i) => (
                      <span key={i} className={
                        a.nivel === 'error'    ? styles.alertaMsgError   :
                        a.nivel === 'urgente'  ? styles.alertaMsgUrgente :
                                                 styles.alertaMsgAdvert
                      }>{a.msg}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {cargando && <div className={styles.stateWrap}><div className={styles.spinner} /><p>Cargando…</p></div>}

        {/* Tabla desktop */}
        {!cargando && (
          <div className={styles.tableWrap}>
            <table className={styles.tabla}>
              <thead>
                <tr>
                  <th>Estado</th>
                  <th>Conductor</th>
                  <th>Placa</th>
                  <th>Proyecto</th>
                  <th>Km Inicio</th>
                  <th>Km Final</th>
                  <th>Recorrido</th>
                  <th>Promedio ±σ</th>
                  <th>Km Recarga</th>
                  <th>Galones</th>
                  <th>Costo</th>
                </tr>
              </thead>
              <tbody>
                {rowsSupFiltradas.map(r => {
                  const stats = r.stats;
                  const prom   = stats?.prom   ?? null;
                  const stdDev = stats?.stdDev ?? null;
                  const alto   = prom !== null && stdDev !== null ? prom + stdDev : null;
                  const bajo   = prom !== null && stdDev !== null ? Math.max(0, prom - stdDev) : null;
                  const fueraMargen = prom && r.km !== null && (r.km < bajo || r.km > alto);
                  return (
                    <tr key={r.conductor}
                      className={
                        r.estado === 'anomalia'   ? styles.rowAnomalia  :
                        r.estado === 'incompleto' ? styles.rowIncompleto : ''
                      }
                      style={{ cursor: 'pointer' }}
                      onClick={() => setModalFlota(r)}>
                      <td><EstadoChip estado={r.estado} /></td>
                      <td><strong>{r.conductor}</strong></td>
                      <td>{r.placa    || <span className={styles.tdSub}>—</span>}</td>
                      <td className={styles.tdSub}>{r.proyecto || <span className={styles.tdSub}>—</span>}</td>
                      <td className={styles.tdNum}>
                        <KmInicioCell val={r.kmInicio}
                          kmInicioStatus={r.kmInicioStatus} kmInicioDiff={r.kmInicioDiff}
                          fallback={<span className={styles.tdSub}>—</span>} />
                      </td>
                      <td className={styles.tdNum}>
                        <KmFinalCell val={r.kmFinal} kmInicio={r.kmInicio} conductor={r.conductor} placa={r.placa || ''}
                          fallback={
                            r.estado === 'en_ruta'    ? <span className={styles.enRutaText}>En ruta</span>     :
                            r.estado === 'incompleto' ? <span className={styles.kmFuera}>No registrado</span>  :
                                                        <span className={styles.tdSub}>—</span>
                          } />
                      </td>
                      <td className={styles.tdNum}>
                        {r.km !== null
                          ? <span className={fueraMargen ? styles.kmFuera : ''}>{r.km.toLocaleString()} km</span>
                          : <span className={styles.tdSub}>—</span>}
                      </td>
                      <td className={styles.tdNum}>
                        {prom !== null
                          ? <span className={styles.promRango}>
                              {sf2(prom).toLocaleString()} km
                              <span className={styles.promDetalle}>(±{sf2(stdDev)} · {sf2(bajo)}–{sf2(alto)})</span>
                            </span>
                          : <span className={styles.tdSub}>Sin datos</span>}
                      </td>
                      <td className={styles.tdNum}>
                        {r.recarga
                          ? <KmFinalCell val={r.recargaKm} kmInicio={r.kmInicio} conductor={r.conductor} placa={r.placa || ''}
                              fallback={<span className={styles.tdSub}>—</span>} />
                          : <span className={styles.tdSub}>—</span>}
                      </td>
                      <td className={styles.tdNum}>
                        <StatCell val={r.recargaGalones} conductor={r.conductor} placa={r.placa || ''}
                          stKey="galones" unit="gal" decimals={2}
                          fallback={<span className={styles.tdSub}>—</span>} />
                      </td>
                      <td className={styles.tdNum}>
                        <StatCell val={r.recargaCosto} conductor={r.conductor} placa={r.placa || ''}
                          stKey="costo" unit="S/" decimals={2}
                          fallback={<span className={styles.tdSub}>—</span>} />
                      </td>
                    </tr>
                  );
                })}
                {rowsSupFiltradas.length === 0 && (
                  <tr><td colSpan={11} className={styles.tablaVacia}>Sin conductores para estos filtros</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Cards mobile */}
        {!cargando && (
          <div className={styles.cards}>
            {rowsSupFiltradas.map(r => {
              const stats  = r.stats;
              const prom   = stats?.prom   ?? null;
              const stdDev = stats?.stdDev ?? null;
              const alto   = prom !== null && stdDev !== null ? prom + stdDev : null;
              const bajo   = prom !== null && stdDev !== null ? Math.max(0, prom - stdDev) : null;
              return (
                <div key={r.conductor}
                  className={`${styles.card}
                    ${r.estado === 'anomalia'   ? styles.cardAnomalia   : ''}
                    ${r.estado === 'incompleto' ? styles.cardIncompleto : ''}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setModalFlota(r)}>
                  <div className={styles.cardTop}>
                    <div>
                      <strong>{r.conductor}</strong>
                      {r.placa    && <span className={styles.cardPlaca}>{r.placa}</span>}
                      {r.proyecto && <span className={styles.cardProyecto}>{r.proyecto}</span>}
                    </div>
                    <EstadoChip estado={r.estado} />
                  </div>
                  <div className={styles.cardBody}>
                    <div className={styles.cardRow}>
                      <span>Km Inicio</span>
                      <KmInicioCell val={r.kmInicio}
                        kmInicioStatus={r.kmInicioStatus} kmInicioDiff={r.kmInicioDiff}
                        fallback={<span className={styles.tdSub}>—</span>} />
                    </div>
                    <div className={styles.cardRow}>
                      <span>Km Final</span>
                      <KmFinalCell val={r.kmFinal} kmInicio={r.kmInicio} conductor={r.conductor}
                        fallback={
                          r.estado === 'en_ruta'    ? <span className={styles.enRutaText}>En ruta</span>     :
                          r.estado === 'incompleto' ? <span className={styles.kmFuera}>No registrado</span>  :
                                                      <span className={styles.tdSub}>—</span>
                        } />
                    </div>
                    <div className={styles.cardRow}>
                      <span>Recorrido</span>
                      <span className={r.alertas.some(a => a.nivel !== 'advertencia') ? styles.kmFuera : ''}>
                        {r.km !== null ? `${r.km.toLocaleString()} km` : '—'}
                      </span>
                    </div>
                    {prom !== null && (
                      <div className={styles.cardRow}>
                        <span>Promedio ±σ</span>
                        <span>{sf2(prom)} km (±{sf2(stdDev)} · {sf2(bajo)}–{sf2(alto)})</span>
                      </div>
                    )}
                    {r.recarga && (
                      <>
                        <div className={styles.cardRow}>
                          <span>Km Recarga</span>
                          <KmFinalCell val={r.recargaKm} kmInicio={r.kmInicio} conductor={r.conductor}
                            fallback={<span className={styles.tdSub}>—</span>} />
                        </div>
                        <div className={styles.cardRow}>
                          <span>Galones</span>
                          <StatCell val={r.recargaGalones} conductor={r.conductor} placa={r.placa || ''}
                            stKey="galones" unit="gal" decimals={2}
                            fallback={<span className={styles.tdSub}>—</span>} />
                        </div>
                        <div className={styles.cardRow}>
                          <span>Costo</span>
                          <StatCell val={r.recargaCosto} conductor={r.conductor} placa={r.placa || ''}
                            stKey="costo" unit="S/" decimals={2}
                            fallback={<span className={styles.tdSub}>—</span>} />
                        </div>
                      </>
                    )}
                  </div>
                  {r.alertas.length > 0 && (
                    <div className={styles.cardAlertas}>
                      {r.alertas.map((a,i) => (
                        <p key={i} className={
                          a.nivel === 'error'    ? styles.alertaMsgError   :
                          a.nivel === 'urgente'  ? styles.alertaMsgUrgente :
                                                   styles.alertaMsgAdvert
                        }>{a.msg}</p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

      {/* ── Modal detalle conductor ──────────────────────────────────────── */}
      {modalFlota && (() => {
        const r      = modalFlota;
        const placaUp = (r.placa || '').toUpperCase();
        const st  = r.stats; // { prom, stdDev, n } km stats (ya tiene fallback de veh desde rowsSupervision)
        const stG = statsKm[r.conductor]?.galones ?? statsVeh[placaUp]?.galones;
        const stC = statsKm[r.conductor]?.costo   ?? statsVeh[placaUp]?.costo;

        const kmFinalInfo = (() => {
          if (r.km === null || !st) return null;
          const low1 = Math.max(0, st.prom - st.stdDev);
          const high1 = st.prom + st.stdDev;
          const low2  = Math.max(0, st.prom - 2 * st.stdDev);
          const high2 = st.prom + 2 * st.stdDev;
          if (r.km < low2 || r.km > high2) return { cls: styles.flotaAlertaError,   txt: `Recorrido de ${r.km.toLocaleString()} km muy fuera del rango histórico (${sf2(st.prom)} ± ${sf2(st.stdDev)} km). El km final podría tener un error de escritura.` };
          if (r.km < low1 || r.km > high1) return { cls: styles.flotaAlertaWarn,    txt: `Recorrido de ${r.km.toLocaleString()} km fuera del rango habitual (${sf2(st.prom)} ± ${sf2(st.stdDev)} km). Podría haber habido una ruta distinta o emergencia.` };
          return                                    { cls: styles.flotaAlertaOk,     txt: `✅ Recorrido de ${r.km.toLocaleString()} km dentro del rango habitual (${sf2(st.prom)} ± ${sf2(st.stdDev)} km).` };
        })();

        const statInfo = (val, st2, unit, fmtVal) => {
          if (!val || !st2) return null;
          const low1 = Math.max(0, st2.prom - st2.stdDev);
          const high1 = st2.prom + st2.stdDev;
          const low2  = Math.max(0, st2.prom - 2 * st2.stdDev);
          const high2 = st2.prom + 2 * st2.stdDev;
          if (val < low2 || val > high2) return { cls: styles.flotaAlertaError, txt: `${fmtVal(val)} fuera del rango estadístico (esp: ${fmtVal(sf2(low1))}–${fmtVal(sf2(high1))}). Posible error de escritura.` };
          if (val < low1 || val > high1) return { cls: styles.flotaAlertaWarn,  txt: `${fmtVal(val)} fuera del rango habitual (esp: ${fmtVal(sf2(low1))}–${fmtVal(sf2(high1))}). Verificar con el conductor.` };
          return                                { cls: styles.flotaAlertaOk,    txt: `✅ ${fmtVal(val)} dentro del rango habitual (${fmtVal(sf2(low1))}–${fmtVal(sf2(high1))}).` };
        };
        const galInfo = statInfo(r.recargaGalones, stG, 'gal', v => `${v} gal`);
        const cosInfo = statInfo(r.recargaCosto,   stC, 'S/',  v => `S/ ${v}`);

        return (
          <div className={styles.modalOverlay} onClick={() => setModalFlota(null)}>
            <div className={styles.modal} onClick={e => e.stopPropagation()}>

              <div className={styles.modalHeader}>
                <div>
                  <p className={styles.modalConductor}>{r.conductor}</p>
                  <p className={styles.modalSub}>
                    {r.placa || '—'}{r.proyecto ? ` · ${r.proyecto}` : ''} · {fmtFecha(fechaSup)}
                  </p>
                </div>
                <button className={styles.modalClose} onClick={() => setModalFlota(null)}>✕</button>
              </div>

              <div className={styles.modalBody}>
                <div style={{ marginBottom: 8 }}><EstadoChip estado={r.estado} /></div>

                {/* Alertas generales */}
                {r.alertas.length > 0 && (
                  <div className={styles.modalSection}>
                    <p className={styles.modalSectionTitle}>⚠ Alertas del registro</p>
                    {r.alertas.map((a, i) => (
                      <div key={i} className={
                        a.nivel === 'error'       ? styles.flotaAlertaError :
                        a.nivel === 'urgente'     ? styles.flotaAlertaError :
                                                    styles.flotaAlertaWarn
                      }>{a.msg}</div>
                    ))}
                  </div>
                )}

                {/* Km Inicio */}
                {r.kmInicio !== null && (
                  <div className={styles.modalSection}>
                    <p className={styles.modalSectionTitle}>📍 Km Inicio — {r.kmInicio.toLocaleString()} km</p>
                    {r.kmInicioStatus === 'no_prev' && (
                      <div className={styles.flotaAlertaInfo}>Sin registros anteriores para este vehículo. Es el primer día de operación registrado.</div>
                    )}
                    {r.kmInicioStatus === 'prev_sin_final' && (
                      <div className={styles.flotaAlertaNaranja}>
                        El registro anterior ({r.prevFecha ? fmtFecha(r.prevFecha) : '?'}, {r.prevConductor || '?'}) no tiene km final registrado. La jornada anterior no fue cerrada correctamente.
                      </div>
                    )}
                    {r.kmInicioStatus === 'ok' && r.kmInicioDiff !== undefined && (() => {
                      const diff = r.kmInicioDiff;
                      const ki   = r.kmInicio;
                      if (diff === 0)
                        return <div className={styles.flotaAlertaOk}>✅ Km inicial coincide exactamente con el km final del registro anterior ({r.prevFecha ? fmtFecha(r.prevFecha) : '?'}, {r.prevConductor || '?'}).</div>;
                      if (diff > 0 && diff < ki / 2)
                        return <div className={styles.flotaAlertaWarn}>+{diff.toLocaleString()} km de diferencia con el km final anterior ({r.prevKmFinal?.toLocaleString()} km, {r.prevFecha ? fmtFecha(r.prevFecha) : '?'}). El vehículo pudo haberse usado sin registrar.</div>;
                      if (diff > 0 && diff < ki)
                        return <div className={styles.flotaAlertaNaranja}>+{diff.toLocaleString()} km de diferencia — diferencia grande. Km final anterior: {r.prevKmFinal?.toLocaleString()} ({r.prevFecha ? fmtFecha(r.prevFecha) : '?'}). El supervisor debe verificar.</div>;
                      if (diff < 0)
                        return <div className={styles.flotaAlertaError}>El km inicial ({ki.toLocaleString()}) es menor al km final anterior ({r.prevKmFinal?.toLocaleString()}). El odómetro no puede retroceder — posible error de escritura.</div>;
                      return <div className={styles.flotaAlertaError}>+{diff.toLocaleString()} km de diferencia — valor muy alto respecto al km final anterior ({r.prevKmFinal?.toLocaleString()}). Posible error de escritura.</div>;
                    })()}
                  </div>
                )}

                {/* Km Final */}
                {(r.kmFinal !== null || r.kmInicio !== null) && (
                  <div className={styles.modalSection}>
                    <p className={styles.modalSectionTitle}>🏁 Km Final{r.kmFinal !== null ? ` — ${r.kmFinal.toLocaleString()} km` : ' — no registrado'}</p>
                    {r.kmFinal === null
                      ? st && <div className={styles.flotaAlertaInfo}>Se espera un km final entre {(r.kmInicio + Math.max(0, sf2(st.prom) - sf2(st.stdDev))).toLocaleString()} y {(r.kmInicio + sf2(st.prom) + sf2(st.stdDev)).toLocaleString()} km según el historial del conductor.</div>
                      : kmFinalInfo && <div className={kmFinalInfo.cls}>{kmFinalInfo.txt}</div>
                    }
                  </div>
                )}

                {/* Recarga */}
                {r.recarga && (
                  <div className={styles.modalSection}>
                    <p className={styles.modalSectionTitle}>⛽ Recarga de combustible</p>
                    {galInfo && <div className={galInfo.cls}>{galInfo.txt}</div>}
                    {cosInfo && <div className={cosInfo.cls}>{cosInfo.txt}</div>}
                    {!galInfo && !cosInfo && (
                      <div className={styles.flotaAlertaInfo}>Sin historial estadístico suficiente para analizar esta recarga.</div>
                    )}
                    <div className={styles.modalGrid} style={{ marginTop: 8 }}>
                      {r.recargaGalones && <div className={styles.modalField}><span className={styles.modalFieldLabel}>Galones</span><span className={styles.modalFieldVal}>{r.recargaGalones.toFixed(2)} gal</span></div>}
                      {r.recargaCosto   && <div className={styles.modalField}><span className={styles.modalFieldLabel}>Costo</span><span className={styles.modalFieldVal}>S/ {fmtMonto(r.recargaCosto)}</span></div>}
                      {r.recargaKm      && <div className={styles.modalField}><span className={styles.modalFieldLabel}>Km en recarga</span><span className={styles.modalFieldVal}>{r.recargaKm.toLocaleString()}</span></div>}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      </div>
    );
  };

  // ── Dashboard ─────────────────────────────────────────────────────────────
  const GrafCard = ({ title, children, empty, emptyMsg }) => (
    <div className={styles.grafCard}>
      <p className={styles.grafTitle}>{title}</p>
      {empty
        ? <p className={styles.grafEmpty}>{emptyMsg || 'Sin datos para el período.'}</p>
        : children}
    </div>
  );

  const tooltipStyle = { fontSize: 12, borderRadius: 8 };

  // ── Acciones sobre solicitudes ───────────────────────────────────────────
  const ejecutarAccion = async () => {
    const { sol, tipo } = accionPend;
    setProcesando(true);
    try {
      await aprobarSolicitud(sol.id, tipo, usuario.Title, sol.Monto, sol.Placa, sol.Conductor, motivoRechazo);
      const estadoNuevo = tipo === 'aprobar' ? 'Aprobado' : tipo === 'depositar' ? 'Depositado' : 'Rechazado';
      const hoyPeru = hoyISO();
      setSolicitudes(prev => prev.map(s => s.id === sol.id
        ? {
            ...s,
            Estado:           estadoNuevo,
            Supervisor:       usuario.Title,
            ObsRechazo:       tipo === 'rechazar' ? motivoRechazo : s.ObsRechazo,
            Fecha_Depositado: tipo === 'depositar' ? hoyPeru : s.Fecha_Depositado,
          }
        : s
      ));
      setAccionPend(null);
      setMotivoRechazo('');
    } catch (err) {
      alert(`Error: ${err.message}`);
    } finally {
      setProcesando(false);
    }
  };

  const renderConfirmModal = () => {
    if (!accionPend) return null;
    const { sol, tipo } = accionPend;
    const titulos = { aprobar: 'Aprobar solicitud', rechazar: 'Rechazar solicitud', depositar: 'Marcar como depositado' };
    return (
      <div className={styles.modalOverlay} onClick={() => { if (!procesando) { setAccionPend(null); setMotivoRechazo(''); } }}>
        <div className={styles.confirmModal} onClick={e => e.stopPropagation()}>
          <p className={styles.confirmTitle}>{titulos[tipo]}</p>
          <p className={styles.confirmSub}><strong>{sol.Conductor}</strong> · {sol.Placa}</p>
          <p className={styles.confirmMonto}>S/ {fmtMonto(sol.Monto)}</p>
          {tipo === 'rechazar' && (
            <textarea
              className={styles.motivoInput}
              placeholder="Motivo de rechazo (opcional)…"
              value={motivoRechazo}
              onChange={e => setMotivoRechazo(e.target.value)}
              rows={3}
            />
          )}
          <div className={styles.confirmBtns}>
            <button className={styles.confirmCancel}
              onClick={() => { setAccionPend(null); setMotivoRechazo(''); }}
              disabled={procesando}>
              Cancelar
            </button>
            <button
              className={`${styles.confirmOk} ${tipo === 'rechazar' ? styles.confirmOkRed : tipo === 'depositar' ? styles.confirmOkBlue : styles.confirmOkGreen}`}
              onClick={ejecutarAccion}
              disabled={procesando}>
              {procesando ? 'Guardando…' : titulos[tipo]}
            </button>
          </div>
        </div>
      </div>
    );
  };

  // ── Tab: Solicitudes ─────────────────────────────────────────────────────
  const renderSolModal = () => {
    const sol = modalSol;
    if (!sol) return null;
    return (
      <div className={styles.modalOverlay} onClick={() => setModalSol(null)}>
        <div className={styles.modal} onClick={e => e.stopPropagation()}>
          <div className={styles.modalHeader}>
            <div>
              <p className={styles.modalConductor}>{sol.Conductor}</p>
              <p className={styles.modalSub}>{sol.Placa}{sol.Proyecto ? ` · ${sol.Proyecto}` : ''} · {fmtFecha(sol.Fecha_Solicitud)}</p>
            </div>
            <button className={styles.modalClose} onClick={() => setModalSol(null)}>✕</button>
          </div>
          <div className={styles.modalBody}>
            <div className={styles.modalSection}>
              <p className={styles.modalSectionTitle}>💰 Solicitud de presupuesto</p>
              <div className={styles.modalGrid}>
                <div className={styles.modalField}>
                  <span className={styles.modalFieldLabel}>Estado</span>
                  <div>
                    <BadgeEstado estado={sol.Estado} />
                    {sol.Fecha_Depositado && (
                      <span className={styles.fechaDepositadoModal} title={`Fecha depósito: ${fmtFecha(sol.Fecha_Depositado)}`}> · {fmtFecha(sol.Fecha_Depositado)}</span>
                    )}
                    {sol.Estado === 'Cerrado' && sol.FechaCierre && (
                      <span className={styles.fechaCierreModal} title={`Fecha cierre: ${fmtFecha(sol.FechaCierre)}`}> · {fmtFecha(sol.FechaCierre)}</span>
                    )}
                  </div>
                </div>
                <div className={styles.modalField}>
                  <span className={styles.modalFieldLabel}>Monto solicitado</span>
                  <span className={`${styles.modalFieldVal} ${styles.modalMonto}`}>S/ {fmtMonto(sol.Monto)}</span>
                </div>
                {/* Gastado/Devuelto/Saldo: Gastado = combustible, Devuelto =
                    regresado a ATC — ambos salen del Monto para el saldo real */}
                <div className={styles.modalField}>
                  <span className={styles.modalFieldLabel}>Gastado</span>
                  {(() => {
                    const esActiva = sol.Estado === 'Depositado' || sol.Estado === 'Cerrado';
                    if (!esActiva) return <span className={styles.tdSub}>—</span>;
                    const gastado  = Number(sol.Gastado   || 0);
                    const devuelto = Number(sol.Devuelto  || 0);
                    const saldo    = Math.max(0, Number(sol.Monto) - gastado - devuelto);
                    return (
                      <div>
                        <span className={`${styles.modalFieldVal} ${styles.modalMonto} ${styles.gastadoSiModal}`}>
                          S/ {fmtMonto(gastado)}
                        </span>
                        {devuelto > 0 && (
                          <span className={styles.tdSub}> · devuelto S/ {fmtMonto(devuelto)}</span>
                        )}
                        <span className={saldo <= 0 ? styles.gastadoPasado : styles.gastadoDentro}>
                          {' '}({saldo <= 0 ? 'Agotado' : `S/ ${fmtMonto(saldo)} de saldo`})
                        </span>
                      </div>
                    );
                  })()}
                </div>
                {sol.Fecha_Solicitud && (
                  <div className={styles.modalField}>
                    <span className={styles.modalFieldLabel}>Fecha solicitud</span>
                    <span className={styles.modalFieldVal}>{fmtFecha(sol.Fecha_Solicitud)}</span>
                  </div>
                )}
                {sol.Km_Inicio_Dia != null && (
                  <div className={styles.modalField}>
                    <span className={styles.modalFieldLabel}>Km al solicitar</span>
                    <span className={styles.modalFieldVal}>{Number(sol.Km_Inicio_Dia).toLocaleString()} km</span>
                  </div>
                )}
                {sol.Supervisor && (
                  <div className={`${styles.modalField} ${styles.modalFieldFull}`}>
                    <span className={styles.modalFieldLabel}>
                      {sol.Estado === 'Rechazado' ? 'Rechazó' : sol.Estado === 'En espera' ? 'Asignado a' : 'Aprobó'}
                    </span>
                    <span className={styles.modalFieldVal}>{sol.Supervisor}</span>
                  </div>
                )}
                {sol.ObsRechazo && (
                  <div className={`${styles.modalField} ${styles.modalFieldFull}`}>
                    <span className={styles.modalFieldLabel}>Motivo rechazo</span>
                    <span className={`${styles.modalFieldVal} ${styles.modalObs}`}>{sol.ObsRechazo}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const solsFiltradas = useMemo(() => {
    return [...solsBase]
      .filter(s => filtroEstado === 'Todos' || s.Estado === filtroEstado)
      .sort((a, b) => (b.Fecha_Solicitud || '').localeCompare(a.Fecha_Solicitud || ''));
  }, [solsBase, filtroEstado]);

  const renderSolicitudes = () => (
    <div className={styles.section}>
      <div className={styles.stickyZone}>
        <TabFilterBar showSearch showEstado count={`${solsFiltradas.length} solicitudes`} />
      </div>

      {cargando && <div className={styles.stateWrap}><div className={styles.spinner} /><p>Cargando…</p></div>}
      {error   && <div className={styles.errorBanner}><span>{error}</span><button onClick={cargar}>Reintentar</button></div>}

      {!cargando && !error && solsFiltradas.length === 0 && (
        <div className={styles.stateWrap}>
          <span className={styles.stateIcon}>💰</span>
          <p>Sin solicitudes para estos filtros.</p>
          {hayFiltros && <button className={styles.btnLimpiar} onClick={limpiar}>Limpiar filtros</button>}
        </div>
      )}

      {!cargando && !error && solsFiltradas.length > 0 && (
        <>
          {/* Resumen rápido */}
          <div className={styles.kpiRow} style={{marginBottom:8}}>
            <div className={styles.kpi}>
              <span className={styles.kpiNum}>{solsFiltradas.length}</span>
              <span className={styles.kpiLabel}>Mostradas</span>
              <span className={styles.kpiSub}>S/ {fmtMonto(solsFiltradas.reduce((a,s)=>a+Number(s.Monto||0),0))}</span>
            </div>
            <div className={`${styles.kpi} ${styles.kpiEspera}`}>
              <span className={styles.kpiNum}>{solsFiltradas.filter(s=>s.Estado==='En espera').length}</span>
              <span className={styles.kpiLabel}>Pendientes</span>
            </div>
            <div className={`${styles.kpi} ${styles.kpiAprobado}`}>
              <span className={styles.kpiNum}>{solsFiltradas.filter(s=>s.Estado==='Aprobado').length}</span>
              <span className={styles.kpiLabel}>Aprobadas</span>
            </div>
            <div className={`${styles.kpi} ${styles.kpiRechazado}`}>
              <span className={styles.kpiNum}>{solsFiltradas.filter(s=>s.Estado==='Rechazado').length}</span>
              <span className={styles.kpiLabel}>Rechazadas</span>
            </div>
          </div>

          <p className={styles.clickHint}>Toca una fila para ver el detalle completo</p>

          {/* Desktop table */}
          <div className={styles.tableWrap}>
            <table className={styles.tabla}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Conductor</th>
                  <th>Placa</th>
                  <th>Proyecto</th>
                  <th>Km Inicio</th>
                  <th>Km Solicitud</th>
                  <th>Monto solicitado</th>
                  <th>Gastado</th>
                  <th>Estado</th>
                  <th>Revisor</th>
                  {!soloLectura && <th>Acción</th>}
                </tr>
              </thead>
              <tbody>
                {solsFiltradas.map(sol => (
                  <tr key={sol.id} className={styles.trClickable} onClick={() => setModalSol(sol)}>
                    <td className={styles.tdMuted}>{fmtFecha(sol.Fecha_Solicitud)}</td>
                    <td><strong>{sol.Conductor || '—'}</strong></td>
                    <td>{sol.Placa || '—'}</td>
                    <td className={styles.tdSub}>{sol.Proyecto || '—'}</td>
                    <td className={styles.tdNum}>{sol.Km_Inicio_Dia != null ? `${Number(sol.Km_Inicio_Dia).toLocaleString()} km` : <span className={styles.tdSub}>—</span>}</td>
                    <td className={styles.tdNum}>{sol.Km_solicitud != null ? `${Number(sol.Km_solicitud).toLocaleString()} km` : <span className={styles.tdSub}>—</span>}</td>
                    <td className={styles.tdNum}><strong>S/ {fmtMonto(sol.Monto)}</strong></td>
                    <td>{(() => {
                      const esActiva = sol.Estado === 'Depositado' || sol.Estado === 'Cerrado';
                      if (!esActiva) return <span className={styles.tdSub}>—</span>;
                      const gastado  = Number(sol.Gastado  || 0);
                      const devuelto = Number(sol.Devuelto || 0);
                      const saldo    = Math.max(0, Number(sol.Monto) - gastado - devuelto);
                      return (
                        <div className={styles.gastadoSi}>
                          <span>S/ {fmtMonto(gastado)}{devuelto > 0 && ` (+S/ ${fmtMonto(devuelto)} devuelto)`}</span>
                          <span className={styles.gastadoGal}>saldo: S/ {fmtMonto(saldo)}</span>
                        </div>
                      );
                    })()}</td>
                    <td>
                      <BadgeEstado estado={sol.Estado} />
                      {sol.Fecha_Depositado && (
                        <span className={styles.fechaDepositado} title={`Fecha depósito: ${fmtFecha(sol.Fecha_Depositado)}`}>
                          {fmtFecha(sol.Fecha_Depositado)}
                        </span>
                      )}
                      {sol.Estado === 'Cerrado' && sol.FechaCierre && (
                        <span className={styles.fechaCierre} title={`Fecha cierre: ${fmtFecha(sol.FechaCierre)}`}>
                          → {fmtFecha(sol.FechaCierre)}
                        </span>
                      )}
                    </td>
                    <td>
                      {sol.Supervisor
                        ? sol.Estado === 'En espera'
                          ? <span className={styles.supAsignado}>→ {sol.Supervisor}</span>
                          : sol.Estado === 'Rechazado'
                            ? <span className={styles.supRechazado}>✕ {sol.Supervisor}</span>
                            : <span className={styles.supAprobado}>✓ {sol.Supervisor}</span>
                        : <span className={styles.tdSub}>—</span>}
                    </td>
                    {!soloLectura && (
                      <td onClick={e => e.stopPropagation()}>
                        {sol.Estado === 'En espera' && (
                          <div className={styles.accionBtns}>
                            <button className={`${styles.accionBtn} ${styles.accionAprobar}`}
                              onClick={() => setAccionPend({ sol, tipo: 'aprobar' })}>✓ Aprobar</button>
                            <button className={`${styles.accionBtn} ${styles.accionRechazar}`}
                              onClick={() => setAccionPend({ sol, tipo: 'rechazar' })}>✕ Rechazar</button>
                          </div>
                        )}
                        {sol.Estado === 'Aprobado' && (
                          <button className={`${styles.accionBtn} ${styles.accionDepositar}`}
                            onClick={() => setAccionPend({ sol, tipo: 'depositar' })}>💵 Depositado</button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className={styles.cards}>
            {solsFiltradas.map(sol => (
              <div key={sol.id} className={styles.card} onClick={() => setModalSol(sol)}>
                <div className={styles.cardTop}>
                  <div>
                    <strong>{sol.Conductor || '—'}</strong>
                    {sol.Proyecto && <span className={styles.cardProyecto}>{sol.Proyecto}</span>}
                    <span className={styles.cardPlaca}>{sol.Placa}</span>
                  </div>
                  <div className={styles.cardTopRight}>
                    <span className={styles.cardFecha}>{fmtFecha(sol.Fecha_Solicitud)}</span>
                    <BadgeEstado estado={sol.Estado} />
                  </div>
                </div>
                <div className={styles.cardBody}>
                  {sol.Km_Inicio_Dia != null && (
                    <div className={styles.cardRow}>
                      <span>Km Inicio Día</span>
                      <span>{Number(sol.Km_Inicio_Dia).toLocaleString()} km</span>
                    </div>
                  )}
                  {sol.Km_solicitud != null && (
                    <div className={styles.cardRow}>
                      <span>Km Solicitud</span>
                      <span>{Number(sol.Km_solicitud).toLocaleString()} km</span>
                    </div>
                  )}
                  <div className={styles.cardRow}>
                    <span>Monto solicitado</span>
                    <strong>S/ {fmtMonto(sol.Monto)}</strong>
                  </div>
                  <div className={styles.cardRow}>
                    <span>Gastado</span>
                    {(() => {
                      const esActiva = sol.Estado === 'Depositado' || sol.Estado === 'Cerrado';
                      if (!esActiva) return <span className={styles.tdSub}>—</span>;
                      const gastado  = Number(sol.Gastado  || 0);
                      const devuelto = Number(sol.Devuelto || 0);
                      const saldo    = Math.max(0, Number(sol.Monto) - gastado - devuelto);
                      return (
                        <span className={styles.gastadoSiInline}>
                          S/ {fmtMonto(gastado)}{devuelto > 0 && ` +S/ ${fmtMonto(devuelto)} dev.`} · saldo S/ {fmtMonto(saldo)}
                        </span>
                      );
                    })()}
                  </div>
                  {sol.Supervisor && (
                    <div className={styles.cardRow}>
                      <span>
                        {sol.Estado === 'Rechazado' ? 'Rechazó'
                          : sol.Estado === 'En espera' ? 'Asignado a'
                          : 'Aprobó'}
                      </span>
                      <span>{sol.Supervisor}</span>
                    </div>
                  )}
                </div>
                {!soloLectura && (sol.Estado === 'En espera' || sol.Estado === 'Aprobado') && (
                  <div className={styles.cardAcciones} onClick={e => e.stopPropagation()}>
                    {sol.Estado === 'En espera' && (
                      <>
                        <button className={`${styles.accionBtn} ${styles.accionAprobar}`}
                          onClick={() => setAccionPend({ sol, tipo: 'aprobar' })}>✓ Aprobar</button>
                        <button className={`${styles.accionBtn} ${styles.accionRechazar}`}
                          onClick={() => setAccionPend({ sol, tipo: 'rechazar' })}>✕ Rechazar</button>
                      </>
                    )}
                    {sol.Estado === 'Aprobado' && (
                      <button className={`${styles.accionBtn} ${styles.accionDepositar}`}
                        onClick={() => setAccionPend({ sol, tipo: 'depositar' })}>💵 Depositado</button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );

  const renderDashboard = () => (
    <div className={styles.dashSection}>
      <div className={styles.stickyZone}>
        {/* ── Resumen KPIs ── */}
        <div className={styles.dashKpiRow}>
          {[
            {
              label: 'Km totales',
              actual: regsGraf.reduce((a,r)=>{const k=Number(r.Km_final)-Number(r.Km_inicio);return a+(k>0?k:0);},0),
              anterior: regsGrafAnterior.reduce((a,r)=>{const k=Number(r.Km_final)-Number(r.Km_inicio);return a+(k>0?k:0);},0),
              fmt: v => v.toLocaleString()+' km',
            },
            {
              label: 'Galones cargados',
              actual: regsGraf.filter(r=>r.Recarga_Combustible).reduce((a,r)=>a+Number(r.Galones||0),0),
              anterior: regsGrafAnterior.filter(r=>r.Recarga_Combustible).reduce((a,r)=>a+Number(r.Galones||0),0),
              fmt: v => v.toFixed(1)+' gal',
            },
            {
              label: 'Costo combustible',
              actual: regsGraf.filter(r=>r.Recarga_Combustible).reduce((a,r)=>a+Number(r.Costo||0),0),
              anterior: regsGrafAnterior.filter(r=>r.Recarga_Combustible).reduce((a,r)=>a+Number(r.Costo||0),0),
              fmt: v => 'S/ '+fmtMonto(v),
            },
            {
              label: 'Vehículos activos',
              actual: new Set(regsGraf.map(r=>r.Vehiculo_ID).filter(Boolean)).size,
              anterior: new Set(regsGrafAnterior.map(r=>r.Vehiculo_ID).filter(Boolean)).size,
              fmt: v => v+' unidades',
            },
          ].map(({label,actual,anterior,fmt})=>{
            const delta = (periodoAnterior && anterior > 0) ? Math.round((actual-anterior)/anterior*100) : null;
            return (
              <div key={label} className={styles.dashKpi}>
                <span className={styles.dashKpiVal}>{fmt(actual)}</span>
                <span className={styles.dashKpiLabel}>{label}</span>
                {delta !== null && (
                  <span className={delta >= 0 ? styles.dashKpiDeltaUp : styles.dashKpiDeltaDown}>
                    {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}% vs período anterior
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {crossFilter && (
          <div className={styles.crossFilterChip}>
            Filtrado por: <strong>{crossFilter.label}</strong>
            <button onClick={() => setCrossFilter(null)}>✕</button>
          </div>
        )}
        <TabFilterBar />
      </div>

      {cargando ? (
        <div className={styles.stateWrap}><div className={styles.spinner} /><p>Cargando datos…</p></div>
      ) : (
        <>
          {/* ── Sección Km recorrido ── */}
          <p className={styles.dashSectionTitle}>📏 Km recorrido</p>
          <div className={styles.grafGrid}>
            <GrafCard title="Suma de Km recorrido por mes" empty={kmPorMes.length===0}>
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={kmPorMes} margin={{top:22,right:8,left:0,bottom:4}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                  <XAxis dataKey="mes" tickFormatter={fmtMes} tick={{fontSize:10}} />
                  <YAxis tick={{fontSize:10}} unit=" km" width={50} />
                  <Tooltip contentStyle={tooltipStyle} formatter={v=>[`${v.toLocaleString()} km`,'Km']} labelFormatter={fmtMes} />
                  <Bar dataKey="km" fill="#1a3a6b" radius={[4,4,0,0]} cursor="pointer"
                    onClick={(data) => toggleCrossFilter('mes', data.mes, fmtMes(data.mes))}>
                    <LabelList dataKey="km" position="top" style={{fontSize:9,fill:'#374151'}} formatter={v=>v>0?v.toLocaleString():''} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </GrafCard>

            <GrafCard title="Suma de Km por conductor" empty={kmPorConductor.length===0}>
              <ResponsiveContainer width="100%" height={Math.max(200, kmPorConductor.length*44)}>
                <BarChart data={kmPorConductor} layout="vertical" margin={{top:4,right:44,left:4,bottom:4}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" horizontal={false} />
                  <XAxis type="number" tick={{fontSize:9}} unit=" km" />
                  <YAxis type="category" dataKey="conductor" tick={{fontSize:10}} width={92} />
                  <Tooltip contentStyle={tooltipStyle} formatter={v=>[`${v.toLocaleString()} km`,'Km']} />
                  <Bar dataKey="km" fill="#2563eb" radius={[0,4,4,0]} cursor="pointer"
                    onClick={(data) => toggleCrossFilter('conductor', data.full, data.conductor)}>
                    <LabelList dataKey="km" position="right" style={{fontSize:9,fill:'#374151'}} formatter={v=>v.toLocaleString()} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </GrafCard>
          </div>

          {/* ── Sección Combustible ── */}
          <p className={styles.dashSectionTitle}>⛽ Combustible</p>
          <div className={styles.grafGrid}>
            <GrafCard title="Galones cargados por día" empty={galonsPorDia.length===0} emptyMsg="Sin registros de combustible.">
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={galonsPorDia} margin={{top:22,right:8,left:0,bottom:4}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                  <XAxis dataKey="fecha" tickFormatter={fmtEje} tick={{fontSize:10}} />
                  <YAxis tick={{fontSize:10}} unit=" gal" width={44} />
                  <Tooltip contentStyle={tooltipStyle} formatter={v=>[`${Number(v).toFixed(2)} gal`,'Galones']} labelFormatter={fmtFecha} />
                  <Bar dataKey="galones" fill="#0ea5e9" radius={[4,4,0,0]} cursor="pointer"
                    onClick={(data) => toggleCrossFilter('fecha', data.fecha, fmtFecha(data.fecha))}>
                    <LabelList dataKey="galones" position="top" style={{fontSize:9,fill:'#374151'}} formatter={v=>Number(v).toFixed(1)} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </GrafCard>

            <GrafCard title="Costo combustible por día (S/)" empty={galonsPorDia.length===0} emptyMsg="Sin registros de combustible.">
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={galonsPorDia} margin={{top:22,right:8,left:0,bottom:4}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                  <XAxis dataKey="fecha" tickFormatter={fmtEje} tick={{fontSize:10}} />
                  <YAxis tick={{fontSize:10}} tickFormatter={v=>`S/${v}`} width={52} />
                  <Tooltip contentStyle={tooltipStyle} formatter={v=>[`S/ ${fmtMonto(v)}`,'Costo']} labelFormatter={fmtFecha} />
                  <Bar dataKey="costo" fill="#0f766e" radius={[4,4,0,0]} cursor="pointer"
                    onClick={(data) => toggleCrossFilter('fecha', data.fecha, fmtFecha(data.fecha))}>
                    <LabelList dataKey="costo" position="top" style={{fontSize:9,fill:'#374151'}} formatter={v=>v>0?`S/${Number(v).toFixed(0)}`:''} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </GrafCard>

            <GrafCard
              title="Gasto de km específico (gal/km)"
              empty={gastoKmTimeSeries.vehicles.length===0}
              emptyMsg="Se necesitan ≥ 2 recargas consecutivas por vehículo."
            >
              <p className={styles.grafSubtitle}>Gal cargados ÷ (Km actual – Km anterior) · por vehículo</p>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={gastoKmTimeSeries.data} margin={{top:8,right:24,left:0,bottom:4}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                  <XAxis dataKey="fecha" tickFormatter={fmtEje} tick={{fontSize:10}} />
                  <YAxis tick={{fontSize:10}} tickFormatter={v=>`${v}`} width={52} unit=" gal/km" />
                  <Tooltip contentStyle={tooltipStyle}
                    formatter={(v, name) => [`${Number(v).toFixed(4)} gal/km`, name.replace('_gal','')]}
                    labelFormatter={fmtFecha} />
                  <Legend wrapperStyle={{fontSize:11}} formatter={n=>n.replace('_gal','')} />
                  {gastoKmTimeSeries.vehicles.map((v,i) => (
                    <Line key={v} type="monotone" dataKey={`${v}_gal`}
                      name={`${v}_gal`}
                      stroke={VEH_COLORS[i % VEH_COLORS.length]}
                      strokeWidth={2} dot={{ r:4, strokeWidth:1.5 }}
                      activeDot={{ r:6 }} connectNulls />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </GrafCard>

            <GrafCard
              title="Precio por km (S/-km)"
              empty={gastoKmTimeSeries.vehicles.length===0}
              emptyMsg="Se necesitan ≥ 2 recargas consecutivas por vehículo."
            >
              <p className={styles.grafSubtitle}>Costo cargado ÷ (Km actual – Km anterior) · por vehículo</p>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={gastoKmTimeSeries.data} margin={{top:8,right:24,left:0,bottom:4}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" />
                  <XAxis dataKey="fecha" tickFormatter={fmtEje} tick={{fontSize:10}} />
                  <YAxis tick={{fontSize:10}} tickFormatter={v=>`S/${v}`} width={56} />
                  <Tooltip contentStyle={tooltipStyle}
                    formatter={(v, name) => [`S/ ${Number(v).toFixed(3)}/km`, name.replace('_s','')]}
                    labelFormatter={fmtFecha} />
                  <Legend wrapperStyle={{fontSize:11}} formatter={n=>n.replace('_s','')} />
                  {gastoKmTimeSeries.vehicles.map((v,i) => (
                    <Line key={v} type="monotone" dataKey={`${v}_s`}
                      name={`${v}_s`}
                      stroke={VEH_COLORS[i % VEH_COLORS.length]}
                      strokeWidth={2} dot={{ r:4, strokeWidth:1.5 }}
                      activeDot={{ r:6 }} connectNulls />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </GrafCard>
          </div>

          {/* ── Sección Flota ── */}
          <p className={styles.dashSectionTitle}>🚚 Flota</p>
          <div className={styles.grafGrid}>
            <GrafCard title="Estado de la flota" empty={datosEstadoFlota.length===0}>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={datosEstadoFlota} dataKey="cantidad" nameKey="estado" cx="50%" cy="50%"
                    innerRadius={48} outerRadius={78} paddingAngle={2}
                    label={({cantidad}) => `${cantidad}`}>
                    {datosEstadoFlota.map(d => <Cell key={d.estado} fill={d.color} />)}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(v,name)=>[`${v} vehículo${v!==1?'s':''}`, name]} />
                  <Legend wrapperStyle={{fontSize:11}} />
                </PieChart>
              </ResponsiveContainer>
            </GrafCard>

            <GrafCard title="Top vehículos por km recorrido" empty={kmPorVehiculo.length===0}>
              <ResponsiveContainer width="100%" height={Math.max(200, kmPorVehiculo.length*44)}>
                <BarChart data={kmPorVehiculo} layout="vertical" margin={{top:4,right:44,left:4,bottom:4}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f3f8" horizontal={false} />
                  <XAxis type="number" tick={{fontSize:9}} unit=" km" />
                  <YAxis type="category" dataKey="vehiculo" tick={{fontSize:10}} width={70} />
                  <Tooltip contentStyle={tooltipStyle}
                    formatter={(v,_,p)=>[`${v.toLocaleString()} km · ${p.payload.galones.toFixed(1)} gal · S/ ${fmtMonto(p.payload.costo)}`,'Vehículo']} />
                  <Bar dataKey="km" fill="#9333ea" radius={[0,4,4,0]} cursor="pointer"
                    onClick={(data) => toggleCrossFilter('vehiculo', data.vehiculo, data.vehiculo)}>
                    <LabelList dataKey="km" position="right" style={{fontSize:9,fill:'#374151'}} formatter={v=>v.toLocaleString()} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </GrafCard>
          </div>

          {/* ── Drill-down: registros detrás del filtro/selección actual ── */}
          {(() => {
            const lista = [...regsGraf].sort((a,b) => Number(b.id||0) - Number(a.id||0));
            const truncado = lista.length > 200;
            const visibles = truncado ? lista.slice(0,200) : lista;
            return (
              <>
                <p className={styles.dashSectionTitle}>
                  {crossFilter ? `📋 Registros — ${crossFilter.label}` : '📋 Registros del período filtrado'} ({lista.length})
                </p>
                {visibles.length === 0 ? (
                  <div className={styles.stateWrap}>
                    <span className={styles.stateIcon}>📋</span>
                    <p>Sin registros para estos filtros.</p>
                  </div>
                ) : (
                  <>
                    <div className={styles.tableWrap}>
                      <table className={styles.tabla}>
                        <thead>
                          <tr>
                            <th>Fecha</th>
                            <th>Conductor / Proyecto</th>
                            <th>Placa</th>
                            <th>Km Inicio</th>
                            <th>Km Final</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibles.map(reg => {
                            const tieneKmFinal = reg.Km_final && Number(reg.Km_final) > 0;
                            return (
                              <tr key={reg.id} className={styles.trClickable} onClick={() => setModalReg(reg)}>
                                <td className={styles.tdMuted}>{fmtFecha(regFecha(reg))}</td>
                                <td>
                                  <strong>{reg.Conductor || '—'}</strong>
                                  {reg.Proyecto && <span className={styles.tdProyecto}>{reg.Proyecto}</span>}
                                </td>
                                <td>{reg.Vehiculo_ID || '—'}</td>
                                <td className={styles.tdNum}>{reg.Km_inicio ? `${Number(reg.Km_inicio).toLocaleString()} km` : '—'}</td>
                                <td className={styles.tdNum}>
                                  {tieneKmFinal
                                    ? `${Number(reg.Km_final).toLocaleString()} km`
                                    : <span className={styles.pendiente}>En ruta</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className={styles.cards}>
                      {visibles.map(reg => {
                        const tieneKmFinal = reg.Km_final && Number(reg.Km_final) > 0;
                        return (
                          <div key={reg.id} className={styles.card} onClick={() => setModalReg(reg)}>
                            <div className={styles.cardTop}>
                              <div>
                                <strong>{reg.Conductor || '—'}</strong>
                                {reg.Proyecto && <span className={styles.cardProyecto}>{reg.Proyecto}</span>}
                                <span className={styles.cardPlaca}>{reg.Vehiculo_ID}</span>
                              </div>
                              <span className={styles.cardFecha}>{fmtFecha(regFecha(reg))}</span>
                            </div>
                            <div className={styles.cardBody}>
                              <div className={styles.cardRow}>
                                <span>Km Inicio</span>
                                <span>{reg.Km_inicio ? Number(reg.Km_inicio).toLocaleString() : '—'}</span>
                              </div>
                              <div className={styles.cardRow}>
                                <span>Km Final</span>
                                {tieneKmFinal
                                  ? <span>{Number(reg.Km_final).toLocaleString()}</span>
                                  : <span className={styles.pendiente}>En ruta</span>}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {truncado && <p className={styles.grafSubtitle}>Mostrando los 200 más recientes de {lista.length} — usa Registros diarios para el listado completo.</p>}
                  </>
                )}
              </>
            );
          })()}
        </>
      )}
    </div>
  );

  // ── Main render ───────────────────────────────────────────────────────────
  return (
    <div className={styles.root}>
      {renderModal()}
      {renderModalFotos()}
      {renderSolModal()}
      {renderConfirmModal()}
      <header className={styles.navbar}>
        <div className={styles.navLeft}>
          <img src="/ATC_logo_oficial.png" alt="ATC" className={styles.navLogo} />
          <div>
            <div className={styles.navTitle}>Control de Flota</div>
            <div className={styles.navSub}>Logística · Todos los proyectos</div>
          </div>
        </div>
        <div className={styles.navRight}>
          <span className={styles.navUser}>{usuario.Title}</span>

          {/* Notificaciones de alertas de hoy — visibles desde cualquier pestaña */}
          {alertasNavbar.length > 0 && (
            <div className={styles.notifWrap}>
              <button className={styles.notifBtn} onClick={() => setShowNotif(v => !v)}>
                ⚠ <span className={styles.notifBadge}>{alertasNavbar.length}</span>
              </button>
              {showNotif && (
                <>
                  <div className={styles.notifOverlay} onClick={() => setShowNotif(false)} />
                  <div className={styles.notifDropdown}>
                    <p className={styles.notifDropHeader}>
                      {alertasNavbar.length} conductor{alertasNavbar.length !== 1 ? 'es' : ''} sin cerrar hoy
                    </p>
                    <div className={styles.notifDropList}>
                      {alertasNavbar.map(a => (
                        <button key={a.conductor} className={styles.notifDropItem}
                          onClick={() => { setTab('flota'); setFechaSup(hoyISO()); setShowNotif(false); }}>
                          <span className={styles.notifDropIcon}>
                            {a.tipo === 'incompleto' ? '⏰' : '🔴'}
                          </span>
                          <div className={styles.notifDropBody}>
                            <span className={styles.notifDropName}>
                              {a.conductor}
                              {a.placa && <span className={styles.notifDropPlaca}>{a.placa}</span>}
                            </span>
                            <span className={styles.notifDropMsg}>{a.msgs[0]}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                    <button className={styles.notifDropFooter}
                      onClick={() => { setTab('flota'); setFechaSup(hoyISO()); setShowNotif(false); }}>
                      Ver en Conductores →
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          <button className={styles.logoutBtn} onClick={onLogout}>Salir</button>
        </div>
      </header>

      <div className={styles.body}>
        {/* ── Sidebar izquierdo ── */}
        <aside className={styles.sidebar}>
          <div className={styles.sideUser}>
            <div className={styles.sideAvatar}>{(usuario.Title || 'L').charAt(0).toUpperCase()}</div>
            <div>
              <p className={styles.sideNombre}>{usuario.Title}</p>
              <p className={styles.sideRol}>{(usuario.rol || 'logistica').charAt(0).toUpperCase() + (usuario.rol || 'logistica').slice(1)}</p>
            </div>
          </div>

          <nav className={styles.sideNav}>
            {NAV.map(({ key, icon, label }) => (
              <button key={key}
                className={`${styles.sideNavBtn} ${tab === key ? styles.sideNavActive : ''}`}
                onClick={() => setTab(key)}
              >
                <span className={styles.sideNavIcon}>{icon}</span>
                <span>{label}</span>
              </button>
            ))}
          </nav>

        </aside>

        {/* ── Contenido principal ── */}
        <div className={styles.mainCol}>
          {tab === 'diarios'     && renderDiarios()}
          {tab === 'recargas'    && renderRecargas()}
          {tab === 'solicitudes' && renderSolicitudes()}
          {tab === 'flota'       && renderSupervision()}
          {tab === 'dashboard'   && renderDashboard()}
        </div>
      </div>

      {/* Mobile bottom nav */}
      <nav className={styles.bottomNav}>
        {NAV.map(({ key, icon, label }) => (
          <button key={key}
            className={`${styles.bottomBtn} ${tab === key ? styles.bottomBtnActive : ''}`}
            onClick={() => setTab(key)}
          >
            <span>{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};

export default LogisticaDashboard;
