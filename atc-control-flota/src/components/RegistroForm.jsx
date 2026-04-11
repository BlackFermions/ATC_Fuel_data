import { useState, useEffect, useRef } from 'react';
import styles from './RegistroForm.module.css';
import { buscarRegistroHoy, guardarRegistro, subirRecibo } from '../api/graphApi';

const hoyISO  = () => new Date().toISOString().split('T')[0];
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

// ─── Componente principal ─────────────────────────────────────────────────────
const RegistroForm = ({ usuario, accion, vehiculoInicial, onVolver }) => {
  const [buscando, setBuscando] = useState(false);
  const [registro, setRegistro] = useState(null);
  const [modo,     setModo]     = useState(null); // 'form' | 'completo'
  const [enviando, setEnviando] = useState(false);
  const [exito,    setExito]    = useState(false);
  const [error,    setError]    = useState('');

  const [kmInicio,  setKmInicio]  = useState('');
  const [kmFinal,   setKmFinal]   = useState('');
  const [kmRecarga, setKmRecarga] = useState('');
  const [galones,   setGalones]   = useState('');
  const [costo,     setCosto]     = useState('');
  const [imagen,    setImagen]    = useState(null);
  const [preview,   setPreview]   = useState(null);
  const fileRef = useRef();

  const placa = vehiculoInicial?.Placa || vehiculoInicial?.Title || '';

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
    const r = new FileReader();
    r.onload  = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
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
        });
        itemId = res.itemId;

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
        });
        itemId = res.itemId;

      } else if (accion === 'combustible') {
        const res = await guardarRegistro({
          modo: 'combustible', Title: title,
          Conductor: usuario.Title, Vehiculo_ID: placa,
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
      setError(err.message || 'Error al enviar el registro.');
    } finally {
      setEnviando(false);
    }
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
                  <div className={styles.field}>
                    <label className={styles.label}>Km inicial <span className={styles.required}>*</span></label>
                    <input type="number" className={styles.input} placeholder="Ej: 45000"
                      value={kmInicio} onChange={e => setKmInicio(e.target.value)} min="0" required />
                  </div>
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
                      <input ref={fileRef} type="file" accept="image/*" capture="environment"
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
                          📷 Tomar foto o subir imagen
                        </button>
                      )}
                    </div>
                  </>
                )}

                {error && <div className={styles.errorBox}>⚠ {error}</div>}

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
