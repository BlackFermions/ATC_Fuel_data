import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

export const getConductor = async (correo, pin, modo = 'conductor') => {
  const { data } = await api.post('/login.php', { correo, pin, modo });
  if (!data.success) throw new Error(data.error);
  return { fields: data.conductor };
};

export const getVehiculos = async () => {
  const { data } = await api.get('/vehiculos.php');
  if (!data.success) throw new Error(data.error);
  return data.vehiculos;
};

export const buscarRegistroHoy = async (title) => {
  const { data } = await api.post('/buscar.php', { title });
  if (!data.success) throw new Error(data.error);
  return data; // { encontrado, registro? }
};

export const guardarRegistro = async (payload) => {
  const { data } = await api.post('/registro.php', payload);
  if (!data.success) {
    throw new Error(JSON.stringify(data.detalle ?? data.error ?? 'Error al guardar'));
  }
  return data; // { itemId }
};

export const subirRecibo = async (itemId, filename, base64, conductor, placa) => {
  const { data } = await api.post('/recibo.php', { itemId, filename, base64, conductor, placa });
  if (!data.success) throw new Error(JSON.stringify(data));
  return data;
};

export const subirFoto = async (itemId, filename, base64, conductor, placa, campo) => {
  const { data } = await api.post('/recibo.php', { itemId, filename, base64, conductor, placa, campo });
  if (!data.success) throw new Error(JSON.stringify(data));
  return data;
};

export const marcarCheck = async (itemId, valor = true, supervisor = '') => {
  const { data } = await api.post('/check.php', { itemId, valor, supervisor });
  if (!data.success) throw new Error(data.error || 'Error al marcar');
  return data;
};

export const getConductores = async () => {
  const { data } = await api.get('/conductores.php');
  if (!data.success) throw new Error(data.error);
  return data.conductores;
};

export const getHistorialSupervisor = async (desde = '', hasta = '') => {
  const payload = { supervisor: true };
  if (desde) payload.desde = desde;
  if (hasta) payload.hasta = hasta;
  const { data } = await api.post('/historial.php', payload);
  if (!data.success) throw new Error(data.error);
  return data.registros;
};

export const guardarObsSupervisor = async (itemId, texto, autor = '') => {
  const { data } = await api.post('/obs_supervisor.php', { itemId, texto, autor });
  if (!data.success) throw new Error(data.error || 'Error al guardar');
  return data;
};

export const getHistorialConductor = async (conductor) => {
  const { data } = await api.post('/historial.php', { conductor });
  if (!data.success) throw new Error(data.error);
  return data.registros;
};

export const reportarError = async (payload) => {
  try { await api.post('/error_report.php', payload); } catch (_) { /* silencioso */ }
};

export const cambiarEstadoVehiculo = async (vehiculoId, estado) => {
  const { data } = await api.post('/estado_vehiculo.php', { vehiculoId, estado });
  if (!data.success) throw new Error(data.error || 'Error al cambiar estado');
  return data;
};

export const getEstadoDia = async (conductor, placa) => {
  const { data } = await api.post('/estado_dia.php', { conductor, placa, hoy: hoyLocal() });
  if (!data.success) throw new Error(data.error || 'Error al verificar estado');
  return data;
};

export const getSolicitudes = async () => {
  const { data } = await api.post('/solicitudes_list.php', {});
  if (!data.success) throw new Error(data.error || 'Error al obtener solicitudes');
  return data.solicitudes;
};

export const getStatsKm = async () => {
  const { data } = await api.get('/stats_km.php');
  if (!data.success) throw new Error(data.error || 'Error al obtener estadísticas');
  return { byConductor: data.stats || {}, byVeh: data.statsByVeh || {} };
};

export const getMisSolicitudes = async (conductor) => {
  const { data } = await api.post('/mis_solicitudes.php', { conductor });
  if (!data.success) throw new Error(data.error || 'Error al obtener solicitudes');
  return data.solicitudes;
};

export const aprobarSolicitud = async (id, accion, supervisor, monto, placa, conductor, obsRechazo = '') => {
  const { data } = await api.post('/aprobar_solicitud.php', { id, accion, supervisor, monto, placa, conductor, obs_rechazo: obsRechazo });
  if (!data.success) throw new Error(data.error || 'Error al procesar la solicitud');
  return data;
};
