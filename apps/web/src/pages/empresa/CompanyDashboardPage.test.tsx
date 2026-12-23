import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../../contexts/AuthContext';
import { ColorModeProvider } from '../../contexts/ColorModeContext';
import { ToastProvider } from '../../contexts/ToastContext';
import { AppRoutes } from '../../routes/AppRoutes';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

const user = {
  id: 'u1',
  email: 'e@turnea.co',
  role: 'EMPRESA',
  isActive: true,
  company: { id: 'c1', tradeName: 'Eventos Demo', validationStatus: 'VALIDADO' },
};
const shift = {
  id: 's1',
  title: 'Mesero',
  status: 'CUPO_COMPLETO',
  startsAt: '2026-12-26T14:00:00Z',
  endsAt: '2026-12-26T22:00:00Z',
  paymentType: 'FIJO',
  rateUnit: 'POR_TURNO',
  amount: 120000,
  requiredSlots: 1,
  filledSlots: 1,
  city: 'Bogotá',
  locationName: null,
  pendingCounterOffers: 0,
};
const page = {
  items: [shift],
  total: 1,
  page: 1,
  pageSize: 20,
  summary: { activeShifts: 1, requiredSlots: 1, filledSlots: 1, availableSlots: 0, pendingCounterOffers: 0 },
};

function renderApp() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/empresa']}>
        <ColorModeProvider>
          <ToastProvider>
            <AuthProvider>
              <AppRoutes />
            </AuthProvider>
          </ToastProvider>
        </ColorModeProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Panel de empresa', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/auth/refresh')) return json({ accessToken: 't', user });
        if (url.includes('/auth/me')) return json(user);
        if (url.includes('/notifications')) return json({ items: [], unreadCount: 0 });
        return json(page);
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('muestra el estado del cupo justo debajo del título', async () => {
    renderApp();
    const title = await screen.findByRole('heading', { name: 'Mesero' });
    expect(title.nextElementSibling).toHaveTextContent('Cupo completo');
  });

  it('cambia entre tarjetas y lista, y recuerda la elección', async () => {
    const first = renderApp();
    const toggle = await screen.findByRole('group', { name: 'Ver turnos en' });
    await userEvent.click(within(toggle).getByRole('button', { name: 'Lista' }));
    first.unmount();
    renderApp();
    const again = await screen.findByRole('group', { name: 'Ver turnos en' });
    expect(within(again).getByRole('button', { name: 'Lista' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('activa el tema oscuro, lo recuerda y lo quita al salir a páginas públicas', async () => {
    renderApp();
    await userEvent.click(await screen.findByRole('button', { name: 'Cambiar a tema oscuro' }));
    expect(document.documentElement).toHaveAttribute('data-mode', 'dark');
    expect(localStorage.getItem('turnea:tema')).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: 'Salir' }));
    await screen.findByRole('button', { name: /ingresar|entrar|iniciar/i });
    expect(document.documentElement).not.toHaveAttribute('data-mode');
  });
});
