import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

export const getConductor = async (correo, pin) => {
  const { data } = await api.post('/login.php', { correo, pin });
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
  if (!data.success) throw new Error(data.error || 'Error al guardar');
  return data; // { itemId }
};

export const subirRecibo = async (itemId, filename, base64, conductor, placa) => {
  const { data } = await api.post('/recibo.php', { itemId, filename, base64, conductor, placa });
  if (!data.success) throw new Error(JSON.stringify(data));
  return data;
};
