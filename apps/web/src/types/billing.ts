export type BillingStatus = 'PENDIENTE_FIRMA' | 'FIRMADA' | 'PAGO_INFORMADO' | 'PAGO_CONFIRMADO' | 'PAGO_NO_RECIBIDO';
export type PaymentMethod = 'TRANSFERENCIA' | 'EFECTIVO';

/** Resumen de la cuenta de cobro que acompaña a cada asignación. */
export interface BillingRef {
  id: string;
  status: BillingStatus;
  paymentMethod: PaymentMethod | null;
}

export interface Billing {
  id: string;
  number: number;
  status: BillingStatus;
  amount: number;
  agreedAmount: number;
  rateUnit: 'POR_TURNO' | 'POR_HORA';
  hours: number;
  paymentMethod: PaymentMethod | null;
  signedAt: string | null;
  closedAt: string | null;
  paymentConfirmedAt: string | null;
  paymentDisputedAt: string | null;
  createdAt: string;
  hasDocument: boolean;
  shift: { id: string; title: string; startsAt: string; endsAt: string; locationName: string | null; address: string; city: string };
  attendance: { startedAt: string | null; finishedAt: string | null };
  company: { tradeName: string };
  person: { firstName: string; lastName: string };
  myRating: { score: number; comment: string | null } | null;
  actions: { sign: boolean; choosePayment: boolean; close: boolean; confirmPayment: boolean; reportUnpaid: boolean; rate: boolean };
  emailSent?: boolean;
}

export const PAYMENT_LABEL: Record<PaymentMethod, string> = { TRANSFERENCIA: 'Transferencia', EFECTIVO: 'Efectivo' };
