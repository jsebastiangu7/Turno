import { Link } from 'react-router';

export function LandingPage() {
  return (
    <div>
      <header className="app-header" style={{ background: '#fff', color: 'var(--ink)', borderBottom: '1px solid var(--line)' }}>
        <div className="container">
          <span className="brand" style={{ color: 'var(--action)' }}>
            Turno
          </span>
          <span className="header-spacer" />
          <Link to="/login" className="btn btn-secondary btn-sm">
            Ingresar
          </Link>
        </div>
      </header>
      <main className="container">
        <section className="hero stack">
          <span className="badge badge-info">Porque trabajo sí hay</span>
          <h1>Personal por horas, cerca de donde lo necesitas.</h1>
          <p>
            Las empresas publican turnos con uno o varios cupos. Las personas más cercanas y compatibles los ven
            primero y los aceptan en segundos. Turno conecta; la relación es directa entre empresa y persona.
          </p>
        </section>
        <section className="grid-2" style={{ paddingBottom: 48 }}>
          <div className="side-card empresa">
            <h2>Soy empresa</h2>
            <ul>
              <li>Publica turnos para tu sede o para un evento en otra ubicación.</li>
              <li>Pide 1 o 50 personas: el sistema llena los cupos sin sobreasignar.</li>
              <li>Ve primero a los candidatos más cercanos.</li>
            </ul>
            <Link className="btn" to="/registro/empresa">
              Registrar mi empresa
            </Link>
          </div>
          <div className="side-card persona">
            <h2>Busco turnos</h2>
            <ul>
              <li>Encuentra turnos cerca de ti, ordenados por distancia.</li>
              <li>Acepta turnos de pago fijo o propone tu tarifa en los negociables.</li>
              <li>Tu ubicación exacta nunca se muestra.</li>
            </ul>
            <Link className="btn" to="/registro/persona">
              Crear mi perfil
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
