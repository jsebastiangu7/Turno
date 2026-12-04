import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../../contexts/AuthContext';
import { RegisterCompanyPage } from './RegisterCompanyPage';
import { api, ApiError } from '../../api/client';

const SECTOR = { id: '11111111-1111-4111-8111-111111111111', name: 'Eventos' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function setup() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AuthProvider>
          <RegisterCompanyPage />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function fillStep0(dv: string) {
  await userEvent.type(screen.getByLabelText('Razón social'), 'Agencia Ejemplo SAS');
  await userEvent.type(screen.getByLabelText('Nombre comercial'), 'Agencia Ejemplo');
  await userEvent.type(screen.getByLabelText('NIT (sin dígito de verificación)'), '900373913');
  await userEvent.type(screen.getByLabelText('Dígito de verificación'), dv);
  await screen.findByRole('option', { name: SECTOR.name });
  await userEvent.selectOptions(screen.getByLabelText('Sector'), SECTOR.id);
  await userEvent.type(screen.getByLabelText('Actividad económica (CIIU)'), '7310 Publicidad');
  await userEvent.type(screen.getByLabelText('Teléfono'), '3001234567');
  await userEvent.type(screen.getByLabelText('Correo corporativo'), 'info@agencia.co');
}

describe('RegisterCompanyPage', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (String(url).endsWith('/sectors') ? json([SECTOR]) : json({}, 401))),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('detecta un dígito de verificación incorrecto en el paso 1, no al final', async () => {
    setup();
    await fillStep0('1'); // el correcto para 900373913 es 4
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('No corresponde al NIT (debería ser 4)')).toBeInTheDocument();
    expect(screen.getByText(/Paso 1 de 3/)).toBeInTheDocument();
  });

  it('avanza al paso 2 con un NIT válido', async () => {
    setup();
    await fillStep0('4');
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText(/Paso 2 de 3/)).toBeInTheDocument();
  });
});

describe('api client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('convierte un fallo de red en un mensaje legible', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const err = await api('/companies/register', { method: 'POST', body: {} }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).message).toMatch(/No pudimos conectar con el servidor/);
  });
});
