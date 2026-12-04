import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './AuthContext';
import { ValidationBanner } from '../components/ValidationBanner';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const persona = (validationStatus: string) => ({
  id: 'u1',
  email: 'p@turno.co',
  role: 'PERSONA',
  isActive: true,
  person: { id: 'p1', firstName: 'Ana', lastName: 'Gil', validationStatus },
});

function Probe() {
  const { user, loading } = useAuth();
  if (loading) return <p>cargando</p>;
  if (!user) return <p>sin sesión</p>;
  return <ValidationBanner status={user.person?.validationStatus} docsPath="/docs" />;
}

describe('AuthProvider', () => {
  let status = 'EN_REVISION';
  beforeEach(() => {
    status = 'EN_REVISION';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).endsWith('/auth/refresh') ? json({ accessToken: 't', user: {} }) : json(persona(status)),
      ),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('restaura la sesión al recargar y refleja la aprobación sin volver a iniciar sesión', async () => {
    const now = vi.spyOn(Date, 'now');
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <AuthProvider>
            <Probe />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/en revisión/)).toBeInTheDocument();

    // El administrador aprueba los documentos; el usuario vuelve a la pestaña
    status = 'VALIDADO';
    now.mockReturnValue(Date.now() + 10_000);
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    await vi.waitFor(() => expect(screen.queryByText(/en revisión/)).not.toBeInTheDocument());
    now.mockRestore();
  });
});
