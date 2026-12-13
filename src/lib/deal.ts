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

export function toPaise(rupees: number): number {
  return Math.round((Number.isFinite(rupees) ? rupees : 0) * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function getAmountPaid(deal: Deal): number {
  if (deal.payments && deal.payments.length > 0) {
    const totalPaise = deal.payments.reduce((s, p) => s + toPaise(p.amount), 0);
    return fromPaise(totalPaise);
  }
  return fromPaise(Math.max(toPaise(deal.amountPaid ?? 0), toPaise(deal.advanceReceived ?? 0)));
}

export function computeBalanceDue(deal: Deal): number {
  const basePaise = toPaise(deal.grandTotal) + toPaise(deal.variationTotal ?? 0);
  const paidPaise = toPaise(getAmountPaid(deal));
  return fromPaise(Math.max(0, basePaise - paidPaise));
}

export type RecordPaymentResult =
  | { ok: true; deal: Deal; payment: DealPayment }
  | { ok: false; error: string };

export function recordDealPayment(
  deal: Deal,
  rawAmount: number,
  kind: DealPaymentKind = 'other'
): RecordPaymentResult {
  const amountPaise = toPaise(rawAmount);
  if (!Number.isFinite(rawAmount) || amountPaise <= 0) {
    return { ok: false, error: 'Payment amount must be greater than zero.' };
  }
  const amount = fromPaise(amountPaise);
  const currentDuePaise = toPaise(computeBalanceDue(deal));
  if (amountPaise > currentDuePaise) {
    return {
      ok: false,
      error: `Payment of Rs ${amount.toFixed(2)} exceeds balance due of Rs ${fromPaise(currentDuePaise).toFixed(2)}.`,
    };
  }

  const payment: DealPayment = {
    id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    amount,
    kind,
    at: new Date().toISOString(),
  };

  const payments = [...(deal.payments ?? []), payment];
  const paidPaise = payments.reduce((s, p) => s + toPaise(p.amount), 0);
  const basePaise = toPaise(deal.grandTotal) + toPaise(deal.variationTotal ?? 0);
  const balanceDuePaise = Math.max(0, basePaise - paidPaise);
  const amountPaid = fromPaise(paidPaise);
  const balanceDue = fromPaise(balanceDuePaise);
  const autoPaid = deal.status === 'INVOICED' && balanceDuePaise === 0;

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
