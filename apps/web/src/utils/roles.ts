import type { Role } from '../types/auth';

export function homeFor(role: Role): string {
  switch (role) {
    case 'ADMINISTRADOR':
      return '/admin';
    case 'EMPRESA':
      return '/empresa';
    case 'PERSONA':
      return '/persona';
  }
}

export const ROLE_THEME: Record<Role, 'admin' | 'empresa' | 'persona'> = {
  ADMINISTRADOR: 'admin',
  EMPRESA: 'empresa',
  PERSONA: 'persona',
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMINISTRADOR: 'Admin',
  EMPRESA: 'Empresa',
  PERSONA: 'Persona',
};
