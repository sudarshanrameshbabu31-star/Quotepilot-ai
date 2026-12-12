/**
 * Deal Lifecycle types for BolQuote AI.
 * Single active deal thread per session; status flows DRAFT → QUOTED → ACCEPTED → JOB → INVOICED → PAID.
 */

import { CustomerProfile } from '@/data/customers';
import { EvaluatedLine, QuoteLineInput } from './marginEngine';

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

export interface InvoiceVariation {
  id: string;
  description: string;
  amount: number; // positive = addition, negative = removal
  createdAt: string;
}

export interface Deal {
  id: string;
  status: DealStatus;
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
  advanceReceived: number;    // recorded advance payments
  balanceDue: number;         // grandTotal + variationTotal - advanceReceived
  paidAt?: string;
}

export function makeDeal(partial: Partial<Deal> & Pick<Deal, 'customer' | 'quoteNumber'>): Deal {
  return {
    id: `deal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    status: 'DRAFT',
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
    advanceReceived: 0,
    balanceDue: 0,
    ...partial,
  };
}

export function computeBalanceDue(deal: Deal): number {
  const base = deal.grandTotal + deal.variationTotal;
  return Math.max(0, base - deal.advanceReceived);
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
