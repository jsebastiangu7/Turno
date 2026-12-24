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

  it('muestra la frase completa del portal de personas a lectores de pantalla', () => {
    renderLanding();
    expect(screen.getByRole('heading', { name: 'Con Turnea, quedarte sin empleo no te deja sin trabajo.' })).toBeInTheDocument();
  });
});
