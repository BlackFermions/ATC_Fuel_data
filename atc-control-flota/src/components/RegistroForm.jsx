import React, { useState } from 'react';
import styles from './RegistroForm.module.css';

const RegistroForm = ({ usuario }) => {
  const [formData, setFormData] = useState({
    vehiculo: '',
    kilometraje: '',
    combustible: '',
    comentario: ''
  });

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    console.log("Enviando datos a SharePoint:", formData);
    alert("Datos registrados localmente. Próximo paso: Enviar a SharePoint.");
  };

  return (
    <div className={styles.container}>
      <h2>Registro de Unidad</h2>
      <p>Conductor: <strong>{usuario.Title}</strong></p>
      
      <form onSubmit={handleSubmit} className={styles.form}>
        <label>Vehículo Asignado</label>
        <select name="vehiculo" onChange={handleChange} required className={styles.input}>
          <option value="">Seleccione placa...</option>
          <option value="ABC-123">ABC-123 (Ejemplo)</option>
        </select>

        <label>Kilometraje Actual</label>
        <input 
          name="kilometraje"
          type="number" 
          placeholder="Ej: 45000" 
          onChange={handleChange}
          required 
          className={styles.input}
        />

        <label>Nivel de Combustible</label>
        <select name="combustible" onChange={handleChange} required className={styles.input}>
          <option value="">Seleccione nivel...</option>
          <option value="Vacio">Vacío</option>
          <option value="1/4">1/4</option>
          <option value="1/2">1/2</option>
          <option value="3/4">3/4</option>
          <option value="Lleno">Lleno</option>
        </select>

        <label>Notas adicionales</label>
        <textarea name="comentario" onChange={handleChange} className={styles.input}></textarea>

        <button type="submit" className={styles.button}>Registrar Kilometraje</button>
      </form>
    </div>
  );
};

export default RegistroForm;