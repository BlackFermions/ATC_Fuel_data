import { useState } from 'react';
import LoginPage          from './pages/LoginPage';
import AdminLoginPage     from './pages/AdminLoginPage';
import Dashboard          from './pages/Dashboard';
import AdminDashboard     from './pages/AdminDashboard';
import LogisticaDashboard from './pages/LogisticaDashboard';
import RegistroForm       from './components/RegistroForm';
import Historial          from './components/Historial';
import styles             from './App.module.css';

const STORAGE_KEY  = 'atc_usuario';
const ADMIN_KEY    = 'atc_admin_usuario';
const IS_ADMIN_ROUTE = window.location.pathname.startsWith('/admin');

const TITULOS = {
  inicio:      '🌅 Km Inicial',
  cierre:      '🌆 Km Final',
  combustible: '⛽ Combustible',
  historial:   '📋 Historial',
};

function App() {
  // ── Rama /admin ───────────────────────────────────────────────────────────
  const [adminUsuario, setAdminUsuario] = useState(() => {
    if (!IS_ADMIN_ROUTE) return null;
    try { return JSON.parse(localStorage.getItem(ADMIN_KEY)); } catch { return null; }
  });

  if (IS_ADMIN_ROUTE) {
    if (!adminUsuario) {
      return (
        <AdminLoginPage onLoginSuccess={(datos) => {
          localStorage.setItem(ADMIN_KEY, JSON.stringify(datos));
          setAdminUsuario(datos);
        }} />
      );
    }
    return (
      <LogisticaDashboard
        usuario={adminUsuario}
        onLogout={() => {
          localStorage.removeItem(ADMIN_KEY);
          setAdminUsuario(null);
        }}
      />
    );
  }

  // ── Rama principal / ──────────────────────────────────────────────────────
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

  // Determinación de rol
  const cargo = (usuario.Cargo || '').toLowerCase().trim();
  const esSupervisor    = cargo === 'supervisor' || !!usuario.esSupervisor;
  const esMantenimiento = cargo === 'mantenimiento';

  if (esSupervisor) return <AdminDashboard usuario={usuario} onLogout={handleLogout} />;

  return (
    <div>
      {/* Nav */}
      <nav className={styles.nav}>
        <div className={styles.navLeft}>
          <img src="/ATC_logo_oficial.png" alt="ATC" className={styles.navLogo} />
          <div className={styles.navTitles}>
            <span className={styles.navTitle}>Control de Flota</span>
            <span className={styles.navSub}>
              {vista === 'dashboard' ? (esMantenimiento ? 'Mantenimiento' : 'ATC Móvil') : TITULOS[vista]}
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
      {vista === 'dashboard' && (
        <Dashboard
          usuario={usuario}
          onNavegar={setVista}
          vehiculoSeleccionado={vehiculo}
          onVehiculoChange={setVehiculo}
          esMantenimiento={esMantenimiento}
        />
      )}
      {vista === 'historial' && (
        <Historial usuario={usuario} vehiculoSeleccionado={vehiculo} esSupervisor={false} />
      )}
      {(vista === 'inicio' || vista === 'cierre' || vista === 'combustible') && (
        <RegistroForm usuario={usuario} accion={vista} vehiculoInicial={vehiculo} onVolver={() => setVista('dashboard')} />
      )}
    </div>
  );
}

export default App;
