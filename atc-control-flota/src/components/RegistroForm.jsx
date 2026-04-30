import { useState, useEffect, useRef } from 'react';
import styles from './RegistroForm.module.css';
import { buscarRegistroHoy, guardarRegistro, subirRecibo, subirFoto, reportarError } from '../api/graphApi';

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const hoyText = () => new Date().toLocaleDateString('es-PE', {
  weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
});
const buildTitle = (placa, conductorId) => `${hoyISO()}_${placa}_${conductorId}`;

// Muestra un resumen de lo ya registrado hoy
const ResumenDia = ({ accion, registro, onVolver }) => {
  const r = registro;
  return (
    <div className={styles.resumenBox}>
      <p className={styles.resumenTitulo}>
        {accion === 'inicio'      && '✅ Km inicial ya registrado hoy'}
        {accion === 'cierre'      && '✅ Km final ya registrado hoy'}
        {accion === 'combustible' && '✅ Combustible ya registrado hoy'}
      </p>
      <div className={styles.resumenGrid}>
        {r.Km_inicio  != null && <div className={styles.resumenItem}><span>Km inicio</span><strong>{r.Km_inicio}</strong></div>}
        {r.Km_final   != null && <div className={styles.resumenItem}><span>Km final</span><strong>{r.Km_final}</strong></div>}
        {r.Km_recarga != null && <div className={styles.resumenItem}><span>Km recarga</span><strong>{r.Km_recarga}</strong></div>}
        {r.Galones    != null && <div className={styles.resumenItem}><span>Galones</span><strong>{r.Galones}</strong></div>}
        {r.Costo      != null && <div className={styles.resumenItem}><span>Costo</span><strong>S/ {r.Costo}</strong></div>}
        {r.Km_inicio && r.Km_final && (
          <div className={styles.resumenItem}><span>Recorrido</span><strong>{r.Km_final - r.Km_inicio} km</strong></div>
        )}
      </div>
      <button className={styles.volverBtn} onClick={onVolver}>← Volver al menú</button>
    </div>
  );
};

