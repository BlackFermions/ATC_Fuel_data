import axios from 'axios';
import { GRAPH_URL, SITE_ID, LIST_IDS } from '../utils/constants';

const graphApi = axios.create({
  baseURL: `${GRAPH_URL}/sites/${SITE_ID}`,
});

export const getConductor = async (correo, pin, token) => {
  try {
    // 1. Pedimos todos los ítems de la lista (sin filtro de Microsoft)
    // Usamos expand=fields para traer Correo, PIN, etc.
    const response = await graphApi.get(`/lists/${LIST_IDS.CONDUCTORES}/items?expand=fields`, {
      headers: { 
        Authorization: `Bearer ${token}`
      }
    });

    const conductores = response.data.value;

    // 2. Buscamos manualmente al conductor que coincida con los datos ingresados
    const encontrado = conductores.find(item => {
      const f = item.fields;
      return f.Correo === correo && String(f.PIN) === String(pin);
    });

    // 3. Devolvemos el registro encontrado o null
    return encontrado || null;

  } catch (error) {
    console.error("Error obteniendo conductores:", error.response?.data || error.message);
    throw error;
  }
};