import { useAuth } from '../contexts/AuthContext';
import { PageHead } from '../components/ui';
import { ValidationBanner } from '../components/ValidationBanner';
import { homeFor } from '../utils/roles';

/** Inicio provisional por perfil. La Fase 3 lo reemplaza por el feed de turnos y el panel de empresa. */
export function HomePlaceholder({ title }: { title: string }) {
  const { user } = useAuth();
  if (!user) return null;
  const status = user.person?.validationStatus ?? user.company?.validationStatus;
  return (
    <div className="stack">
      <PageHead title={title} subtitle={user.email} />
      <ValidationBanner status={status} docsPath={`${homeFor(user.role)}/documentos`} />
    </div>
  );
}
