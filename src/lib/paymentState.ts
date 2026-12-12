import { getSellerForMode } from '@/data/catalog';
import { computeBalanceDue, Deal, getAmountPaid } from './deal';
import { buildUpiUri, formatINR, round2 } from './marginEngine';

export interface PaymentRequestState {
  showQr: boolean;
  qrAmount: number;
  label: string;
  upiUri: string;
  receiptSummary?: string;
}

/**
 * Single source of truth for UPI QR visibility, amount, and payment label
 * across App Preview, PDF, WhatsApp text, and Portal.
 */
export function getPaymentRequest(deal: Deal): PaymentRequestState {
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

  if (deal.status === 'PAID' || balanceDue <= 0.005) {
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
  const advanceTarget = round2(deal.advance40);
  if (amountPaid < advanceTarget - 0.005) {
    const remainingAdvance = round2(advanceTarget - amountPaid);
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
