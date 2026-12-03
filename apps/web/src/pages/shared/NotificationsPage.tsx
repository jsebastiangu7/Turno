import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsService } from '../../services/notifications.service';
import { EmptyState, ErrorState, Loading, PageHead } from '../../components/ui';
import { formatDateTime } from '../../utils/format';

export function NotificationsPage() {
  const qc = useQueryClient();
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
        q.data.items.map((n) => (
          <div key={n.id} className="card card-flat" style={{ borderLeft: n.readAt ? undefined : '4px solid var(--action)' }}>
            <div className="row-between">
              <strong>{n.title}</strong>
              <span className="small muted">{formatDateTime(n.createdAt)}</span>
            </div>
            <p className="small" style={{ margin: '4px 0 0' }}>
              {n.body}
            </p>
          </div>
        ))
      )}
    </div>
  );
}
