import type { CatalogItem } from './domain';

export type ShiftStatus =
  | 'BORRADOR'
  | 'PUBLICADO'
  | 'ABIERTO'
  | 'CUPO_COMPLETO'
  | 'EN_CURSO'
  | 'EXTENSION_SOLICITADA'
  | 'FINALIZADO'
  | 'CANCELADO';
export type PaymentType = 'FIJO' | 'NEGOCIABLE';
export type RateUnit = 'POR_TURNO' | 'POR_HORA';

/** Turno tal como lo entrega la API: nunca incluye coordenadas. */
export interface Shift {
  id: string;
  title: string;
  description: string;
  status: ShiftStatus;
  startsAt: string;
  endsAt: string;
  paymentType: PaymentType;
  rateUnit: RateUnit;
  amount: number;
  currency: string;
  requirements: string[];
  requiredSkills: string[];
  minAge: number | null;
  requiredSlots: number;
  filledSlots: number;
  availableSlots: number;
  city: string;
  locationName: string | null;
  address: string | null;
  distanceKm?: number | null;
  sector: CatalogItem;
  benefits: CatalogItem[];
  company: { id: string; tradeName: string; ratingAvg: number; ratingCount: number; city: string };
  publishedAt: string | null;
  createdAt: string;
}

export interface CompanyShiftRow extends Shift {
  pendingCounterOffers: number;
}

export interface CompanyShiftsPage {
  items: CompanyShiftRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: { activeShifts: number; requiredSlots: number; filledSlots: number; availableSlots: number; pendingCounterOffers: number };
}

export interface ShiftAssignmentRow {
  id: string;
  status: string;
  agreedAmount: number;
  acceptedAt: string;
  distanceKm: number | null;
  person: { id: string; firstName: string; lastName: string; phone: string | null; occupation: string | null; ratingAvg: number; ratingCount: number; hasPhoto: boolean };
}

export interface PendingCounterOffer {
  id: string;
  originalAmount: number;
  proposedAmount: number;
  message: string | null;
  createdAt: string;
  person: { id: string; firstName: string; lastName: string; occupation: string | null; ratingAvg: number; ratingCount: number };
}

export interface CompanyShiftDetail extends Shift {
  assignments: ShiftAssignmentRow[];
  counterOffers: PendingCounterOffer[];
}

export interface RadiusStep {
  radiusKm: number;
  count: number;
}

export interface Candidate {
  personId: string;
  name: string;
  occupation: string | null;
  skills: string[];
  ratingAvg: number;
  ratingCount: number;
  hasPhoto: boolean;
  distanceKm: number | null;
  outsideMaxRadius: boolean;
  score: number;
}

export interface CandidatesResult {
  shiftId: string;
  requiredSlots: number;
  filledSlots: number;
  availableSlots: number;
  radiusKm: number | null;
  expansion: RadiusStep[];
  reachedTarget: boolean;
  totalEligible: number;
  candidates: Candidate[];
}

export interface FeedShift extends Shift {
  meetsRequirements: boolean;
  alreadyAssigned: boolean;
  pendingCounterOffer: boolean;
  outsideMaxRadius?: boolean;
  score: number;
}

export interface NearbyResult {
  radiusKm: number | null;
  expansion: RadiusStep[];
  validationStatus: string;
  items: FeedShift[];
}

export interface PersonShiftDetail extends Shift {
  meetsRequirements: boolean;
  canAccept: boolean;
  validationStatus: string;
  myAssignment: { id: string; status: string; agreedAmount: number } | null;
  myCounterOffer: { id: string; status: string; proposedAmount: number; createdAt: string } | null;
}

export interface AcceptResult {
  assignmentId: string;
  status: string;
  agreedAmount: number;
  shift: { id: string; filledSlots: number; requiredSlots: number; status: ShiftStatus; address: string };
}

export interface MyAssignment {
  id: string;
  status: string;
  agreedAmount: number;
  acceptedAt: string;
  cancelledAt: string | null;
  distanceKm: number | null;
  viaCounterOffer: boolean;
  shift: Shift;
  contact: { name: string; phone: string } | null;
}

export interface MyCounterOffer {
  id: string;
  status: string;
  originalAmount: number;
  proposedAmount: number;
  message: string | null;
  createdAt: string;
  decidedAt: string | null;
  shift: Shift;
}

export interface OfferEvent {
  status: string;
  amount: number;
  note: string | null;
  createdAt: string;
  byMe: boolean;
}