const parsearMensaje = (rawError) => {
  try {
    const d = JSON.parse(rawError);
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
  const fileRef       = useRef();
  const fileInicioRef = useRef();
  const fileCierreRef = useRef();

  const placa    = vehiculoInicial?.Placa || vehiculoInicial?.Title || '';
  const proyecto = [vehiculoInicial?.Proyecto, vehiculoInicial?.Subproyecto]
    .filter(Boolean).join(' - ');

  // Siempre consulta al entrar para tener data fresca
  useEffect(() => {
    if (!vehiculoInicial) { setModo('form'); return; }

    const title = buildTitle(placa, usuario.ID_conductor);
    setBuscando(true);
    setError('');

    buscarRegistroHoy(title)
      .then(({ encontrado, registro: reg }) => {
        if (!encontrado) {
          setRegistro(null);
          setModo('form');
        } else {
          setRegistro(reg);
          const yaCompleto =
            (accion === 'inicio'      && reg.Km_inicio != null) ||
            (accion === 'cierre'      && reg.Km_final  != null) ||
            (accion === 'combustible' && reg.Galones   != null);

          if (yaCompleto) {
            setModo('completo');
          } else {
            setModo('form');
            if (accion === 'cierre') setKmInicio(reg.Km_inicio ?? '');
          }
        }
      })
      .catch(() => setError('Error al verificar registros de hoy.'))
      .finally(() => setBuscando(false));
  }, []);

  const handleImagen = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImagen(file);
    setPreview(URL.createObjectURL(file));
  };

  const toBase64 = (file) => new Promise((res, rej) => {
    const MAX_PX = 1920;
    const QUALITY = 0.82;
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
    img.onerror = rej;
    img.src = objectUrl;
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setEnviando(true);

    const title = buildTitle(placa, usuario.ID_conductor);

    try {
      let itemId;

      if (accion === 'inicio') {
        const res = await guardarRegistro({
          modo: 'inicio', Title: title,
          Conductor: usuario.Title, Vehiculo_ID: placa,
          Km_inicio: Number(kmInicio),
          Proyecto: proyecto || null,
        });
        itemId = res.itemId;

        if (fotoInicio) {
          const base64   = await toBase64(fotoInicio);
          const filename = `${title}_km_inicio.jpg`;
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
        const res = await guardarRegistro({
          modo: 'cierre', Title: title,
          Conductor: usuario.Title, Vehiculo_ID: placa,
          itemId: registro.id, Km_final: Number(kmFinal),
          Observaciones: observaciones.trim() || null,
        });
        itemId = res.itemId;

        if (fotoCierre) {
          const base64   = await toBase64(fotoCierre);
          const filename = `${title}_km_final.jpg`;
          await subirFoto(itemId, filename, base64, usuario.Title, placa, 'Km_final_Foto');
        }

      } else if (accion === 'combustible') {
        const res = await guardarRegistro({
          modo: 'combustible', Title: title,
          Conductor: usuario.Title, Vehiculo_ID: placa,
          Proyecto: proyecto || null,
          itemId: registro?.id ?? null,
          Km_recarga: Number(kmRecarga),
          Galones:    Number(galones),
          Costo:      Number(costo),
        });
        itemId = res.itemId;

        if (imagen) {
          const base64   = await toBase64(imagen);
          const filename = `${title}_recibo.jpg`;
          await subirRecibo(itemId, filename, base64, usuario.Title, placa);
        }
      }

      setExito(true);
    } catch (err) {
      const raw = err.message || 'Error desconocido';
      setErrorDetalle(raw);
      setReportado(false);
      setError(parsearMensaje(raw));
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
        'User-Agent':   navigator.userAgent,
        'Resolución':   `${window.innerWidth}x${window.innerHeight}`,
        'Timestamp':    new Date().toISOString(),
        'Tamaño foto':  imagen ? `${(imagen.size / 1024 / 1024).toFixed(2)} MB` : 'N/A',
      },
    });
    setReportado(true);
  };

  const badgeInfo = {
    inicio:      { texto: '🌅 Inicio de jornada',    cls: styles.badgeInicio },
    cierre:      { texto: '🌆 Cierre de jornada',     cls: styles.badgeCierre },
    combustible: { texto: '⛽ Recarga de combustible', cls: styles.badgeCombustible },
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
            {modo === 'completo' && registro && (
              <ResumenDia accion={accion} registro={registro} onVolver={onVolver} />
            )}

            {/* Formulario */}
            {modo === 'form' && (
              <form onSubmit={handleSubmit}>
                <div className={`${styles.modoBadge} ${badgeInfo[accion]?.cls}`}>
                  {badgeInfo[accion]?.texto}
                </div>

                {/* ── INICIO ── */}
                {accion === 'inicio' && (
                  <>
                    <div className={styles.field}>
                      <label className={styles.label}>Km inicial <span className={styles.required}>*</span></label>
                      <input type="number" className={styles.input} placeholder="Ej: 45000"
                        value={kmInicio} onChange={e => setKmInicio(e.target.value)} min="0" required />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Foto del tablero (km inicial)</label>
                      <input ref={fileInicioRef} type="file" accept="image/*"
                        style={{ display: 'none' }}
                        onChange={e => {
                          const f = e.target.files[0];
                          if (!f) return;
                          setFotoInicio(f);
                          setPrevInicio(URL.createObjectURL(f));
                        }} />
                      {prevInicio ? (
                        <div className={styles.previewWrapper}>
                          <img src={prevInicio} alt="Km inicial" className={styles.previewImg} />
                          <button type="button" className={styles.cambiarFotoBtn}
                            onClick={() => fileInicioRef.current.click()}>Cambiar foto</button>
                        </div>
                      ) : (
                        <button type="button" className={styles.fotoBtn}
                          onClick={() => fileInicioRef.current.click()}>
                          📷 Cámara o galería
                        </button>
                      )}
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
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Observaciones</label>
                      <textarea className={styles.input} placeholder="Incidentes, novedades u observaciones del recorrido..."
                        value={observaciones} onChange={e => setObservaciones(e.target.value)}
                        rows={3} style={{ resize: 'vertical' }} />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Foto del tablero (km final)</label>
                      <input ref={fileCierreRef} type="file" accept="image/*"
                        style={{ display: 'none' }}
                        onChange={e => {
                          const f = e.target.files[0];
                          if (!f) return;
                          setFotoCierre(f);
                          setPrevCierre(URL.createObjectURL(f));
                        }} />
                      {prevCierre ? (
                        <div className={styles.previewWrapper}>
                          <img src={prevCierre} alt="Km final" className={styles.previewImg} />
                          <button type="button" className={styles.cambiarFotoBtn}
                            onClick={() => fileCierreRef.current.click()}>Cambiar foto</button>
                        </div>
                      ) : (
                        <button type="button" className={styles.fotoBtn}
                          onClick={() => fileCierreRef.current.click()}>
                          📷 Cámara o galería
                        </button>
                      )}
                    </div>
                  </>
                )}

                {/* ── COMBUSTIBLE ── */}
                {accion === 'combustible' && (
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
                      </div>
                      <div className={styles.field}>
                        <label className={styles.label}>Costo (S/) <span className={styles.required}>*</span></label>
                        <input type="number" step="0.01" className={styles.input} placeholder="Ej: 120.00"
                          value={costo} onChange={e => setCosto(e.target.value)} min="0" required />
                      </div>
                    </div>

                    {/* Recibo */}
                    <div className={styles.field}>
                      <label className={styles.label}>Foto del recibo</label>
                      <input ref={fileRef} type="file" accept="image/*"
                        style={{ display: 'none' }} onChange={handleImagen} />
                      {preview ? (
                        <div className={styles.previewWrapper}>
                          <img src={preview} alt="Recibo" className={styles.previewImg} />
                          <button type="button" className={styles.cambiarFotoBtn}
                            onClick={() => fileRef.current.click()}>Cambiar foto</button>
                        </div>
                      ) : (
                        <button type="button" className={styles.fotoBtn}
                          onClick={() => fileRef.current.click()}>
                          📷 Cámara o galería
                        </button>
                      )}
                    </div>
                  </>
                )}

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

                <button type="submit" className={styles.button} disabled={enviando}>
                  {enviando ? <span className={styles.spinner} /> : 'Guardar registro'}
                </button>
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
