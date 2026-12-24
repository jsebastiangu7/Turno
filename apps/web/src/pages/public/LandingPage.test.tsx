import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { LandingPage } from './LandingPage';
import { MENU } from './landing/content';

function renderLanding() {
  return render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>,
  );
}

describe('LandingPage', () => {
  it('abre el menú de cada público y lo cierra con Escape devolviendo el foco', async () => {
    renderLanding();
    const nav = screen.getByRole('navigation', { name: 'Secciones' });
    const empresas = within(nav).getByRole('button', { name: 'Empresas' });
    empresas.focus();
    await userEvent.keyboard('{Enter}');
    expect(empresas).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    expect(empresas).toHaveAttribute('aria-expanded', 'false');
    expect(empresas).toHaveFocus();
  });

  it('cada enlace del menú apunta a una sección que existe', () => {
    const { container } = renderLanding();
    for (const { href } of MENU.flatMap((m) => m.groups).flatMap((g) => g.links)) {
      expect(container.querySelector(href), href).not.toBeNull();
    }
  });

  afterEach(() => vi.unstubAllGlobals());

  it('un enlace del menú de celular cierra el menú y lleva a su sección, también al repetirlo', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const { container } = renderLanding();
    const burger = screen.getByRole('button', { name: 'Abrir menú' });
    for (let times = 1; times <= 2; times++) {
      await userEvent.click(burger);
      expect(burger).toHaveAttribute('aria-expanded', 'true');
      await userEvent.click(container.querySelector('.lp-drawer a[href$="#precios"]')!);
      expect(burger).toHaveAttribute('aria-expanded', 'false');
      expect(scrollTo).toHaveBeenCalledTimes(times);
      expect(container.querySelector('#precios')).toHaveFocus();
    }
    scrollTo.mockRestore();
  });

  it('muestra la frase completa del portal de personas a lectores de pantalla', () => {
    renderLanding();
    expect(screen.getByRole('heading', { name: 'Con Turnea, quedarte sin empleo no te deja sin trabajo.' })).toBeInTheDocument();
  });
});
