/**
 * src/lib/channel.ts
 *
 * Clean adapter interface for quote delivery.
 * Exposes a simulator today; swap `createSimulatedChannel` for a real
 * WhatsApp Business Cloud API adapter without changing any call site.
 *
 * SIMULATED: No real WhatsApp messages are sent. All "delivery" is in-memory.
 */

import { Deal } from './deal';
import { formatINR } from './marginEngine';
import { getSellerForMode } from '@/data/catalog';
import { getPaymentRequest } from './paymentState';

/** What the owner sends to the customer */
export interface OutboundQuotePayload {
  dealId: string;
  customerName: string;
  scope: string;          // human-readable line summary
  grandTotal: number;
  advance40: number;
  pdfDataUrl?: string;    // base64 PDF for display
  upiUri: string;
  showQr: boolean;
  qrAmount: number;
  paymentLabel: string;
  waLink: string;         // wa.me deep-link with pre-filled text
  summaryText: string;    // pre-filled WhatsApp message text
}

/** What the customer replies */
export interface CustomerReplyPayload {
  dealId: string;
  text: string;
  timestamp: string;
}

/** Listener callback type */
export type CustomerReplyListener = (reply: CustomerReplyPayload) => void;

/** Channel adapter interface — real API adapter implements the same shape */
export interface ChannelAdapter {
  /** Send quote to customer. Returns immediately in simulator; awaits HTTP in real adapter. */
  sendQuote(payload: OutboundQuotePayload): Promise<void>;
  /** Register a callback for inbound customer replies */
  onCustomerReply(listener: CustomerReplyListener): () => void; // returns unsubscribe fn
  /** Simulate a customer reply (only available in simulator; no-op in real adapter) */
  simulateReply?(dealId: string, text: string): void;
}

/** Canonical positive reply strings (en / ta-romanized / hi-romanized) */
export const POSITIVE_REPLIES = new Set([
  'yes', 'ok', 'okay', 'confirm', 'confirmed', 'accept',
  'sari', 'seri', 'haan', 'ha', 'theek hai', 'approved',
  'proceed', 'go ahead', 'done',
]);

export function isPositiveReply(text: string): boolean {
  const t = text.trim().toLowerCase();
  return POSITIVE_REPLIES.has(t) || t.startsWith('yes') || t.startsWith('ok');
}

/** Build wa.me link with pre-filled summary text */
export function buildWaLink(phone: string | undefined, summaryText: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const encoded = encodeURIComponent(summaryText);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/** Build the standard pre-filled WhatsApp message text for a deal */
export function buildQuoteSummaryText(deal: Deal): string {
  const seller = getSellerForMode(deal.quoteMode);
  const payment = getPaymentRequest(deal);
  const lines = deal.evaluatedLines
    .slice(0, 4)
    .map((l) => `• ${l.name} ×${l.qty} — ${formatINR(l.lineTotal, 0)}`)
    .join('\n');
  const more = deal.evaluatedLines.length > 4 ? `\n• + ${deal.evaluatedLines.length - 4} more items` : '';

  if (deal.quoteMode === 'B2B_PROJECT') {
    return [
      `*${seller.name}*`,
      `Commercial Estimate ${deal.quoteNumber} (ESTIMATE - NOT A TAX INVOICE)`,
      `Customer: ${deal.customer.name} · ${deal.customer.area}`,
      ``,
      lines + more,
      ``,
      `Estimated Total (incl. GST): *${formatINR(deal.grandTotal, 0)}*`,
      `Schedule: ${seller.workSchedule}`,
      `Terms: ${seller.paymentTerms}`,
      ``,
      `_Commercial BOQ estimate only — not a tax invoice. Verify HSN/GST with your CA._`,
    ].join('\n');
  }

  const paymentLines: string[] = [];
  if (payment.showQr) {
    paymentLines.push(`${payment.label}: ${formatINR(payment.qrAmount, 0)}`);
    paymentLines.push(`Demo UPI: ${seller.upiVpa}`);
  } else if (payment.receiptSummary) {
    paymentLines.push(payment.receiptSummary);
  } else {
    paymentLines.push(payment.label);
  }

  return [
    `*${seller.name}* (Prop: ${seller.proprietor})`,
    `Quotation ${deal.quoteNumber}`,
    `Customer: ${deal.customer.name} · ${deal.customer.area}`,
    ``,
    lines + more,
    ``,
    `Total (incl. GST): *${formatINR(deal.grandTotal, 0)}*`,
    ...paymentLines,
    `Work Schedule: ${seller.workSchedule}`,
    `Payment Terms: ${seller.paymentTerms}`,
    ``,
    `_Demo data — not a tax invoice. Verify HSN/GST with your CA._`,
    `_Please reply YES to accept or ask any questions._`,
  ].join('\n');
}

/** Build the OutboundQuotePayload from a Deal */
export function buildOutboundPayload(deal: Deal): OutboundQuotePayload {
  const summaryText = buildQuoteSummaryText(deal);
  const waLink = buildWaLink(deal.customer.phone, summaryText);
  const payment = getPaymentRequest(deal);

  const scopeItems = deal.evaluatedLines.map(
    (l) => `${l.name}${l.displayDashQty ? '' : ` ×${l.qty}`}`
  );
  const scope = scopeItems.slice(0, 3).join(', ') +
    (scopeItems.length > 3 ? ` + ${scopeItems.length - 3} more` : '');

  return {
    dealId: deal.id,
    customerName: deal.customer.name,
    scope,
    grandTotal: deal.grandTotal,
    advance40: deal.advance40,
    pdfDataUrl: deal.pdfDataUrl,
    upiUri: payment.showQr ? payment.upiUri : '',
    showQr: payment.showQr,
    qrAmount: payment.qrAmount,
    paymentLabel: payment.label,
    waLink,
    summaryText,
  };
}

// ─── Simulated Channel ──────────────────────────────────────────────────────

class SimulatedChannel implements ChannelAdapter {
  private listeners: CustomerReplyListener[] = [];
  private sent: OutboundQuotePayload[] = [];

  async sendQuote(payload: OutboundQuotePayload): Promise<void> {
    // Simulate network latency
    await new Promise((r) => setTimeout(r, 320));
    this.sent.push(payload);
  }

  onCustomerReply(listener: CustomerReplyListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  simulateReply(dealId: string, text: string): void {
    const reply: CustomerReplyPayload = {
      dealId,
      text,
      timestamp: new Date().toISOString(),
    };
    this.listeners.forEach((l) => l(reply));
  }

  getSent(): OutboundQuotePayload[] {
    return this.sent;
  }
}

// Singleton so the same instance is shared across the app
let _instance: SimulatedChannel | null = null;

export function getChannel(): ChannelAdapter & { simulateReply(dealId: string, text: string): void } {
  if (!_instance) _instance = new SimulatedChannel();
  return _instance;
}
