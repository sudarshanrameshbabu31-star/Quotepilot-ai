'use client';

/**
 * DealLifecyclePanel.tsx
 *
 * Shows the sequential deal pipeline strip, PREVIEW state (locked amounts + Download),
 * Confirm & Send button, Job card, Invoice (with variations), advance/payment recording,
 * and balance due.
 *
 * Flow: DRAFT → (Generate Quote) → PREVIEW → (Confirm) → QUOTED → customer reply → ACCEPTED/JOB → (Create Invoice) → INVOICED → (record full payment) → PAID
 */

import React, { useState } from 'react';
import {
  Check,
  FileDown,
  Share2,
  Briefcase,
  FileText,
  Plus,
  Minus,
  IndianRupee,
  Lock,
} from 'lucide-react';
import {
  Deal,
  DealPaymentKind,
  DealStatus,
  DEAL_STATUS_COLOR,
  DEAL_STATUS_LABEL,
  DEAL_STATUS_ORDER,
  makeInvoiceNumber,
  computeBalanceDue,
  getAmountPaid,
  InvoiceVariation,
} from '@/lib/deal';
import { formatINR, QuoteEvaluation, round2 } from '@/lib/marginEngine';
import { getPaymentRequest } from '@/lib/paymentState';
import { generateInvoicePdf } from '@/lib/pdfGenerator';
import { CustomerProfile } from '@/data/customers';

const IS_DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

interface DealLifecyclePanelProps {
  deal: Deal | null;
  evaluation: QuoteEvaluation;
  customer: CustomerProfile;
  quoteNumber: string;
  qrDataUrl: string;
  isPreview: boolean;
  onConfirmSend: () => Promise<void>;
  onRecordAdvance: (amount: number, kind?: DealPaymentKind) => string | null;
  onCreateInvoice: () => void;
  onAddVariation: (v: Omit<InvoiceVariation, 'id' | 'createdAt'>) => void;
  onDownloadPdf: () => void;
  onOpenWhatsApp: () => void;
}

