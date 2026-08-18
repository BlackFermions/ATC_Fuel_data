import { useState, useEffect, useRef, useMemo } from 'react';

import styles from './RegistroForm.module.css';
import { buscarRegistroHoy, guardarRegistro, subirRecibo, subirFoto, reportarError, getHistorialConductor, getStatsKm, getMisSolicitudes } from '../api/graphApi';
import { computeSaldos, presupuestosActivos } from '../utils/presupuesto';

const sf2 = (n) => n === 0 ? 0 : +Number(n).toPrecision(2);
const regFecha = (r) => (r.Title || '').substring(0, 10);

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const hoyText = () => new Date().toLocaleDateString('es-PE', {
  weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
});
const buildTitle = (placa, conductorId) => `${hoyISO()}_${placa}_${conductorId}`;

const FotoInput = ({ preview, onFile, alt = 'foto' }) => {
  const camRef = useRef();
  const galRef = useRef();
  const handle = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    onFile(f);
    e.target.value = '';
  };
  return (
    <>
      <input ref={camRef} type="file" accept="image/*" capture="environment"
        style={{ display: 'none' }} onChange={handle} />
      <input ref={galRef} type="file" accept="image/*"
        style={{ display: 'none' }} onChange={handle} />
      {preview ? (
        <div className={styles.previewWrapper}>
          <img src={preview} alt={alt} className={styles.previewImg} />
          <div className={styles.fotoBtns}>
            <button type="button" className={styles.fotoBtn}
              onClick={() => camRef.current.click()}>📷 Cámara</button>
            <button type="button" className={styles.fotoBtn}
              onClick={() => galRef.current.click()}>🖼 Galería</button>
          </div>
        </div>
      ) : (
        <div className={styles.fotoBtns}>
          <button type="button" className={styles.fotoBtn}
            onClick={() => camRef.current.click()}>📷 Tomar foto</button>
          <button type="button" className={styles.fotoBtn}
            onClick={() => galRef.current.click()}>🖼 Elegir de galería</button>
        </div>
      )}
    </>
  );
};

const AlertaInline = ({ alerta }) => {
  if (!alerta) return null;
  if (alerta.nivel === 'ok') return <div className={styles.alertaOk}>{alerta.msg}</div>;
  const cls = alerta.nivel === 'error'   ? styles.alertaError
            : alerta.nivel === 'naranja' ? styles.alertaNaranja
            :                              styles.alertaWarn;
  return (
    <div className={cls}>
      <p className={styles.alertaMsg}>{alerta.msg}</p>
      {alerta.detalle && <p className={styles.alertaDetalle}>{alerta.detalle}</p>}
    </div>
  );
};

// Muestra un resumen de lo ya registrado hoy
const ResumenDia = ({ accion, registro, onVolver, onAgregarDev }) => {
  const r = registro;
  const tieneRecarga = Number(r?.Galones) > 0;
  const tieneDev     = Number(r?.Monto_devolucion) > 0;
  const soloDevTitle = !tieneRecarga && tieneDev;
  return (
    <div className={styles.resumenBox}>
      <p className={styles.resumenTitulo}>
        {accion === 'inicio'      && '✅ Km inicial ya registrado hoy'}
        {accion === 'cierre'      && '✅ Km final ya registrado hoy'}
        {accion === 'combustible' && (
          soloDevTitle ? '✅ Devolución ya registrada hoy'
          : tieneRecarga && tieneDev ? '✅ Recarga y devolución registradas hoy'
          : '✅ Combustible ya registrado hoy'
        )}
      </p>
      <div className={styles.resumenGrid}>
        {r.Km_inicio  != null && <div className={styles.resumenItem}><span>Km inicio</span><strong>{r.Km_inicio}</strong></div>}
        {r.Km_final   != null && <div className={styles.resumenItem}><span>Km final</span><strong>{r.Km_final}</strong></div>}
        {tieneRecarga && r.Km_recarga != null && Number(r.Km_recarga) > 0 && <div className={styles.resumenItem}><span>Km recarga</span><strong>{r.Km_recarga}</strong></div>}
        {tieneRecarga && <div className={styles.resumenItem}><span>Galones</span><strong>{r.Galones}</strong></div>}
        {tieneRecarga && r.Costo != null && <div className={styles.resumenItem}><span>Costo</span><strong>S/ {r.Costo}</strong></div>}
        {tieneDev && <div className={styles.resumenItem}><span>💵 Monto devuelto</span><strong>S/ {Number(r.Monto_devolucion).toFixed(2)}</strong></div>}
        {r.Km_inicio && r.Km_final && (
          <div className={styles.resumenItem}><span>Recorrido</span><strong>{r.Km_final - r.Km_inicio} km</strong></div>
        )}
      </div>
      {onAgregarDev && (
        <button className={styles.volverBtn} style={{ borderColor: '#b91c1c', color: '#b91c1c' }} onClick={onAgregarDev}>
          💵 Registrar devolución a ATC
        </button>
      )}
      <button className={styles.volverBtn} onClick={onVolver}>← Volver al menú</button>
    </div>
  );
};

