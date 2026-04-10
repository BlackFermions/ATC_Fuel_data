import React, { useState } from 'react';
import LoginPage from './pages/LoginPage';
import RegistroForm from './components/RegistroForm';

function App() {
  const [usuario, setUsuario] = useState(null);

  const handleLoginSuccess = (datos) => {
    setUsuario(datos);
  };

  return (
    <div className="App">
      {!usuario ? (
        <LoginPage onLoginSuccess={handleLoginSuccess} />
      ) : (
        <>
          {/* Barra de navegación superior simple */}
          <nav style={{ background: '#005a9e', color: 'white', padding: '10px', display: 'flex', justifyContent: 'space-between' }}>
            <span>ATC Móvil</span>
            <button onClick={() => setUsuario(null)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}>Salir</button>
          </nav>
          
          {/* Llamamos al componente del formulario */}
          <RegistroForm usuario={usuario} />
        </>
      )}
    </div>
  );
}

export default App;