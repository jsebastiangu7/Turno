import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { tokenStore } from '../api/client';
import { authService } from '../services/auth.service';
import type { SessionUser } from '../types/auth';

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<SessionUser>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  /** Para flujos de registro que ya devuelven sesión. `redirectTo` indica a dónde ir después. */
  setSession: (accessToken: string, redirectTo?: string) => Promise<SessionUser>;
  /** Destino pendiente tras iniciar sesión (lo consume GuestOnly). */
  redirectTo: string | null;
}

// Una sola restauración de sesión por carga de página (StrictMode monta los efectos dos veces)
let restoring: Promise<SessionUser | null> | null = null;

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    tokenStore.onLost(() => {
      tokenStore.set(null);
      setUser(null);
      queryClient.clear();
    });
    restoring ??= authService.restore().finally(() => {
      restoring = null;
    });
    restoring
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [queryClient]);

  const login = useCallback(async (email: string, password: string) => {
    const u = await authService.login(email, password);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout().catch(() => undefined);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const reload = useCallback(async () => {
    setUser(await authService.me());
  }, []);

  const setSession = useCallback(async (accessToken: string, to?: string) => {
    tokenStore.set(accessToken);
    const u = await authService.me();
    setRedirectTo(to ?? null);
    setUser(u);
    return u;
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout, reload, setSession, redirectTo }),
    [user, loading, login, logout, reload, setSession, redirectTo],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
