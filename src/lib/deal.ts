/**
 * Deal Lifecycle types for BolQuote AI.
 * Single active deal thread per session; status flows DRAFT → QUOTED → ACCEPTED → JOB → INVOICED → PAID.
 */

import { QuoteMode } from '@/data/catalog';
import { CustomerProfile } from '@/data/customers';
import { EvaluatedLine, QuoteLineInput, round2 } from './marginEngine';

export type DealStatus =
  | 'DRAFT'
  | 'QUOTED'
  | 'ACCEPTED'
  | 'JOB'
  | 'INVOICED'
  | 'PAID';

export const DEAL_STATUS_ORDER: DealStatus[] = [
  'DRAFT',
  'QUOTED',
  'ACCEPTED',
  'JOB',
  'INVOICED',
  'PAID',
];

export const DEAL_STATUS_LABEL: Record<DealStatus, string> = {
  DRAFT: 'Draft',
  QUOTED: 'Quoted',
  ACCEPTED: 'Accepted',
  JOB: 'Job',
  INVOICED: 'Invoiced',
  PAID: 'Paid',
};

export const DEAL_STATUS_COLOR: Record<DealStatus, string> = {
  DRAFT: 'bg-slate-100/80 text-slate-700 border-slate-300/80',
  QUOTED: 'bg-sky-50/90 text-sky-800 border-sky-300/80',
  ACCEPTED: 'bg-emerald-50/90 text-emerald-800 border-emerald-300/80',
  JOB: 'bg-blue-50/90 text-blue-800 border-blue-300/80',
  INVOICED: 'bg-amber-50/90 text-amber-900 border-amber-300/80',
  PAID: 'bg-emerald-100/90 text-emerald-900 border-emerald-400/80',
};

export type DealPaymentKind = 'advance' | 'balance' | 'other';

export interface DealPayment {
  id: string;
  amount: number;
  kind: DealPaymentKind;
  at: string;
}

export interface InvoiceVariation {
  id: string;
  description: string;
  amount: number; // positive = addition, negative = removal
  createdAt: string;
}

export interface Deal {
  id: string;
  status: DealStatus;
  quoteMode: QuoteMode;
  b2bMarginOverride20?: boolean;
  customer: CustomerProfile;

  // Quote phase
  quoteNumber: string;
  taxInclusive: boolean;
  discountPct?: number | null;
  discountAmount?: number | null;
  lines: QuoteLineInput[];
  evaluatedLines: EvaluatedLine[];
  extraExpenses: number;
  finalTotal: number | null;
  grandTotal: number;         // locked when status ≥ QUOTED
  advance40: number;
  taxableTotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  isIntraState: boolean;
  upiUri: string;
  pdfDataUrl?: string;        // base64 PDF blob saved at QUOTED
  quotedAt?: string;

  // Job / Invoice phase
  jobScope?: string;
  invoiceNumber?: string;
  variations: InvoiceVariation[];
  variationTotal: number;     // sum of all variation amounts
  invoicedAt?: string;

  // Payment tracking
  payments: DealPayment[];
  amountPaid: number;
  advanceReceived: number;    // kept in sync with amountPaid
  balanceDue: number;         // round2(grandTotal + variationTotal - amountPaid)
  paidAt?: string;
}

export function makeDeal(partial: Partial<Deal> & Pick<Deal, 'customer' | 'quoteNumber'>): Deal {
  return {
    id: `deal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    status: 'DRAFT',
    quoteMode: 'B2C_FAST',
    taxInclusive: true,
    lines: [],
    evaluatedLines: [],
    extraExpenses: 0,
    finalTotal: null,
    grandTotal: 0,
    advance40: 0,
    taxableTotal: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    totalGst: 0,
    isIntraState: true,
    upiUri: '',
    variations: [],
    variationTotal: 0,
    payments: [],
    amountPaid: 0,
    advanceReceived: 0,
    balanceDue: 0,
    ...partial,
  };
}

export function getAmountPaid(deal: Deal): number {
  if (deal.payments && deal.payments.length > 0) {
    return round2(deal.payments.reduce((s, p) => s + p.amount, 0));
  }
  return round2(Math.max(deal.amountPaid ?? 0, deal.advanceReceived ?? 0));
}

export function computeBalanceDue(deal: Deal): number {
  const base = round2(deal.grandTotal + (deal.variationTotal ?? 0));
  const paid = getAmountPaid(deal);
  return round2(Math.max(0, base - paid));
}

export type RecordPaymentResult =
  | { ok: true; deal: Deal; payment: DealPayment }
  | { ok: false; error: string };

export function recordDealPayment(
  deal: Deal,
  rawAmount: number,
  kind: DealPaymentKind = 'other'
): RecordPaymentResult {
  const amount = round2(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Payment amount must be greater than zero.' };
  }
  const currentDue = computeBalanceDue(deal);
  if (amount > currentDue + 0.005) {
    return {
      ok: false,
      error: `Payment of Rs ${amount.toFixed(2)} exceeds balance due of Rs ${currentDue.toFixed(2)}.`,
    };
  }

  const payment: DealPayment = {
    id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    amount,
    kind,
    at: new Date().toISOString(),
  };

  const payments = [...(deal.payments ?? []), payment];
  const amountPaid = round2(payments.reduce((s, p) => s + p.amount, 0));
  const balanceDue = round2(Math.max(0, deal.grandTotal + (deal.variationTotal ?? 0) - amountPaid));
  const autoPaid = deal.status === 'INVOICED' && balanceDue <= 0.005;

  const updated: Deal = {
    ...deal,
    payments,
    amountPaid,
    advanceReceived: amountPaid,
    balanceDue: autoPaid ? 0 : balanceDue,
    status: autoPaid ? 'PAID' : deal.status,
    paidAt: autoPaid ? new Date().toISOString() : deal.paidAt,
  };

  return { ok: true, deal: updated, payment };
}

export function nextStatus(current: DealStatus): DealStatus | null {
  const idx = DEAL_STATUS_ORDER.indexOf(current);
  return idx < DEAL_STATUS_ORDER.length - 1 ? DEAL_STATUS_ORDER[idx + 1] : null;
}

/** Generate auto invoice number from quote number */
export function makeInvoiceNumber(quoteNumber: string): string {
  const ts = new Date();
  const yy = String(ts.getFullYear()).slice(2);
  const mm = String(ts.getMonth() + 1).padStart(2, '0');
  return `INV-${yy}${mm}-${quoteNumber.replace('BQ-', '')}`;
}
