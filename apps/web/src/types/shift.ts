import type { CatalogItem } from './domain';
import type { BillingRef } from './billing';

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
export type UniformItem = 'CAMISA' | 'PANTALON' | 'GORRA' | 'CALZADO' | 'CHALECO';
export type Sizes = Partial<Record<'camisa' | 'pantalon' | 'calzado' | 'gorra' | 'chaleco', string>> & { estaturaCm?: number };
export interface SkillMatch {
  pct: number;
  matched: string[];
  missing: string[];
}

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
  uniformItems: UniformItem[];
  uniformReturnable: boolean;
  foodDetails: string | null;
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
  startedAt: string | null;
  finishedAt: string | null;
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
  startedAt: string | null;
  finishedAt: string | null;
  startedBy: 'PERSONA' | 'EMPRESA' | null;
  finishedBy: 'PERSONA' | 'EMPRESA' | null;
  checkInMeters: number | null;
  checkOutMeters: number | null;
  finalAmount: number | null;
  billing: BillingRef | null;
  person: CompanyPersonView & { phone: string | null; hasPhoto: boolean };
}

/** Persona vista por la empresa. Tallas y alergias solo llegan si el turno entrega dotación / alimentación. */
export interface CompanyPersonView {
  id: string;
  firstName: string;
  lastName: string;
  occupation: string | null;
  ratingAvg: number;
  ratingCount: number;
  skillMatch: SkillMatch;
  sizes: Sizes | null;
  dietaryNotes: string | null;
}

export interface PendingCounterOffer {
  id: string;
  originalAmount: number;
  proposedAmount: number;
  message: string | null;
  createdAt: string;
  person: CompanyPersonView;
}

export interface CompanyShiftDetail extends Shift {
  checkInOpensAt: string;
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
  skillMatch: SkillMatch;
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
  missingSkills: string[];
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
  missingSkills: string[];
  canAccept: boolean;
  validationStatus: string;
  checkInOpensAt: string;
  myAssignment: { id: string; status: string; agreedAmount: number; startedAt: string | null; finishedAt: string | null } | null;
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
  startedAt: string | null;
  finishedAt: string | null;
  checkInOpensAt: string;
  distanceKm: number | null;
  viaCounterOffer: boolean;
  billing: BillingRef | null;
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
