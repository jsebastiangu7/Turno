import { useMutation, useQuery } from '@tanstack/react-query';
import { adminService, type DiagnosticCheck } from '../../services/admin.service';
import { Button, ErrorState, Loading, PageHead } from '../../components/ui';

const TONE: Record<DiagnosticCheck['level'], { label: string; tone: string }> = {
  ok: { label: 'Bien', tone: 'success' },
  warn: { label: 'Revisar', tone: 'warning' },
  error: { label: 'Falla', tone: 'danger' },
};

/** Estado de correo, dominio, cookies y almacenamiento, con pruebas reales a un clic. */
export function AdminDiagnosticsPage() {
  const q = useQuery({ queryKey: ['admin-diagnostics'], queryFn: adminService.diagnostics });
  const email = useMutation({ mutationFn: adminService.testEmail });
  const storage = useMutation({ mutationFn: adminService.testStorage });

  return (
    <div className="stack">
      <PageHead title="Diagnóstico" subtitle="Correo, dominio, sesión y documentos en producción" />

      <section className="card stack">
        <h2>Configuración</h2>
        {q.isLoading ? (
          <Loading />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <>
            <p className="small muted">La web está llamando a la API en <code>{q.data!.apiUrl}</code></p>
            <ul className="stack" style={{ listStyle: 'none', padding: 0, ['--gap' as string]: '8px' }}>
              {q.data!.checks.map((c) => (
                <li key={c.key} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                  <span className={`badge badge-${TONE[c.level].tone}`}>{TONE[c.level].label}</span>
                  <span>
                    <strong>{c.key}</strong> · {c.message}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card stack">
        <h2>Correo</h2>
        <p className="small muted">Envía un correo real a tu dirección de administrador.</p>
        <div>
          <Button onClick={() => email.mutate()} loading={email.isPending}>
            Enviar correo de prueba
          </Button>
        </div>
        {email.error && <ErrorState error={email.error} />}
        {email.data &&
          (email.data.ok ? (
            <p role="status">
              <span className="badge badge-success">Enviado</span> a {email.data.to} en {email.data.ms} ms. Revisa también la carpeta de spam.
            </p>
          ) : (
            <p role="alert">
              <span className="badge badge-danger">Falló</span> {email.data.error}
            </p>
          ))}
      </section>

      <section className="card stack">
        <h2>Documentos (Cloudflare R2)</h2>
        <p className="small muted">Sube un archivo pequeño, lo descarga con una URL firmada como al revisar un documento, y lo borra.</p>
        <div>
          <Button onClick={() => storage.mutate()} loading={storage.isPending}>
            Probar almacenamiento
          </Button>
        </div>
        {storage.error && <ErrorState error={storage.error} />}
        {storage.data && (
          <ul className="stack" style={{ listStyle: 'none', padding: 0, ['--gap' as string]: '6px' }} aria-label="Resultado de la prueba">
            {storage.data.steps.map((s) => (
              <li key={s.name}>
                <span className={`badge badge-${s.ok ? 'success' : 'danger'}`}>{s.ok ? 'Bien' : 'Falla'}</span> {s.name} · {s.ms} ms
                {s.detail && <span className="small muted"> · {s.detail}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
