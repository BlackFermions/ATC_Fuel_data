import React, { useState } from 'react';
import styles from './Login.module.css';
import { getConductor } from '../api/graphApi';

const LoginPage = ({ onLoginSuccess }) => {
  const [correo, setCorreo] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const token = import.meta.env.VITE_GRAPH_TOKEN || "";
    if (!token) {
      setError('Falta configurar VITE_GRAPH_TOKEN en tu archivo .env');
      setLoading(false);
      return;
    }

    try {
      const conductor = await getConductor(correo.trim(), pin.trim(), token);

      if (conductor && conductor.fields) {
        onLoginSuccess(conductor.fields);
      } else {
        setError('Correo o PIN incorrectos. Verifique sus datos.');
      }
    } catch (err) {
      setError('Error 400: El token expiró o la consulta es inválida. Revisa la consola.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.loginContainer}>
      <div className={styles.loginCard}>
        <h1 className={styles.title}>ATC Móvil</h1>
        <p style={{color: '#666', marginBottom: '20px'}}>Control de Kilometraje</p>
        
        <form className={styles.form} onSubmit={handleSubmit}>
          <input
            className={styles.input}
            type="email"
            placeholder="correo@atcmovil.pe"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            required
          />
          <input
            className={styles.input}
            type="password"
            placeholder="PIN de 4 dígitos"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            required
          />
          
          {error && (
            <div style={{color: 'red', fontSize: '14px', marginBottom: '10px'}}>{error}</div>
          )}
          
          <button className={styles.button} type="submit" disabled={loading}>
            {loading ? 'Validando...' : 'Ingresar'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;
