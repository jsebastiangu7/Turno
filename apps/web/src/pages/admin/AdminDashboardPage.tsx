import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '../../services/admin.service';
import { ErrorState, Loading, PageHead } from '../../components/ui';

function Stat({ label, value, to }: { label: string; value: number; to?: string }) {
  const body = (
    <div className="card stat stat-card">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
  return to ? (
    <Link to={to} style={{ color: 'inherit', textDecoration: 'none' }}>
      {body}
    </Link>
  ) : (
    body
  );
}

export function AdminDashboardPage() {
  const q = useQuery({ queryKey: ['admin-stats'], queryFn: adminService.stats });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const s = q.data;
  return (
    <div className="stack">
      <PageHead title="Administración" subtitle="Estado general de la plataforma" />
      <div className="grid">
        <Stat label="Documentos por revisar" value={s.pendingDocuments} to="/admin/documentos" />
        <Stat label="Comentarios por moderar" value={s.pendingComments} to="/admin/moderacion" />
        <Stat label="Empresas" value={s.companies} to="/admin/empresas" />
        <Stat label="Personas" value={s.persons} to="/admin/personas" />
        <Stat label="Empresas validadas" value={s.companiesByStatus.VALIDADO ?? 0} />
        <Stat label="Personas validadas" value={s.personsByStatus.VALIDADO ?? 0} />
        <Stat label="Turnos publicados" value={s.shifts} />
        <Stat label="Turnos abiertos" value={s.openShifts} />
      </div>
    </div>
  );
}
