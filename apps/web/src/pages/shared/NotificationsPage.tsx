import { useEffect } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../contexts/AuthContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsService } from '../../services/notifications.service';
import { EmptyState, ErrorState, Loading, PageHead } from '../../components/ui';
import { formatDateTime } from '../../utils/format';

export function NotificationsPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const base = user?.role === 'EMPRESA' ? '/empresa' : user?.role === 'PERSONA' ? '/persona' : null;
  /** Al abrir una notificación de cuenta de cobro se va directo a firmarla / pagarla / confirmarla. */
  const linkFor = (data?: { billingId?: string; shiftId?: string } | null) =>
    base && data?.billingId ? `${base}/cuentas/${data.billingId}` : null;
  const q = useQuery({ queryKey: ['notifications'], queryFn: notificationsService.list });
  const unread = q.data?.unreadCount ?? 0;
  useEffect(() => {
    if (unread > 0) notificationsService.readAll().then(() => qc.invalidateQueries({ queryKey: ['notifications-count'] }));
  }, [unread, qc]);
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} />;
  return (
    <div className="stack">
      <PageHead title="Notificaciones" />
      {!q.data?.items.length ? (
        <EmptyState title="Sin notificaciones" />
      ) : (
        q.data.items.map((n) => {
          const to = linkFor(n.data);
          const content = (
            <>
              <div className="row-between">
                <strong>{n.title}</strong>
                <span className="small muted">{formatDateTime(n.createdAt)}</span>
              </div>
              <p className="small" style={{ margin: '4px 0 0' }}>
                {n.body}
              </p>
              {to && <span className="small" style={{ color: 'var(--action)', fontWeight: 700 }}>Abrir cuenta de cobro →</span>}
            </>
          );
          const style = { borderLeft: n.readAt ? undefined : '4px solid var(--action)' };
          return to ? (
            <Link key={n.id} to={to} className="card card-flat" style={{ ...style, display: 'block', color: 'inherit', textDecoration: 'none' }}>
              {content}
            </Link>
          ) : (
            <div key={n.id} className="card card-flat" style={style}>
              {content}
            </div>
          );
        })
      )}
    </div>
  );
}
