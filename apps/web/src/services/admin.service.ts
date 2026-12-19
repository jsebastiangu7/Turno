import { api } from '../api/client';
import type { Paginated, ValidationStatus } from '../types/auth';
import type { AuditEntry, CatalogItem, DocumentType } from '../types/domain';

export interface AdminListQuery {
  page?: number;
  pageSize?: number;
  q?: string;
  validationStatus?: ValidationStatus | '';
  isActive?: string;
}

export interface CompanyRow {
  id: string;
  legalName: string;
  tradeName: string;
  nit: string;
  verificationDigit: string;
  city: string;
  validationStatus: ValidationStatus;
  ratingAvg: string;
  ratingCount: number;
  createdAt: string;
  sector: { name: string };
  user: { id: string; email: string; isActive: boolean };
}

export interface PersonRow {
  id: string;
  firstName: string;
  lastName: string;
  documentType: string;
  documentNumber: string;
  city: string;
  occupation?: string | null;
  validationStatus: ValidationStatus;
  ratingAvg: string;
  ratingCount: number;
  createdAt: string;
  user: { id: string; email: string; isActive: boolean };
}

export interface QueueDocument {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  version: number;
  createdAt: string;
  status: string;
  documentType: { name: string; code: string; appliesTo: string };
  owner: {
    id: string;
    email: string;
    role: string;
    person?: { id: string; firstName: string; lastName: string; documentNumber: string } | null;
    company?: { id: string; tradeName: string; nit: string } | null;
  };
}

export interface ConfigEntry {
  key: string;
  value: unknown;
  default: unknown;
  description: string;
  updatedAt: string | null;
}

export interface ModerationItem {
  id: string;
  body: string;
  status: string;
  createdAt: string;
  rating: { score: string; direction: string };
}

export interface DiagnosticCheck {
  key: string;
  level: 'ok' | 'warn' | 'error';
  message: string;
}

export const adminService = {
  diagnostics: () => api<{ apiUrl: string; checks: DiagnosticCheck[] }>('/admin/diagnostics'),
  testEmail: () => api<{ ok: boolean; to: string; ms?: number; error?: string }>('/admin/diagnostics/email', { method: 'POST' }),
  testStorage: () =>
    api<{ ok: boolean; driver: string; steps: { name: string; ok: boolean; ms: number; detail?: string }[] }>('/admin/diagnostics/storage', { method: 'POST' }),
  stats: () =>
    api<{
      persons: number;
      companies: number;
      pendingDocuments: number;
      pendingComments: number;
      personsByStatus: Record<string, number>;
      companiesByStatus: Record<string, number>;
      shifts: number;
      openShifts: number;
    }>('/admin/stats'),
  companies: (q: AdminListQuery) => api<Paginated<CompanyRow>>('/admin/companies', { query: { ...q } }),
  company: (id: string) => api<Record<string, unknown>>(`/admin/companies/${id}`),
  persons: (q: AdminListQuery) => api<Paginated<PersonRow>>('/admin/persons', { query: { ...q } }),
  person: (id: string) => api<Record<string, unknown>>(`/admin/persons/${id}`),
  setActive: (userId: string, isActive: boolean) => api(`/admin/users/${userId}/active`, { method: 'PATCH', body: { isActive } }),
  suspend: (kind: 'persons' | 'companies', id: string, reason: string) => api(`/admin/${kind}/${id}/suspend`, { method: 'POST', body: { reason } }),
  reinstate: (kind: 'persons' | 'companies', id: string) => api(`/admin/${kind}/${id}/reinstate`, { method: 'POST' }),
  reviewQueue: (q: { page?: number; status?: string; appliesTo?: string }) => api<Paginated<QueueDocument>>('/documents/review-queue', { query: q }),
  review: (id: string, decision: 'APROBADO' | 'RECHAZADO', reason?: string) => api(`/documents/${id}/review`, { method: 'POST', body: { decision, reason } }),
  documentUrl: (id: string) => api<{ url: string }>(`/documents/${id}/url`),
  catalog: () => api<{ sectors: CatalogItem[]; benefits: CatalogItem[]; documentTypes: DocumentType[] }>('/admin/catalog'),
  createCatalog: (kind: 'sectors' | 'benefits', name: string) => api(`/admin/${kind}`, { method: 'POST', body: { name } }),
  updateCatalog: (kind: 'sectors' | 'benefits' | 'document-types', id: string, body: unknown) => api(`/admin/${kind}/${id}`, { method: 'PATCH', body }),
  config: () => api<ConfigEntry[]>('/admin/config'),
  setConfig: (key: string, value: unknown) => api(`/admin/config/${key}`, { method: 'PUT', body: { value } }),
  audit: (q: { page?: number; action?: string; entity?: string }) => api<Paginated<AuditEntry>>('/audit', { query: q }),
  moderation: (q: { page?: number; status?: string }) => api<Paginated<ModerationItem>>('/moderation/comments', { query: q }),
  moderate: (id: string, action: 'approve' | 'reject', reason?: string) => api(`/moderation/comments/${id}/${action}`, { method: 'POST', body: { reason } }),
};
