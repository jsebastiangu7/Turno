import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { useStoredChoice } from '../hooks/useStoredChoice';

export type ColorMode = 'light' | 'dark';

const ColorModeContext = createContext<{ mode: ColorMode; toggle: () => void } | null>(null);

/** Solo los paneles de Empresa y Persona tienen tema oscuro; landing, ingreso y admin son siempre claros. */
const THEMED = /^\/(empresa|persona)(\/|$)/;

export function ColorModeProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [mode, setMode] = useStoredChoice<ColorMode>('turnea:tema', ['light', 'dark'], 'light');
  const dark = mode === 'dark' && THEMED.test(pathname);

  // En <html> para que también alcance al fondo del body y a los avisos (toasts)
  useLayoutEffect(() => {
    if (dark) document.documentElement.dataset.mode = 'dark';
    else delete document.documentElement.dataset.mode;
  }, [dark]);

  const value = useMemo(() => ({ mode, toggle: () => setMode(mode === 'dark' ? 'light' : 'dark') }), [mode, setMode]);
  return <ColorModeContext.Provider value={value}>{children}</ColorModeContext.Provider>;
}

export function useColorMode() {
  const ctx = useContext(ColorModeContext);
  if (!ctx) throw new Error('useColorMode debe usarse dentro de ColorModeProvider');
  return ctx;
}
