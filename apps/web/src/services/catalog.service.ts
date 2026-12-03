import { api } from '../api/client';
import type { CatalogItem, DocumentType } from '../types/domain';

export const catalogService = {
  sectors: () => api<CatalogItem[]>('/sectors'),
  benefits: () => api<CatalogItem[]>('/benefits'),
  documentTypes: (appliesTo?: 'PERSONA' | 'EMPRESA') => api<DocumentType[]>('/document-types', { query: { appliesTo } }),
};
