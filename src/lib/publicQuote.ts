import { getSellerForMode, QuoteMode } from '@/data/catalog';
import { Deal, DealStatus } from './deal';
import { getPaymentRequest, PaymentRequestState } from './paymentState';

export interface PublicQuoteLine {
  rowNumber: number;
  sku: string;
  name: string;
  qty: number;
  unit: string;
  effectiveUnitPrice: number;
  lineTaxable: number;
  gstPct: number;
  hsn: string;
  lineGst: number;
  lineTotal: number;
  displayDashQty?: boolean;
  includedItemsText?: string;
  extraChargesNote?: string;
}

export interface PublicQuotePayload {
  quoteNumber: string;
  invoiceNumber?: string;
  status: DealStatus;
  quoteMode: QuoteMode;
  quotedAt?: string;
  generatedAt: string;
  seller: {
    name: string;
    address: string;
    phone: string;
    email: string;
    gstin: string;
    stateCode: string;
    workSchedule: string;
    paymentTerms: string;
  };
  customer: {
    name: string;
    area: string;
    project: string;
    state: string;
    gstin?: string;
  };
  lines: PublicQuoteLine[];
  taxableTotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  isIntraState: boolean;
  grandTotal: number;
  payment: PaymentRequestState;
}

/**
 * Pure customer-safe projection of a Deal for future portal use.
 * NEVER includes purchase cost, net profit, margin, floor, or override fields.
 */
export function toPublicQuote(deal: Deal, now: string): PublicQuotePayload {
  const seller = getSellerForMode(deal.quoteMode);
  const payment = getPaymentRequest(deal, now);

  return {
    quoteNumber: deal.quoteNumber,
    invoiceNumber: deal.invoiceNumber,
    status: deal.status,
    quoteMode: deal.quoteMode,
    quotedAt: deal.quotedAt,
    generatedAt: now,
    seller: {
      name: seller.name,
      address: seller.address,
      phone: seller.phone,
      email: seller.email,
      gstin: seller.gstin,
      stateCode: seller.stateCode,
      workSchedule: seller.workSchedule,
      paymentTerms: seller.paymentTerms,
    },
    customer: {
      name: deal.customer.name,
      area: deal.customer.area,
      project: deal.customer.project,
      state: deal.customer.state,
      gstin: deal.customer.gstin,
    },
    lines: deal.evaluatedLines.map((l) => ({
      rowNumber: l.rowNumber,
      sku: l.sku,
      name: l.name,
      qty: l.qty,
      unit: l.unit,
      effectiveUnitPrice: l.effectiveUnitPrice,
      lineTaxable: l.lineTaxable,
      gstPct: l.gstPct,
      hsn: l.hsn,
      lineGst: l.lineGst,
      lineTotal: l.lineTotal,
      displayDashQty: l.displayDashQty,
      includedItemsText: l.includedItemsText,
      extraChargesNote: l.extraChargesNote,
    })),
    taxableTotal: deal.taxableTotal,
    cgst: deal.cgst,
    sgst: deal.sgst,
    igst: deal.igst,
    totalGst: deal.totalGst,
    isIntraState: deal.isIntraState,
    grandTotal: deal.grandTotal,
    payment,
  };
}
