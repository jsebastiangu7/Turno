import type { Sizes } from './shift';
import type { ValidationStatus } from './auth';

export interface CatalogItem {
  id: string;
  name: string;
  isActive?: boolean;
}

export type DocumentStatus = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';

export interface DocumentType {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  appliesTo: 'PERSONA' | 'EMPRESA';
  isRequired: boolean;
  isActive: boolean;
  allowedMime: string[];
  maxSizeBytes: number;
}

export interface LegalDocument {
  id: string;
  documentTypeId: string;
  originalName: string;
  sizeBytes: number;
  mimeType: string;
  status: DocumentStatus;
  rejectionReason?: string | null;
  reviewedAt?: string | null;
  version: number;
  isCurrent: boolean;
  createdAt: string;
}

export interface MyDocumentRow {
  type: DocumentType;
  current: LegalDocument | null;
  history: LegalDocument[];
}

export interface Availability {
  days: number[];
  slots: ('MANANA' | 'TARDE' | 'NOCHE' | 'MADRUGADA')[];
}

export interface PersonProfile {
  id: string;
  firstName: string;
  lastName: string;
  documentType: string;
  documentNumber: string;
  birthDate: string;
  phone: string;
  city: string;
  address: string;
  occupation?: string | null;
  experience?: string | null;
  skills: string[];
  availability: Availability;
  sizes: Sizes;
  dietaryNotes: string | null;
  validationStatus: ValidationStatus;
  locationConsent: boolean;
  locationUpdatedAt?: string | null;
  ratingAvg: string;
  ratingCount: number;
  hasPhoto: boolean;
  sectors: CatalogItem[];
  user: { id: string; email: string; isActive: boolean };
}

export interface Company {
  id: string;
  legalName: string;
  tradeName: string;
  nit: string;
  verificationDigit: string;
  companyType: string;
  economicActivity: string;
  address: string;
  city: string;
  phone: string;
  corporateEmail: string;
  website?: string | null;
  contactName: string;
  contactPhone: string;
  contactEmail?: string | null;
  validationStatus: ValidationStatus;
  ratingAvg: string;
  ratingCount: number;
  hasLocation?: boolean;
  sector: CatalogItem;
  legalRepresentative?: { fullName: string; documentType: string; documentNumber: string; email?: string; phone?: string } | null;
  user: { id: string; email: string; isActive: boolean };
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: { shiftId?: string; billingId?: string } | null;
  readAt: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  createdAt: string;
  ip?: string | null;
  metadata?: unknown;
  user?: { email: string; role: string } | null;
}
