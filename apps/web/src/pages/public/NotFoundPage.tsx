import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="auth-page">
      <div className="center stack">
        <h1>Página no encontrada</h1>
        <p className="muted">La dirección no existe o fue movida.</p>
        <Link to="/" className="btn">
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
