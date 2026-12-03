import { api } from '../api/client';
import type { Company, LatLng, MyDocumentRow, PersonProfile } from '../types/domain';

type Session = { accessToken: string };

export const profileService = {
  registerPerson: (body: unknown) => api<Session>('/persons/register', { method: 'POST', body }),
  registerCompany: (body: unknown) => api<Session>('/companies/register', { method: 'POST', body }),
  person: () => api<PersonProfile>('/persons/me'),
  updatePerson: (body: unknown) => api<PersonProfile>('/persons/me', { method: 'PATCH', body }),
  uploadPhoto: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return api('/persons/me/photo', { method: 'POST', body: fd });
  },
  photoUrl: () => api<{ url: string }>('/persons/me/photo-url'),
  company: () => api<Company>('/companies/me'),
  updateCompany: (body: unknown) => api<Company>('/companies/me', { method: 'PATCH', body }),
  updateLocation: (loc: LatLng) => api('/locations/me', { method: 'PUT', body: { ...loc, consent: true } }),
  myDocuments: () => api<MyDocumentRow[]>('/documents/me'),
  uploadDocument: (documentTypeId: string, file: File) => {
    const fd = new FormData();
    fd.append('documentTypeId', documentTypeId);
    fd.append('file', file);
    return api('/documents', { method: 'POST', body: fd });
  },
  documentUrl: (id: string) => api<{ url: string }>(`/documents/${id}/url`),
};
