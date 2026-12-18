import { api } from '../api/client';
import type { Billing, PaymentMethod } from '../types/billing';

export const billingService = {
  get: (id: string) => api<Billing>(`/billing/${id}`),
  documentUrl: (id: string) => api<{ url: string }>(`/billing/${id}/document`),
  sign: (id: string, signature: string) => api<Billing>(`/billing/${id}/sign`, { method: 'POST', body: { signature } }),
  choosePayment: (id: string, method: PaymentMethod) => api<Billing>(`/billing/${id}/payment-method`, { method: 'POST', body: { method } }),
  close: (id: string) => api<Billing>(`/billing/${id}/close`, { method: 'POST' }),
  confirmPayment: (id: string) => api<Billing>(`/billing/${id}/confirm-payment`, { method: 'POST' }),
  reportUnpaid: (id: string, message: string) => api<Billing>(`/billing/${id}/report-unpaid`, { method: 'POST', body: { message } }),
  rate: (id: string, score: number, comment?: string) => api<Billing>(`/billing/${id}/rating`, { method: 'POST', body: { score, comment } }),
};
