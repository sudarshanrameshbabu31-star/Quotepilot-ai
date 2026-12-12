import { getSellerForMode } from '@/data/catalog';
import { computeBalanceDue, Deal, fromPaise, getAmountPaid, toPaise } from './deal';
import { formatINR } from './marginEngine';

export interface PaymentRequestState {
  showQr: boolean;
  qrAmount: number;
  label: string;
  upiUri: string;
  receiptSummary?: string;
}

function buildUpiUri(
  amount: number,
  note: string,
  vpa: string,
  payeeName: string
): string {
  if (!vpa) return '';
  const params = new URLSearchParams({
    pa: vpa,
    pn: payeeName,
    am: Math.max(0, amount).toFixed(2),
    cu: 'INR',
    tn: note,
  });
  return `upi://pay?${params.toString()}`;
}

/**
 * Pure single source of truth for UPI QR visibility, amount, and payment label
 * across App Preview, PDF, WhatsApp text, and Portal.
 * Uses integer paise arithmetic and takes `now` as an optional parameter (no Date.now/Math.random).
 */
export function getPaymentRequest(deal: Deal, _now?: string): PaymentRequestState {
  if (deal.quoteMode === 'B2B_PROJECT') {
    return {
      showQr: false,
      qrAmount: 0,
      label: 'Commercial estimate — no UPI payment',
      upiUri: '',
    };
  }

  if (deal.status === 'DRAFT') {
    return {
      showQr: false,
      qrAmount: 0,
      label: 'Draft quote',
      upiUri: '',
    };
  }

  const seller = getSellerForMode(deal.quoteMode);
  const amountPaid = getAmountPaid(deal);
  const balanceDue = computeBalanceDue(deal);
  const paidPaise = toPaise(amountPaid);
  const balanceDuePaise = toPaise(balanceDue);

  if (deal.status === 'PAID' || balanceDuePaise === 0) {
    return {
      showQr: false,
      qrAmount: 0,
      label: 'Paid in full',
      upiUri: '',
      receiptSummary: `Paid in full (${formatINR(amountPaid, 0)} received)`,
    };
  }

  if (deal.status === 'INVOICED') {
    return {
      showQr: true,
      qrAmount: balanceDue,
      label: 'Pay balance',
      upiUri: buildUpiUri(
        balanceDue,
        `Balance ${deal.invoiceNumber ?? deal.quoteNumber} - ${deal.customer.name}`,
        seller.upiVpa,
        seller.upiName
      ),
    };
  }

  // QUOTED, ACCEPTED, JOB
  const advanceTargetPaise = toPaise(deal.advance40);
  if (paidPaise < advanceTargetPaise) {
    const remainingAdvance = fromPaise(advanceTargetPaise - paidPaise);
    return {
      showQr: true,
      qrAmount: remainingAdvance,
      label: 'Pay advance',
      upiUri: buildUpiUri(
        remainingAdvance,
        `Advance ${deal.quoteNumber} - ${deal.customer.name}`,
        seller.upiVpa,
        seller.upiName
      ),
    };
  }

  return {
    showQr: false,
    qrAmount: 0,
    label: `Advance received ${formatINR(amountPaid, 0)}; balance ${formatINR(balanceDue, 0)} due on invoice`,
    upiUri: '',
  };
}