function StatusStrip({ status }: { status: DealStatus }) {
  const currentIdx = DEAL_STATUS_ORDER.indexOf(status);
  return (
    <div className="flex items-center gap-1 overflow-x-auto py-0.5">
      {DEAL_STATUS_ORDER.map((s, i) => {
        const active = s === status;
        const past = i < currentIdx;
        return (
          <React.Fragment key={s}>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap transition ${
                active
                  ? DEAL_STATUS_COLOR[s]
                  : past
                  ? 'border-blue-200 bg-blue-50/80 text-blue-800'
                  : 'border-white/80 bg-white/60 text-slate-400'
              }`}
            >
              {past && <Check className="h-3 w-3" />}
              {DEAL_STATUS_LABEL[s]}
            </span>
            {i < DEAL_STATUS_ORDER.length - 1 && (
              <span
                className={`h-px w-2.5 shrink-0 ${
                  past ? 'bg-blue-500' : 'bg-slate-300'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export default function DealLifecyclePanel({
  deal,
  evaluation,
  customer,
  quoteNumber,
  qrDataUrl,
  isPreview,
  onConfirmSend,
  onRecordAdvance,
  onCreateInvoice,
  onAddVariation,
  onDownloadPdf,
  onOpenWhatsApp,
}: DealLifecyclePanelProps) {
  const [paymentInput, setPaymentInput] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [varDesc, setVarDesc] = useState('');
  const [varAmount, setVarAmount] = useState('');
  const [isSending, setIsSending] = useState(false);

  const status: DealStatus = deal?.status ?? 'DRAFT';
  const balanceDue = deal ? computeBalanceDue(deal) : 0;
  const amountPaid = deal ? getAmountPaid(deal) : 0;
  const paymentReq = deal ? getPaymentRequest(deal) : null;
  const isB2B = (deal?.quoteMode ?? evaluation.quoteMode) === 'B2B_PROJECT';

  const handleConfirm = async () => {
    setIsSending(true);
    try {
      await onConfirmSend();
    } finally {
      setIsSending(false);
    }
  };

  const handleRecordPayment = (overrideAmt?: number, kind?: DealPaymentKind) => {
    const amt = overrideAmt ?? parseFloat(paymentInput.replace(/,/g, ''));
    if (!Number.isFinite(amt) || amt <= 0) {
      setPaymentError('Enter a valid positive amount.');
      return;
    }
    const err = onRecordAdvance(amt, kind);
    if (err) {
      setPaymentError(err);
    } else {
      setPaymentError(null);
      if (overrideAmt === undefined) setPaymentInput('');
    }
  };

  const handleAddVariation = () => {
    const amt = parseFloat(varAmount.replace(/,/g, ''));
    if (!varDesc.trim() || isNaN(amt)) return;
    onAddVariation({ description: varDesc.trim(), amount: amt });
    setVarDesc('');
    setVarAmount('');
  };

  const handleInvoiceDownload = () => {
    if (!deal) return;
    generateInvoicePdf({
      invoiceNumber: deal.invoiceNumber ?? makeInvoiceNumber(quoteNumber),
      status: deal.status,
      customer,
      evaluation,
      advanceReceived: amountPaid,
      variationTotal: deal.variationTotal,
      balanceDue,
      variations: deal.variations.map((v) => ({
        description: v.description,
        amount: v.amount,
      })),
      qrDataUrl: paymentReq?.showQr ? qrDataUrl : undefined,
      paymentRequest: paymentReq ?? undefined,
    });
  };

  return (
    <section className="glass-panel rounded-2xl overflow-hidden">
      <div className="glass-header-bar space-y-2.5 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-blue-600" />
            <span className="text-[14px] font-bold text-slate-900">Deal Lifecycle</span>
            <span className="rounded-md bg-white/80 border border-white px-2 py-0.5 text-[11px] font-bold text-slate-800 tabular-nums">
              {quoteNumber}
            </span>
          </div>
        </div>
        <StatusStrip status={status} />
      </div>

      <div className="p-4 space-y-3.5">
        {status === 'DRAFT' && !isPreview && (
          <div className="glass-sub rounded-xl px-4 py-3 text-xs text-slate-600">
            <p className="font-semibold text-slate-900 mb-1">In Draft</p>
            <p>
              Refine items by voice or table edits. When ready, click{' '}
              <strong className="text-slate-900">Generate Quote</strong> in the Quote &amp; Job Costing tab.
            </p>
          </div>
        )}

        {isPreview && (
          <div className="rounded-xl border-2 border-blue-500/80 bg-blue-50/70 backdrop-blur-md p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-blue-600" />
              <span className="text-sm font-bold text-slate-900">
                Preview — amounts locked
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="glass-sub rounded-lg p-2.5">
                <p className="text-slate-600">
                  {isB2B ? 'Estimated Total (GST incl.)' : 'Grand Total (GST incl.)'}
                </p>
                <p className="mt-0.5 text-lg font-extrabold text-slate-900 tabular-nums">
                  {formatINR(evaluation.grandTotal, 0)}
                </p>
              </div>
              {!isB2B && (
                <div className="glass-sub rounded-lg p-2.5">
                  <p className="text-slate-600">40% Advance</p>
                  <p className="mt-0.5 text-lg font-extrabold text-blue-700 tabular-nums">
                    {formatINR(evaluation.advance40, 0)}
                  </p>
                </div>
              )}
            </div>
            <div className="text-[11px] font-medium text-blue-800 tabular-nums">
              {evaluation.isIntraState
                ? `CGST ${formatINR(evaluation.cgst, 0)} + SGST ${formatINR(evaluation.sgst, 0)}`
                : `IGST ${formatINR(evaluation.igst, 0)} (inter-state)`}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/90 bg-white/85 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-white"
              >
                <FileDown className="h-3.5 w-3.5 text-blue-600" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={isSending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {isSending ? (
                  'Sending…'
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Confirm &amp; Send
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-600">
              Nothing is marked sent before you tap Confirm &amp; Send.
            </p>
          </div>
        )}

        {(status === 'QUOTED' || status === 'ACCEPTED') && deal && (
          <div className="glass-sub rounded-xl px-4 py-3 space-y-2">
            <p className="text-xs font-bold text-slate-900">
              {isB2B ? 'Estimate' : 'Quote'} sent to {customer.name} · {customer.area}
            </p>
            <p className="text-xs text-slate-600 tabular-nums">
              Total: <strong className="text-slate-900">{formatINR(deal.grandTotal, 0)}</strong>
              {!isB2B && paymentReq && (
                <>
                  {' · '}
                  <strong className="text-blue-700">
                    {paymentReq.showQr
                      ? `${paymentReq.label}: ${formatINR(paymentReq.qrAmount, 0)}`
                      : paymentReq.label}
                  </strong>
                </>
              )}
            </p>
            <button
              type="button"
              onClick={onOpenWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Share2 className="h-3.5 w-3.5 text-emerald-400" />
              Open in WhatsApp
            </button>
            <p className="text-[11px] text-slate-500">
              WhatsApp opens with the message ready. You tap Send.
            </p>
          </div>
        )}

        {(status === 'JOB' || status === 'INVOICED' || status === 'PAID') && (
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/65 backdrop-blur-md px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-blue-600" />
                <span className="text-xs font-bold text-slate-900">Job Card</span>
              </div>
              <span className="text-xs font-bold text-slate-900 tabular-nums">
                Locked {formatINR(deal?.grandTotal ?? 0, 0)}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              <strong className="text-slate-900">Customer:</strong> {customer.name} ·{' '}
              {customer.area} · {customer.project}
            </p>
            {status === 'JOB' && (
              <button
                type="button"
                onClick={onCreateInvoice}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
              >
                <FileText className="h-3.5 w-3.5" />
                Create Invoice
              </button>
            )}
          </div>
        )}

        {(status === 'INVOICED' || status === 'PAID') && deal && (
          <div className="space-y-3">
            {status === 'INVOICED' && (
              <div className="glass-sub rounded-xl px-3.5 py-3 space-y-2">
                <p className="text-xs font-semibold text-slate-900">
                  Add Variation (voice: &ldquo;add 1 MCB&rdquo;)
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={varDesc}
                    onChange={(e) => setVarDesc(e.target.value)}
                    placeholder="Description…"
                    className="flex-1 min-w-[140px] rounded-lg border border-slate-200/90 bg-white/85 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={varAmount}
                    onChange={(e) => setVarAmount(e.target.value)}
                    placeholder="₹ amt (neg to remove)"
                    className="w-32 rounded-lg border border-slate-200/90 bg-white/85 px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Add variation"
                    onClick={handleAddVariation}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                {deal.variations.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {deal.variations.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between text-xs text-slate-600"
                      >
                        <span>{v.description}</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            v.amount >= 0 ? 'text-blue-700' : 'text-rose-600'
                          }`}
                        >
                          {v.amount >= 0 ? '+' : ''}
                          {formatINR(v.amount, 0)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl border border-amber-200/80 bg-amber-50/75 px-4 py-3 space-y-1.5 tabular-nums">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Base Total</span>
                <span className="font-semibold text-slate-900">
                  {formatINR(deal.grandTotal, 0)}
                </span>
              </div>
              {deal.variationTotal !== 0 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Variations</span>
                  <span
                    className={`font-semibold ${
                      deal.variationTotal >= 0 ? 'text-blue-700' : 'text-rose-600'
                    }`}
                  >
                    {deal.variationTotal >= 0 ? '+' : ''}
                    {formatINR(deal.variationTotal, 0)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Amount Paid</span>
                <span className="font-semibold text-emerald-700">
                  - {formatINR(amountPaid, 0)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-amber-200 pt-2 mt-1 text-sm font-bold">
                <span className="text-amber-900">Balance Due</span>
                <span className={balanceDue <= 0 ? 'text-emerald-700' : 'text-amber-900'}>
                  {formatINR(Math.max(0, balanceDue), 0)}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleInvoiceDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/90 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-white"
              >
                <FileDown className="h-3.5 w-3.5 text-blue-600" />
                Download Invoice PDF
              </button>
            </div>
          </div>
        )}

        {deal &&
          status !== 'DRAFT' &&
          status !== 'PAID' &&
          balanceDue > 0.005 && (
            <div className="glass-sub rounded-xl px-3.5 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-xs font-semibold text-slate-900">Record payment</p>
                {paymentReq && (
                  <p className="text-[11px] font-medium text-blue-800">
                    {paymentReq.label}
                    {paymentReq.showQr ? ` (${formatINR(paymentReq.qrAmount, 0)})` : ''}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <IndianRupee className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={paymentInput}
                    onChange={(e) => {
                      setPaymentInput(e.target.value);
                      if (paymentError) setPaymentError(null);
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && handleRecordPayment()}
                    placeholder="Amount received (partial ok)…"
                    className="w-full rounded-lg border border-slate-200/90 bg-white/85 pl-7 pr-3 py-1.5 text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleRecordPayment(
                      undefined,
                      status === 'INVOICED' ? 'balance' : 'advance'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <Minus className="h-3 w-3" /> Record
                </button>
              </div>
              {paymentError && (
                <p className="text-[11px] font-semibold text-rose-700">{paymentError}</p>
              )}
              {IS_DEMO_MODE && !isB2B && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {amountPaid < deal.advance40 - 0.005 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleRecordPayment(
                          round2(deal.advance40 - amountPaid),
                          'advance'
                        )
                      }
                      className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                    >
                      Simulate advance paid (DEMO)
                    </button>
                  )}
                  {status === 'INVOICED' && balanceDue > 0.005 && (
                    <button
                      type="button"
                      onClick={() => handleRecordPayment(balanceDue, 'balance')}
                      className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      Simulate balance paid (DEMO)
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

        {status === 'PAID' && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-xs font-bold text-emerald-800 tabular-nums">
            ✓ {paymentReq?.receiptSummary ?? 'Paid in full'}. Balance due: {formatINR(0, 0)}
          </div>
        )}
      </div>
    </section>
  );
}
