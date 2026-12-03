import { api } from '../api/client';
import type {
  CandidatesResult,
  CompanyShiftDetail,
  CompanyShiftsPage,
  FeedShift,
  NearbyResult,
  PersonShiftDetail,
  Shift,
} from '../types/shift';

export interface SearchParams {
  q?: string;
  sectorId?: string;
  paymentType?: string;
  from?: string;
  to?: string;
  minAmount?: number;
  maxKm?: number;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export const shiftsService = {
  // Empresa
  create: (body: unknown) => api<CompanyShiftDetail>('/shifts', { method: 'POST', body }),
  mine: (view: string, page = 1) => api<CompanyShiftsPage>('/shifts/mine', { query: { view, page, pageSize: 20 } }),
  companyDetail: (id: string) => api<CompanyShiftDetail>(`/shifts/${id}`),
  update: (id: string, body: unknown) => api<CompanyShiftDetail>(`/shifts/${id}`, { method: 'PATCH', body }),
  publish: (id: string) => api<CompanyShiftDetail>(`/shifts/${id}/publish`, { method: 'POST' }),
  cancel: (id: string, reason?: string) => api(`/shifts/${id}/cancel`, { method: 'POST', body: { reason } }),
  candidates: (id: string) => api<CandidatesResult>(`/shifts/${id}/candidates`),
  // Persona
  nearby: () => api<NearbyResult>('/shifts/nearby'),
  search: (p: SearchParams) =>
    api<{ items: FeedShift[]; total: number; page: number; pageSize: number }>('/shifts/search', { query: { ...p } }),
  personDetail: (id: string) => api<PersonShiftDetail>(`/shifts/${id}`),
  // Administración
  adminList: (p: { status?: string; q?: string; page?: number }) =>
    api<{ items: Shift[]; total: number; page: number; pageSize: number }>('/shifts/admin/all', { query: { ...p, pageSize: 20 } }),
};
