import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ResetPasswordPage } from './ResetPasswordPage';

const setup = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ResetPasswordPage />
    </MemoryRouter>,
  );

describe('ResetPasswordPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('avisa si el enlace no trae token', () => {
    setup('/restablecer-contrasena');
    expect(screen.getByText(/enlace está incompleto/)).toBeInTheDocument();
  });

  it('valida que las contraseñas coincidan y envía el token', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    setup('/restablecer-contrasena?token=abc123abc123abc123abc123');
    await userEvent.type(screen.getByLabelText('Nueva contraseña'), 'Nueva12345');
    await userEvent.type(screen.getByLabelText('Confirmar contraseña'), 'Nueva12346');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByText('Las contraseñas no coinciden')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText('Confirmar contraseña'));
    await userEvent.type(screen.getByLabelText('Confirmar contraseña'), 'Nueva12345');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByText(/tu contraseña cambió/)).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ token: 'abc123abc123abc123abc123', newPassword: 'Nueva12345' });
  });
});
