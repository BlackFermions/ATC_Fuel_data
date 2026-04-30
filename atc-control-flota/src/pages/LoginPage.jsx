import { useState } from 'react';
import styles from './Login.module.css';
import { getConductor } from '../api/graphApi';

const EyeIcon = ({ open }) => open ? (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
    <line x1="1" y1="1" x2="23" y2="23"/>
  </svg>
) : (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>
);

const LoginPage = ({ onLoginSuccess }) => {
  const [correo,         setCorreo]         = useState('');
  const [pin,            setPin]            = useState('');
  const [showPin,        setShowPin]        = useState(false);
  const [error,          setError]          = useState('');
  const [loading,        setLoading]        = useState(false);
  const [modoSupervisor, setModoSupervisor] = useState(false);

  const handleToggle = (e) => {
    setModoSupervisor(e.target.checked);
    setError('');
    setCorreo('');
    setPin('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const modo = modoSupervisor ? 'supervisor' : 'conductor';
      const conductor = await getConductor(correo.trim(), pin.trim(), modo);
      onLoginSuccess(conductor.fields);
    } catch (err) {
      const msg = err.message || '';
      if (msg.includes('Correo o PIN')) {
        setError('Correo o PIN incorrectos. Verifica tus datos.');
      } else if (msg.includes('autenticar')) {
        setError('Error de conexión con el servidor. Contacta al administrador.');
      } else {
        setError('No se pudo iniciar sesión. Intenta nuevamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  const sup = modoSupervisor;

  return (
    <div className={`${styles.loginContainer} ${sup ? styles.supervisorContainer : ''}`}>
      <div className={styles.loginCard}>

        <div className={styles.logoWrapper}>
          <img
            src={sup ? '/ATC_LOGO_supervisor.png' : '/ATC_logo_oficial.png'}
            alt="ATC Movil"
            className={styles.logo}
          />
        </div>

        <h2 className={`${styles.appName} ${sup ? styles.supervisorAppName : ''}`}>
          {sup ? 'ATC Supervisor' : 'ATC Móvil'}
        </h2>
        <p className={styles.subtitle}>
          {sup ? 'Panel de Supervisión de Flota' : 'Control de Combustible y Kilometraje'}
        </p>

        {/* Toggle de modo */}
        <div className={styles.toggleRow}>
          <span className={`${styles.toggleLabel} ${!sup ? styles.toggleLabelConductor : ''}`}>
            Conductor
          </span>
          <label className={styles.toggle} aria-label="Cambiar modo">
            <input
              type="checkbox"
              className={styles.toggleInput}
              checked={sup}
              onChange={handleToggle}
            />
            <span className={`${styles.toggleSlider} ${sup ? styles.toggleSliderSupervisor : ''}`} />
          </label>
          <span className={`${styles.toggleLabel} ${sup ? styles.toggleLabelSupervisor : ''}`}>
            Supervisor
          </span>
        </div>

        <form className={styles.form} onSubmit={handleSubmit}>

          <div className={styles.inputGroup}>
            <label className={styles.label}>Correo electrónico</label>
            <div className={styles.inputWrapper}>
              <span className={styles.inputIcon}>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                  <polyline points="22,6 12,13 2,6"/>
                </svg>
              </span>
              <input
                className={`${styles.input} ${sup ? styles.supervisorInput : ''}`}
                type="email"
                placeholder="correo@ejemplo.com"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className={styles.inputGroup}>
            <label className={styles.label}>PIN de acceso</label>
            <div className={styles.inputWrapper}>
              <span className={styles.inputIcon}>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                  <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                </svg>
              </span>
              <input
                className={`${styles.input} ${sup ? styles.supervisorInput : ''}`}
                type={showPin ? 'text' : 'password'}
                placeholder="••••"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                maxLength={20}
                inputMode="text"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className={styles.eyeBtn}
                onClick={() => setShowPin(v => !v)}
                tabIndex={-1}
                aria-label={showPin ? 'Ocultar PIN' : 'Mostrar PIN'}
              >
                <EyeIcon open={showPin} />
              </button>
            </div>
          </div>

          {error && (
            <div className={styles.errorBox}>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              {error}
            </div>
          )}

          <button
            className={`${styles.button} ${sup ? styles.supervisorButton : ''}`}
            type="submit"
            disabled={loading}
          >
            {loading ? <span className={styles.spinner} /> : (sup ? 'Ingresar como Supervisor' : 'Ingresar')}
          </button>

        </form>

        <p className={styles.footer}>ATC Móvil © {new Date().getFullYear()} — American Telecom Company S.A.C.</p>
      </div>
    </div>
  );
};

export default LoginPage;
