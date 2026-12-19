import { api, refreshSession, tokenStore } from '../api/client';
import type { SessionUser } from '../types/auth';

export const authService = {
  async login(email: string, password: string) {
    const res = await api<{ accessToken: string; user: SessionUser }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    tokenStore.set(res.accessToken);
    return authService.me();
  },
  async restore(): Promise<SessionUser | null> {
    const res = await refreshSession();
    if (!res) return null;
    return authService.me();
  },
  me: () => api<SessionUser>('/auth/me'),
  async logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
    } finally {
      tokenStore.set(null);
    }
  },
  changePassword: (currentPassword: string, newPassword: string) =>
    api('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } }),
  forgotPassword: (email: string) => api('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token: string, newPassword: string) =>
    api('/auth/reset-password', { method: 'POST', body: { token, newPassword } }),
};