const parsearMensaje = (rawError) => {
  try {
    const d = JSON.parse(rawError);
    // Errores de validación de negocio (p.ej. "sin presupuesto") llegan como
    // string plano — se muestran tal cual, sin pasar por los casos de abajo.
    if (typeof d === 'string') return d;
    const e = d.error ?? '';
    if (e.includes('Faltan datos'))       return 'La foto es demasiado grande o no llegó al servidor.';
    if (e.includes('Imagen inválida'))    return 'La foto no pudo procesarse. Intenta con otra imagen.';
    if (e.includes('subir archivo'))      return 'No se pudo guardar la foto en el servidor.';
    if (e.includes('autenti'))            return 'Error de autenticación con el servidor.';
    if (e.includes('crear registro') || e.includes('guardar'))
                                          return 'No se pudo guardar el registro. Verifica tu conexión.';
    return e || 'Error inesperado. Toca "Reportar" para avisarme.';
  } catch {
    if (/network|failed to fetch/i.test(rawError)) return 'Sin conexión. Verifica tu red e intenta de nuevo.';
    return rawError || 'Error al enviar el registro.';
  }
};

// ─── Componente principal ─────────────────────────────────────────────────────
const RegistroForm = ({ usuario, accion, vehiculoInicial, onVolver }) => {
  const [buscando, setBuscando] = useState(false);
  const [registro, setRegistro] = useState(null);
  const [modo,     setModo]     = useState(null); // 'form' | 'completo'
  const [enviando,      setEnviando]      = useState(false);
  const [exito,         setExito]         = useState(false);
  const [error,         setError]         = useState('');
  const [errorDetalle,  setErrorDetalle]  = useState('');
  const [pasoFallido,    setPasoFallido]    = useState('');
  const [payloadFallido, setPayloadFallido] = useState(null);
  const [reportado,     setReportado]     = useState(false);

  const [kmInicio,      setKmInicio]      = useState('');
  const [kmFinal,       setKmFinal]       = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [kmRecarga,     setKmRecarga]     = useState('');
  const [galones,       setGalones]       = useState('');
  const [costo,         setCosto]         = useState('');
  const [imagen,        setImagen]        = useState(null);
  const [preview,       setPreview]       = useState(null);
  const [fotoInicio,    setFotoInicio]    = useState(null);
  const [prevInicio,    setPrevInicio]    = useState(null);
  const [fotoCierre,    setFotoCierre]    = useState(null);
  const [prevCierre,    setPrevCierre]    = useState(null);
  const [prevKmFinal,   setPrevKmFinal]   = useState(undefined); // undefined=cargando, null=sin prev, 'sin_final'=sin km_final, number=ok
  const [condStats,     setCondStats]     = useState(null);      // { km?, galones?, costo? } por conductor
  const [vehStats,      setVehStats]      = useState(null);      // { km?, galones?, costo? } por placa (fallback)
  const [historialAll,  setHistorialAll]  = useState([]);
  const [misSols,       setMisSols]       = useState([]);
  const [solsCargaFallida, setSolsCargaFallida] = useState(false);
  const [esDev,         setEsDev]         = useState(false); // false=recarga, true=devolución
  const [soloDev,       setSoloDev]       = useState(false); // oculta toggle, sólo devolución
  const [montoDevolucion, setMontoDevolucion] = useState('');
  const [imagenDev,     setImagenDev]     = useState(null);
  const [previewDev,    setPreviewDev]    = useState(null);

  const placa    = vehiculoInicial?.Placa || vehiculoInicial?.Title || '';
  const proyecto = [vehiculoInicial?.Proyecto, vehiculoInicial?.Subproyecto]
    .filter(Boolean).join(' - ');

  // Presupuesto disponible para ESTE vehículo — el dinero se gasta por
  // vehículo, no solo por conductor, así que "misSols" (todas las solicitudes
  // del conductor) se filtra siempre por la placa seleccionada.
  const activosVehiculo = useMemo(() => {
    const saldos = computeSaldos(misSols);
    return presupuestosActivos(saldos)
      .filter(s => (s.Placa || '').toUpperCase() === placa.toUpperCase());
  }, [misSols, placa]);

  // Sin presupuesto depositado (o ya agotado) para este vehículo: la recarga
  // queda bloqueada hasta que llegue un nuevo depósito.
  // Si getMisSolicitudes falló al cargar (solsCargaFallida), no bloqueamos —
  // mostramos aviso de reintento en vez del candado de "sin presupuesto".
  const sinPresupuestoRecarga = accion === 'combustible' && !esDev && !solsCargaFallida && activosVehiculo.length === 0;

  const saldoActualVehiculo = activosVehiculo[0]?.saldo ?? 0;
  // El costo de la recarga no puede superar el saldo disponible de este
  // vehículo (0.005 = medio centavo, tolerancia de redondeo — igual que en el backend).
  const costoExcedeSaldo = accion === 'combustible' && !esDev
    && Number(costo) > saldoActualVehiculo + 0.005;

  // Consulta registro de hoy + último km del vehículo + estadísticas del conductor
  useEffect(() => {
    if (!vehiculoInicial) { setModo('form'); return; }

    const title    = buildTitle(placa, usuario.ID_conductor);
    const placaUp  = placa.toUpperCase();
    const hoy      = hoyISO();
    setBuscando(true);
    setError('');

    Promise.all([
      buscarRegistroHoy(title),
      getHistorialConductor(usuario.Title).catch(() => []),
      getStatsKm().catch(() => ({})),
      getMisSolicitudes(usuario.Title).catch(() => null),
    ]).then(([{ encontrado, registro: reg }, historial, allStats, sols]) => {
      setHistorialAll(historial);
      if (sols === null) {
        setSolsCargaFallida(true);
        setMisSols([]);
      } else {
        setSolsCargaFallida(false);
        setMisSols(sols);
      }
      // ── registro de hoy ──
      if (!encontrado) {
        setRegistro(null);
        setModo('form');
      } else {
        setRegistro(reg);
        const yaCompleto =
          (accion === 'inicio'      && reg.Km_inicio != null) ||
          (accion === 'cierre'      && reg.Km_final  != null) ||
          (accion === 'combustible' && (Number(reg.Galones) > 0 || Number(reg.Monto_devolucion) > 0));
        if (yaCompleto) {
          setModo('completo');
        } else {
          setModo('form');
          if (accion === 'cierre') setKmInicio(reg.Km_inicio ?? '');
        }
      }

      // ── km final anterior del mismo vehículo ──
      const candidatos = historial
        .filter(r => {
          const vf = (r.Vehiculo_ID || '').trim().toUpperCase();
          const vt = ((r.Title || '').split('_')[1] || '').toUpperCase();
          return (vf === placaUp || vt === placaUp) && regFecha(r) < hoy;
        })
        .sort((a, b) => {
          const d = regFecha(b).localeCompare(regFecha(a));
          return d !== 0 ? d : (parseInt(b.id) || 0) - (parseInt(a.id) || 0);
        });
      const prevReg = candidatos[0];
      if (!prevReg) {
        setPrevKmFinal(null);
      } else {
        const pf = Number(prevReg.Km_final) || 0;
        setPrevKmFinal(pf > 0 ? pf : 'sin_final');
      }

      // ── estadísticas del conductor y del vehículo (fallback) ──
      setCondStats(allStats.byConductor?.[usuario.Title] || null);
      setVehStats(allStats.byVeh?.[placaUp] || null);
    })
    .catch(() => setError('Error al verificar registros de hoy.'))
    .finally(() => setBuscando(false));
  }, []);

  const toBase64 = (file) => new Promise((res, rej) => {
    const MAX_PX = 1280;
    const QUALITY = 0.75;
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > MAX_PX || height > MAX_PX) {
        if (width > height) { height = Math.round(height * MAX_PX / width); width = MAX_PX; }
        else                 { width  = Math.round(width  * MAX_PX / height); height = MAX_PX; }
      }
      const canvas = document.createElement('canvas');
      canvas.width  = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      res(canvas.toDataURL('image/jpeg', QUALITY));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      rej(new Error('No se pudo procesar la imagen. Intenta tomar otra foto.'));
    };
    img.src = objectUrl;
  });

  // ── Alertas inline reactivas ──────────────────────────────────────────────
  const kmInicioAlerta = useMemo(() => {
    if (accion !== 'inicio') return null;
    const ki = Number(kmInicio);
    if (!ki || ki <= 0 || prevKmFinal === undefined || prevKmFinal === null) return null;
    if (prevKmFinal === 'sin_final') return {
      nivel: 'naranja',
      msg: 'El registro anterior de este vehículo no tiene km final.',
      detalle: 'Alguien olvidó cerrar la jornada. Avisa a tu supervisor.',
    };
    const diff = ki - prevKmFinal;
    if (diff === 0) return { nivel: 'ok', msg: `Km coincide con el registro anterior (${prevKmFinal.toLocaleString()} km). ✅` };
    if (diff > 0 && diff < ki / 2) return {
      nivel: 'warn',
      msg: `El odómetro subió ${diff.toLocaleString()} km desde el último cierre (${prevKmFinal.toLocaleString()} km).`,
      detalle: 'El vehículo pudo haberse usado sin registrar. Si el km es correcto, continúa.',
    };
    if (diff > 0 && diff < ki) return {
      nivel: 'naranja',
      msg: `Diferencia grande: +${diff.toLocaleString()} km respecto al último cierre (${prevKmFinal.toLocaleString()} km).`,
      detalle: 'Revisa bien el odómetro. Si el número es correcto, el supervisor lo revisará.',
    };
    return {
      nivel: 'error',
      msg: diff < 0
        ? `El km ingresado (${ki.toLocaleString()}) es menor al último registrado (${prevKmFinal.toLocaleString()}). El odómetro no puede retroceder.`
        : `Diferencia de +${diff.toLocaleString()} km — valor muy alto. Km anterior: ${prevKmFinal.toLocaleString()}.`,
      detalle: 'Verifica el número en el tablero con calma. Avisa al supervisor si hay un error.',
    };
  }, [accion, kmInicio, prevKmFinal]);

  const kmFinalAlerta = useMemo(() => {
    if (accion !== 'cierre') return null;
    const kf = Number(kmFinal);
    const ki = Number(kmInicio);
    if (!kf || !ki) return null;
    // km final menor al inicial
    if (kf < ki) return {
      nivel: 'error',
      msg: `El km final (${kf.toLocaleString()}) es menor al km inicial (${ki.toLocaleString()}).`,
      detalle: 'El odómetro no puede retroceder. Verifica el número en el tablero.',
    };
    if (kf === ki) return null;
    const recorrido = kf - ki;
    const st = condStats?.km ?? vehStats?.km;
    if (st) {
      const low2  = Math.max(0, st.prom - 2 * st.stdDev);
      const high2 = st.prom + 2 * st.stdDev;
      const low1  = Math.max(0, st.prom - st.stdDev);
      const high1 = st.prom + st.stdDev;
      if (recorrido < low2 || recorrido > high2) return {
        nivel: 'error',
        msg: `${recorrido.toLocaleString()} km de recorrido en un día es una cifra fuera del rango estadístico (${sf2(low2)}–${sf2(high2)} km).`,
        detalle: 'Este valor es estadísticamente imposible para ti. Revisa el km final en el tablero antes de guardar.',
      };
      if (recorrido < low1 || recorrido > high1) return {
        nivel: 'warn',
        msg: `${recorrido.toLocaleString()} km de recorrido — fuera de tu rango habitual (${sf2(low1)}–${sf2(high1)} km).`,
        detalle: `Sueles recorrer ${sf2(st.prom)} ± ${sf2(st.stdDev)} km. Si la ruta fue diferente, anótalo en observaciones y verifica que el número sea correcto.`,
      };
      return null;
    }
    // Sin estadísticas: bloquear solo si claramente imposible
    if (recorrido > 700) return {
      nivel: 'error',
      msg: `${recorrido.toLocaleString()} km de recorrido en un día es una cifra muy alta.`,
      detalle: 'Verifica el km final en el tablero antes de guardar.',
    };
    return null;
  }, [accion, kmFinal, kmInicio, condStats]);

  const galonesAlerta = useMemo(() => {
    if (accion !== 'combustible') return null;
    const g  = Number(galones);
    if (!g) return null;
    // Verificación absoluta
    if (g > 200) return {
      nivel: 'error',
      msg: `${g} gal — cantidad imposible para un vehículo.`,
      detalle: 'Un tanque estándar no supera los 200 gal. Verifica el número en el recibo.',
    };
    // Verificación estadística
    const st = condStats?.galones ?? vehStats?.galones;
    if (!st) return null;
    const low1 = Math.max(0, st.prom - st.stdDev);
    const high1 = st.prom + st.stdDev;
    const low2  = Math.max(0, st.prom - 2 * st.stdDev);
    const high2 = st.prom + 2 * st.stdDev;
    if (g < low2 || g > high2) return {
      nivel: 'error',
      msg: `${g} gal — cantidad muy inusual.`,
      detalle: `Sueles cargar ${sf2(st.prom)} gal (±${sf2(st.stdDev)} gal). Verifica el número en el recibo.`,
    };
    if (g < low1 || g > high1) return {
      nivel: 'warn',
      msg: `${g} gal — fuera de tu rango habitual (${sf2(low1)}–${sf2(high1)} gal).`,
      detalle: 'Si la cantidad es correcta, continúa normalmente.',
    };
    return null;
  }, [accion, galones, condStats]);

  const costoAlerta = useMemo(() => {
    if (accion !== 'combustible') return null;
    const c  = Number(costo);
    if (!c) return null;
    // El costo no puede superar el saldo disponible de este vehículo
    if (costoExcedeSaldo) return {
      nivel: 'error',
      msg: `S/ ${c.toFixed(2)} supera tu saldo disponible (S/ ${saldoActualVehiculo.toFixed(2)}) para ${placa}.`,
      detalle: 'No puedes registrar una recarga por un monto mayor a tu presupuesto depositado para este vehículo.',
    };
    // Verificación absoluta
    if (c > 5000) return {
      nivel: 'error',
      msg: `S/ ${c} — monto muy alto.`,
      detalle: 'Verifica el número en el recibo.',
    };
    // Verificación estadística
    const st = condStats?.costo ?? vehStats?.costo;
    if (!st) return null;
    const low1 = Math.max(0, st.prom - st.stdDev);
    const high1 = st.prom + st.stdDev;
    const low2  = Math.max(0, st.prom - 2 * st.stdDev);
    const high2 = st.prom + 2 * st.stdDev;
    if (c < low2 || c > high2) return {
      nivel: 'error',
      msg: `S/ ${c} — costo muy inusual.`,
      detalle: `Sueles pagar S/ ${sf2(st.prom)} (±${sf2(st.stdDev)}). Verifica el número en el recibo.`,
    };
    if (c < low1 || c > high1) return {
      nivel: 'warn',
      msg: `S/ ${c} — costo fuera de tu rango habitual (S/ ${sf2(low1)}–S/ ${sf2(high1)}).`,
      detalle: 'Si el monto es correcto, continúa normalmente.',
    };
    return null;
  }, [accion, costo, condStats, costoExcedeSaldo, saldoActualVehiculo, placa]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setEnviando(true);

    const title = buildTitle(placa, usuario.ID_conductor);
    let paso = '';
    let payloadIntentado = null;

    try {
      let itemId;

      if (accion === 'inicio') {
        paso = 'Crear registro (km inicial)';
        payloadIntentado = {
          modo: 'inicio', Title: title,
          Conductor: usuario.Title, Vehiculo_ID: placa,
          Km_inicio: Number(kmInicio),
          Proyecto: proyecto || null,
        };
        const res = await guardarRegistro(payloadIntentado);
        itemId = res.itemId;

        if (fotoInicio) {
          paso = 'Subir foto de km inicial';
          const base64   = await toBase64(fotoInicio);
          const filename = `${title}_km_inicio.jpg`;
          payloadIntentado = { itemId, filename, campo: 'Km_inicial_Foto' };
          await subirFoto(itemId, filename, base64, usuario.Title, placa, 'Km_inicial_Foto');
        }

      } else if (accion === 'cierre') {
        if (!registro?.id) {
          setError('No hay registro de km inicial para hoy. Regístralo primero.');
          setEnviando(false);
          return;
        }
        if (Number(kmFinal) < Number(kmInicio)) {
          setError('El Km final no puede ser menor al Km inicial.');
          setEnviando(false);
          return;
        }
        paso = 'Guardar km final (cierre)';
        payloadIntentado = {
          modo: 'cierre', Title: title,
          Conductor: usuario.Title, Vehiculo_ID: placa,
          itemId: registro.id, Km_final: Number(kmFinal),
          Observaciones: observaciones.trim() || null,
          vehiculoRef: vehiculoInicial?.id ?? null,
        };
        const res = await guardarRegistro(payloadIntentado);
        itemId = res.itemId;

        if (fotoCierre) {
          paso = 'Subir foto de km final';
          const base64   = await toBase64(fotoCierre);
          const filename = `${title}_km_final.jpg`;
          payloadIntentado = { itemId, filename, campo: 'Km_final_Foto' };
          await subirFoto(itemId, filename, base64, usuario.Title, placa, 'Km_final_Foto');
        }

      } else if (accion === 'combustible') {
        paso = registro?.id
          ? (esDev ? 'Actualizar registro (devolución)' : 'Actualizar registro (combustible)')
          : (esDev ? 'Crear registro (devolución)'      : 'Crear registro (combustible)');
        payloadIntentado = {
          modo: 'combustible', Title: title,
          Conductor: usuario.Title, Vehiculo_ID: placa,
          Proyecto: proyecto || null,
          itemId: registro?.id ?? null,
          vehiculoRef: vehiculoInicial?.id ?? null,
          ...(esDev
            ? { Monto_devolucion: Number(montoDevolucion) }
            : { Km_recarga: Number(kmRecarga), Galones: Number(galones), Costo: Number(costo) }
          ),
        };
        const res = await guardarRegistro(payloadIntentado);
        itemId = res.itemId;

        if (!esDev && imagen) {
          paso = 'Subir foto del recibo';
          const base64   = await toBase64(imagen);
          const filename = `${title}_recibo.jpg`;
          payloadIntentado = { itemId, filename };
          await subirRecibo(itemId, filename, base64, usuario.Title, placa);
        }
        if (esDev && imagenDev) {
          paso = 'Subir foto del comprobante';
          const base64   = await toBase64(imagenDev);
          const filename = `${title}_devolucion.jpg`;
          payloadIntentado = { itemId, filename, campo: 'Foto_Devolucion' };
          await subirFoto(itemId, filename, base64, usuario.Title, placa, 'Foto_Devolucion');
        }
      }

      setExito(true);
    } catch (err) {
      const raw = err.message || 'Error desconocido';
      const esFalloDeFoto = paso.toLowerCase().includes('foto');
      setErrorDetalle(raw);
      setPasoFallido(paso);
      setPayloadFallido(payloadIntentado);
      setReportado(false);
      if (esFalloDeFoto) {
        // El registro ya se guardó; solo falló la foto — mostrar como aviso, no error bloqueante
        setExito(true);
        setError('⚠️ Registro guardado. La foto no se pudo subir: ' + parsearMensaje(raw));
      } else {
        setError(parsearMensaje(raw));
      }
    } finally {
      setEnviando(false);
    }
  };

  const handleReportar = async () => {
    await reportarError({
      conductor: usuario.Title,
      accion,
      placa,
      error: errorDetalle,
      contexto: {
        'Paso fallido':   pasoFallido || 'Desconocido',
        'Datos enviados': payloadFallido ? JSON.stringify(payloadFallido) : 'N/A',
        'User-Agent':     navigator.userAgent,
        'Resolución':     `${window.innerWidth}x${window.innerHeight}`,
        'Timestamp':      new Date().toISOString(),
        'Tamaño foto':    (() => {
          const f = accion === 'inicio' ? fotoInicio : accion === 'cierre' ? fotoCierre : imagen;
          return f ? `${(f.size / 1024 / 1024).toFixed(2)} MB` : 'N/A';
        })(),
      },
    });
    setReportado(true);
  };

  const badgeInfo = {
    inicio: { texto: '🌅 Inicio de jornada', cls: styles.badgeInicio },
    cierre: { texto: '🌆 Cierre de jornada', cls: styles.badgeCierre },
  };

  return (
    <div className={styles.page}>
      <div className={styles.container}>

        {/* Cabecera conductor + vehículo */}
        <div className={styles.header}>
          <div className={styles.avatar}>{usuario.Title?.charAt(0).toUpperCase()}</div>
          <div>
            <p className={styles.conductorName}>{usuario.Title}</p>
            <p className={styles.fecha}>{hoyText()}</p>
            {placa && <p className={styles.placaBadge}>🚗 {placa}</p>}
          </div>
        </div>

        {/* Sin vehículo seleccionado */}
        {!vehiculoInicial && (
          <div className={styles.errorBox}>
            ⚠ Debes seleccionar un vehículo desde el menú principal antes de registrar.
            <button className={styles.volverBtn} style={{ marginTop: 10 }} onClick={onVolver}>← Volver al menú</button>
          </div>
        )}

        {/* Éxito */}
        {exito && (
          <div className={styles.successBox}>
            <span>✓</span>
            <p>Registro guardado correctamente</p>
            <button className={styles.nuevoBtn} onClick={onVolver}>← Volver al menú</button>
          </div>
        )}

        {vehiculoInicial && !exito && (
          <div className={styles.card}>

            {buscando && <p className={styles.buscandoText}>Verificando registros de hoy...</p>}

            {/* Ya registrado → mostrar datos */}
            {modo === 'completo' && registro && (() => {
              const puedeAgregarDev =
                accion === 'combustible' &&
                Number(registro.Galones) > 0 &&
                !Number(registro.Monto_devolucion) &&
                activosVehiculo.length > 0;
              return (
                <ResumenDia
                  accion={accion}
                  registro={registro}
                  onVolver={onVolver}
                  onAgregarDev={puedeAgregarDev ? () => {
                    const saldo = activosVehiculo[0]?.saldo ?? 0;
                    setMontoDevolucion(saldo > 0 ? saldo.toFixed(2) : '');
                    setModo('form');
                    setEsDev(true);
                    setSoloDev(true);
                  } : undefined}
                />
              );
            })()}

            {/* Formulario */}
            {modo === 'form' && (
              <form onSubmit={handleSubmit}>
                <div className={`${styles.modoBadge} ${
                  accion === 'inicio'                 ? styles.badgeInicio      :
                  accion === 'cierre'                 ? styles.badgeCierre      :
                  esDev                               ? styles.badgeDev         :
                                                        styles.badgeCombustible
                }`}>
                  {accion === 'inicio' ? '🌅 Inicio de jornada'
                  : accion === 'cierre' ? '🌆 Cierre de jornada'
                  : esDev ? '💵 Devolución a ATC'
                  : '⛽ Recarga de combustible'}
                </div>

                {/* ── INICIO ── */}
                {accion === 'inicio' && (
                  <>
                    <div className={styles.field}>
                      <label className={styles.label}>Km inicial <span className={styles.required}>*</span></label>
                      <input type="number" className={styles.input} placeholder="Ej: 45000"
                        value={kmInicio} onChange={e => setKmInicio(e.target.value)} min="0" required />
                      <AlertaInline alerta={kmInicioAlerta} />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Foto del tablero (km inicial)</label>
                      <FotoInput
                        preview={prevInicio}
                        alt="Km inicial"
                        onFile={(f) => { setFotoInicio(f); setPrevInicio(URL.createObjectURL(f)); }}
                      />
                    </div>
                  </>
                )}

                {/* ── CIERRE ── */}
                {accion === 'cierre' && (
                  <>
                    <div className={styles.field}>
                      <label className={styles.label}>Km inicial (registrado)</label>
                      {kmInicio !== '' ? (
                        <input type="number" className={`${styles.input} ${styles.readOnly}`}
                          value={kmInicio} readOnly />
                      ) : (
                        <div className={styles.alertBox}>⚠ Km inicial no registrado aún — regístralo primero en "Km Inicial".</div>
                      )}
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Km final <span className={styles.required}>*</span></label>
                      <input type="number" className={styles.input} placeholder="Ej: 45350"
                        value={kmFinal} onChange={e => setKmFinal(e.target.value)} min="0" required />
                      <AlertaInline alerta={kmFinalAlerta} />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Observaciones</label>
                      <textarea className={styles.input} placeholder="Incidentes, novedades u observaciones del recorrido..."
                        value={observaciones} onChange={e => setObservaciones(e.target.value)}
                        rows={3} style={{ resize: 'vertical' }} />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Foto del tablero (km final)</label>
                      <FotoInput
                        preview={prevCierre}
                        alt="Km final"
                        onFile={(f) => { setFotoCierre(f); setPrevCierre(URL.createObjectURL(f)); }}
                      />
                    </div>
                  </>
                )}

                {/* ── COMBUSTIBLE / DEVOLUCIÓN ── */}
                {accion === 'combustible' && (() => {
                  const activos      = activosVehiculo;
                  const saldoActual  = activos[0]?.saldo ?? 0;

                  if (solsCargaFallida) {
                    return (
                      <div className={styles.alertBox}>
                        ⚠ No se pudo verificar tu presupuesto. Verifica tu conexión y vuelve a intentarlo.
                      </div>
                    );
                  }

                  // Sin presupuesto depositado (o ya agotado) para este vehículo:
                  // no se puede registrar una recarga hasta que llegue el saldo.
                  if (sinPresupuestoRecarga) {
                    return (
                      <div className={styles.errorBox}>
                        🔒 Aún no tienes presupuesto depositado para <strong>{placa}</strong>.
                        Solicita el presupuesto de combustible desde el menú principal antes de registrar una recarga.
                      </div>
                    );
                  }

                  return (
                    <>
                      {/* Saldo disponible */}
                      {activos.length > 0 && (
                        <div className={esDev ? styles.saldoBoxDev : styles.saldoBox}>
                          <p className={styles.saldoTitulo}>
                            {esDev ? '💵 Saldo a devolver' : '💰 Presupuesto disponible'}
                          </p>
                          {activos.map(s => (
                            <div key={s.id} className={styles.saldoFila}>
                              <span>{s.Placa}</span>
                              <strong>S/ {Number(s.saldo).toFixed(2)} restante</strong>
                            </div>
                          ))}
                          {esDev && (
                            <p className={styles.saldoDevHint}>
                              Devuelve este monto a ATC si no lo vas a usar para combustible.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Toggle recarga / devolución — oculto si solo se puede hacer devolución */}
                      {!soloDev && (
                        <div className={styles.modoToggle}>
                          <button type="button"
                            className={`${styles.modoToggleBtn} ${!esDev ? styles.modoToggleActivo : ''}`}
                            onClick={() => {
                              setEsDev(false);
                              setMontoDevolucion(''); setImagenDev(null); setPreviewDev(null);
                            }}>
                            ⛽ Recarga de combustible
                          </button>
                          <button type="button"
                            className={`${styles.modoToggleBtn} ${esDev ? styles.modoToggleActivoDev : ''}`}
                            disabled={saldoActual <= 0}
                            title={saldoActual <= 0 ? 'No hay saldo activo para devolver' : ''}
                            onClick={() => {
                              setEsDev(true);
                              setKmRecarga(''); setGalones(''); setCosto(''); setImagen(null); setPreview(null);
                              setMontoDevolucion(saldoActual.toFixed(2));
                            }}>
                            💵 Devolución a ATC
                          </button>
                        </div>
                      )}

                      {/* ── Modo recarga ── */}
                      {!esDev && (
                        <>
                          <div className={styles.field}>
                            <label className={styles.label}>Km al momento de recarga <span className={styles.required}>*</span></label>
                            <input type="number" className={styles.input} placeholder="Ej: 45200"
                              value={kmRecarga} onChange={e => setKmRecarga(e.target.value)} min="0" required />
                          </div>
                          <div className={styles.row}>
                            <div className={styles.field}>
                              <label className={styles.label}>Galones <span className={styles.required}>*</span></label>
                              <input type="number" step="0.01" className={styles.input} placeholder="Ej: 20.5"
                                value={galones} onChange={e => setGalones(e.target.value)} min="0" required />
                              <AlertaInline alerta={galonesAlerta} />
                            </div>
                            <div className={styles.field}>
                              <label className={styles.label}>Costo (S/) <span className={styles.required}>*</span></label>
                              <input type="number" step="0.01" className={styles.input} placeholder="Ej: 120.00"
                                value={costo} onChange={e => setCosto(e.target.value)} min="0" required />
                              <AlertaInline alerta={costoAlerta} />
                            </div>
                          </div>
                          <div className={styles.field}>
                            <label className={styles.label}>Foto de la factura <span className={styles.required}>*</span></label>
                            <FotoInput
                              preview={preview}
                              alt="Factura"
                              onFile={(f) => { setImagen(f); setPreview(URL.createObjectURL(f)); }}
                            />
                          </div>
                        </>
                      )}

                      {/* ── Modo devolución ── */}
                      {esDev && (
                        <>
                          <div className={styles.field}>
                            <label className={styles.label}>Monto a devolver — saldo completo</label>
                            <input type="number" step="0.01"
                              className={`${styles.input} ${styles.readOnly}`}
                              value={montoDevolucion} readOnly />
                            <div className={styles.alertaOk} style={{ marginTop: 4 }}>
                              <p className={styles.alertaMsg}>
                                Se devolverá S/ {Number(montoDevolucion || 0).toFixed(2)} — el saldo exacto de tu presupuesto activo. Esto cerrará la solicitud.
                              </p>
                            </div>
                          </div>
                          <div className={styles.field}>
                            <label className={styles.label}>
                              Foto del comprobante de depósito a ATC <span className={styles.required}>*</span>
                            </label>
                            <FotoInput
                              preview={previewDev}
                              alt="Comprobante"
                              onFile={(f) => { setImagenDev(f); setPreviewDev(URL.createObjectURL(f)); }}
                            />
                          </div>
                        </>
                      )}
                    </>
                  );
                })()}

                {error && (
                  <div>
                    <div className={styles.errorBox}>⚠ {error}</div>
                    <button
                      type="button"
                      className={styles.reportarBtn}
                      onClick={handleReportar}
                      disabled={reportado}
                    >
                      {reportado ? '✓ Reporte enviado' : '📧 Reportar este error'}
                    </button>
                  </div>
                )}

                {(() => {
                  const fotoFaltante =
                    (accion === 'inicio'      && !fotoInicio) ||
                    (accion === 'cierre'      && !fotoCierre) ||
                    (accion === 'combustible' && !esDev && !imagen) ||
                    (accion === 'combustible' && esDev  && !imagenDev);

                  const camposFaltantes =
                    (accion === 'inicio' && (!kmInicio || Number(kmInicio) <= 0)) ||
                    (accion === 'cierre' && (!kmFinal  || Number(kmFinal)  <= 0)) ||
                    (accion === 'combustible' && !esDev && (
                      !kmRecarga || Number(kmRecarga) <= 0 ||
                      !galones   || Number(galones)   <= 0 ||
                      !costo     || Number(costo)     <= 0 ||
                      costoExcedeSaldo
                    )) ||
                    (accion === 'combustible' && esDev && (!montoDevolucion || Number(montoDevolucion) <= 0));

                  const bloqueado = fotoFaltante || camposFaltantes || sinPresupuestoRecarga;
                  // Sin presupuesto para este vehículo: el mensaje ya se muestra
                  // arriba, no hace falta repetir el hint de foto ni el botón.
                  if (sinPresupuestoRecarga) return null;
                  return (
                    <>
                      {kmFinalAlerta?.nivel === 'error' && (
                        <div className={styles.alertaNaranja} style={{ textAlign: 'center', fontWeight: 600 }}>
                          ⚠ Km final fuera de lo común — verifica el odómetro. Puedes guardar igual si el número es correcto.
                        </div>
                      )}
                      {fotoFaltante && (
                        <div className={styles.alertaWarn}>
                          <p className={styles.alertaMsg}>
                            {accion === 'combustible' && esDev
                              ? '📷 Se requiere foto del comprobante de depósito.'
                              : '📷 Se requiere foto del tablero para guardar.'}
                          </p>
                        </div>
                      )}
                      <button type="submit" className={styles.button}
                        disabled={enviando || bloqueado}>
                        {enviando ? <span className={styles.spinner} /> : 'Guardar registro'}
                      </button>
                    </>
                  );
                })()}
              </form>
            )}

            {error && !modo && !buscando && <div className={styles.errorBox}>⚠ {error}</div>}
          </div>
        )}
      </div>
    </div>
  );
};

export default RegistroForm;
