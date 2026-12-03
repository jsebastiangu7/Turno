export type Role = 'ADMINISTRADOR' | 'EMPRESA' | 'PERSONA';

export type ValidationStatus =
  | 'PENDIENTE_DOCUMENTACION'
  | 'EN_REVISION'
  | 'VALIDADO'
  | 'RECHAZADO'
  | 'SUSPENDIDO';

export interface SessionUser {
  id: string;
  email: string;
  role: Role;
  isActive: boolean;
  person?: { id: string; firstName: string; lastName: string; validationStatus: ValidationStatus } | null;
  company?: { id: string; tradeName: string; validationStatus: ValidationStatus } | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
