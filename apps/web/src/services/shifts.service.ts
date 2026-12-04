import { api } from '../api/client';
import type {
  AcceptResult,
  MyAssignment,
  MyCounterOffer,
  OfferEvent,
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
  // Contratación
  accept: (id: string) => api<AcceptResult>(`/shifts/${id}/accept`, { method: 'POST' }),
  counterOffer: (id: string, proposedAmount: number, message?: string) =>
    api<{ id: string; status: string }>(`/shifts/${id}/counter-offers`, { method: 'POST', body: { proposedAmount, message } }),
  withdrawOffer: (id: string) => api(`/counter-offers/${id}/withdraw`, { method: 'POST' }),
  acceptOffer: (id: string) => api(`/counter-offers/${id}/accept`, { method: 'POST' }),
  rejectOffer: (id: string, reason?: string) => api(`/counter-offers/${id}/reject`, { method: 'POST', body: { reason } }),
  offerHistory: (id: string) => api<OfferEvent[]>(`/counter-offers/${id}/history`),
  myOffers: () => api<MyCounterOffer[]>('/counter-offers/me'),
  myAssignments: (view: 'proximos' | 'historial') => api<MyAssignment[]>('/assignments/me', { query: { view } }),
  cancelAssignment: (id: string, reason?: string) => api(`/assignments/${id}/cancel`, { method: 'POST', body: { reason } }),
  // Asistencia (persona o empresa)
  checkIn: (id: string, point?: { lat: number; lng: number } | null) =>
    api<{ id: string; status: string; checkInMeters: number | null }>(`/assignments/${id}/check-in`, { method: 'POST', body: point ?? {} }),
  checkOut: (id: string, point?: { lat: number; lng: number } | null) =>
    api<{ id: string; status: string }>(`/assignments/${id}/check-out`, { method: 'POST', body: point ?? {} }),
  noShow: (id: string) => api(`/assignments/${id}/no-show`, { method: 'POST' }),
  finish: (id: string) => api<{ finished: number; noShows: number }>(`/shifts/${id}/finish`, { method: 'POST' }),
  // Administración
  adminList: (p: { status?: string; q?: string; page?: number }) =>
    api<{ items: Shift[]; total: number; page: number; pageSize: number }>('/shifts/admin/all', { query: { ...p, pageSize: 20 } }),
};
