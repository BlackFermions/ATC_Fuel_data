import { useState } from 'react';
import LoginPage   from './pages/LoginPage';
import Dashboard   from './pages/Dashboard';
import RegistroForm from './components/RegistroForm';
import Historial   from './components/Historial';
import styles      from './App.module.css';

const STORAGE_KEY = 'atc_usuario';

const TITULOS = {
  inicio:      '🌅 Km Inicial',
  cierre:      '🌆 Km Final',
  combustible: '⛽ Combustible',
  historial:   '📋 Historial',
};

function App() {
  const [usuario, setUsuario] = useState(() => {
    try {
      const g = localStorage.getItem(STORAGE_KEY);
      return g ? JSON.parse(g) : null;
    } catch { return null; }
  });
  const [vista,    setVista]    = useState('dashboard');
  const [vehiculo, setVehiculo] = useState(null);

  const handleLogin = (datos) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(datos));
    setUsuario(datos);
    setVista('dashboard');
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_KEY);
    setUsuario(null);
    setVista('dashboard');
  };

  if (!usuario) return <LoginPage onLoginSuccess={handleLogin} />;

  return (
    <div>
      {/* Nav */}
      <nav className={styles.nav}>
        <div className={styles.navLeft}>
          <img src="/ATC_logo_oficial.png" alt="ATC" className={styles.navLogo} />
          <div className={styles.navTitles}>
            <span className={styles.navTitle}>Control de Flota</span>
            <span className={styles.navSub}>
              {vista === 'dashboard' ? 'ATC Móvil' : TITULOS[vista]}
            </span>
          </div>
        </div>

        <div className={styles.navRight}>
          {vista !== 'dashboard' && (
            <button className={styles.backBtn} onClick={() => setVista('dashboard')}>
              ← Volver
            </button>
          )}
          <button className={styles.logoutBtn} onClick={handleLogout}>Salir</button>
        </div>
      </nav>

      {/* Vistas */}
      {vista === 'dashboard'   && <Dashboard usuario={usuario} onNavegar={setVista} vehiculoSeleccionado={vehiculo} onVehiculoChange={setVehiculo} />}
      {vista === 'historial'   && <Historial usuario={usuario} vehiculoSeleccionado={vehiculo} />}
      {(vista === 'inicio' || vista === 'cierre' || vista === 'combustible') && (
        <RegistroForm usuario={usuario} accion={vista} vehiculoInicial={vehiculo} onVolver={() => setVista('dashboard')} />
      )}
    </div>
  );
}

export default App;
