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
  DealStatus,
  DEAL_STATUS_COLOR,
  DEAL_STATUS_LABEL,
  DEAL_STATUS_ORDER,
  makeInvoiceNumber,
  computeBalanceDue,
  InvoiceVariation,
} from '@/lib/deal';
import { formatINR, QuoteEvaluation } from '@/lib/marginEngine';
import { generateInvoicePdf } from '@/lib/pdfGenerator';
import { CustomerProfile } from '@/data/customers';

interface DealLifecyclePanelProps {
  deal: Deal | null;
  evaluation: QuoteEvaluation;
  customer: CustomerProfile;
  quoteNumber: string;
  qrDataUrl: string;
  isPreview: boolean;
  onConfirmSend: () => Promise<void>;
  onRecordAdvance: (amount: number) => void;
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
                  ? 'border-[#C5E4E7] bg-[#E6F3F4]/60 text-[#084A52]'
                  : 'border-[#E2E8F0] bg-white text-[#8695A8]'
              }`}
            >
              {past && <Check className="h-3 w-3" />}
              {DEAL_STATUS_LABEL[s]}
            </span>
            {i < DEAL_STATUS_ORDER.length - 1 && (
              <span
                className={`h-px w-2.5 shrink-0 ${
                  past ? 'bg-[#0A5C66]' : 'bg-[#CBD5E1]'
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
  const [varDesc, setVarDesc] = useState('');
  const [varAmount, setVarAmount] = useState('');
  const [isSending, setIsSending] = useState(false);

  const status: DealStatus = deal?.status ?? 'DRAFT';
  const balanceDue = deal ? computeBalanceDue(deal) : 0;

  const handleConfirm = async () => {
    setIsSending(true);
    try {
      await onConfirmSend();
    } finally {
      setIsSending(false);
    }
  };

  const handleRecordPayment = () => {
    const amt = parseFloat(paymentInput.replace(/,/g, ''));
    if (!isNaN(amt) && amt > 0) {
      onRecordAdvance(amt);
      setPaymentInput('');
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
      customer,
      evaluation,
      advanceReceived: deal.advanceReceived,
      variationTotal: deal.variationTotal,
      balanceDue,
      variations: deal.variations.map((v) => ({
        description: v.description,
        amount: v.amount,
      })),
      qrDataUrl,
    });
  };

  return (
    <section className="glass-panel rounded-2xl overflow-hidden">
      {/* Header + Connected Stepper */}
      <div className="glass-header-bar space-y-2.5 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-[#0A5C66]" />
            <span className="text-[14px] font-bold text-[#0E1A2B]">Deal Lifecycle</span>
            <span className="rounded-md bg-[#E8EDF3] px-2 py-0.5 text-[11px] font-bold text-[#0E1A2B] tabular-nums">
              {quoteNumber}
            </span>
          </div>
        </div>
        <StatusStrip status={status} />
      </div>

      <div className="p-4 space-y-3.5">
        {/* DRAFT: guidance only */}
        {status === 'DRAFT' && !isPreview && (
          <div className="rounded-xl border border-[#E6EAEF] bg-[#FAFBFD] px-4 py-3 text-xs text-[#4B5B70]">
            <p className="font-semibold text-[#0E1A2B] mb-1">In Draft</p>
            <p>
              Refine items by voice or table edits. When ready, click{' '}
              <strong className="text-[#0E1A2B]">Generate Quote</strong> in the Quote &amp; Job Costing tab.
            </p>
          </div>
        )}

        {/* PREVIEW: locked amounts + download + confirm */}
        {isPreview && (
          <div className="rounded-xl border-2 border-[#0A5C66] bg-[#E6F3F4]/55 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#0A5C66]" />
              <span className="text-sm font-bold text-[#04282D]">
                Preview — amounts locked
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-white/90 border border-[#C5E4E7] p-2.5">
                <p className="text-[#4B5B70]">Grand Total (GST incl.)</p>
                <p className="mt-0.5 text-lg font-extrabold text-[#0E1A2B] tabular-nums">
                  {formatINR(evaluation.grandTotal, 0)}
                </p>
              </div>
              <div className="rounded-lg bg-white/90 border border-[#C5E4E7] p-2.5">
                <p className="text-[#4B5B70]">40% Advance</p>
                <p className="mt-0.5 text-lg font-extrabold text-[#085A35] tabular-nums">
                  {formatINR(evaluation.advance40, 0)}
                </p>
              </div>
            </div>
            <div className="text-[11px] font-medium text-[#084A52] tabular-nums">
              {evaluation.isIntraState
                ? `CGST ${formatINR(evaluation.cgst, 0)} + SGST ${formatINR(evaluation.sgst, 0)}`
                : `IGST ${formatINR(evaluation.igst, 0)} (inter-state)`}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCE6] bg-white px-3 py-1.5 text-xs font-semibold text-[#0E1A2B] hover:bg-[#F3F5F8]"
              >
                <FileDown className="h-3.5 w-3.5 text-[#0A5C66]" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={isSending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A5C66] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#084A52] disabled:opacity-50"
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
            <p className="text-[11px] text-[#4B5B70]">
              Nothing is marked sent before you tap Confirm &amp; Send.
            </p>
          </div>
        )}

        {/* QUOTED / ACCEPTED */}
        {(status === 'QUOTED' || status === 'ACCEPTED') && (
          <div className="rounded-xl border border-[#DDE3EC] bg-[#FAFBFD] px-4 py-3 space-y-2">
            <p className="text-xs font-bold text-[#0E1A2B]">
              Quote sent to {customer.name} · {customer.area}
            </p>
            <p className="text-xs text-[#4B5B70] tabular-nums">
              Total: <strong className="text-[#0E1A2B]">{formatINR(deal?.grandTotal ?? 0, 0)}</strong>
              {' · '}
              40% Advance:{' '}
              <strong className="text-[#085A35]">{formatINR(deal?.advance40 ?? 0, 0)}</strong>
            </p>
            <button
              type="button"
              onClick={onOpenWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D7A49] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#085A35]"
            >
              <Share2 className="h-3.5 w-3.5" />
              Open in WhatsApp
            </button>
            <p className="text-[11px] text-[#708096]">
              WhatsApp opens with the message ready. You tap Send.
            </p>
          </div>
        )}

        {/* JOB Card */}
        {(status === 'JOB' || status === 'INVOICED' || status === 'PAID') && (
          <div className="rounded-xl border border-[#C5E4E7] bg-[#E6F3F4]/55 px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-[#0A5C66]" />
                <span className="text-xs font-bold text-[#04282D]">Job Card</span>
              </div>
              <span className="text-xs font-bold text-[#0E1A2B] tabular-nums">
                Locked {formatINR(deal?.grandTotal ?? 0, 0)}
              </span>
            </div>
            <p className="text-xs text-[#4B5B70]">
              <strong className="text-[#0E1A2B]">Customer:</strong> {customer.name} ·{' '}
              {customer.area} · {customer.project}
            </p>
            {status === 'JOB' && (
              <button
                type="button"
                onClick={onCreateInvoice}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A5C66] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#084A52]"
              >
                <FileText className="h-3.5 w-3.5" />
                Create Invoice
              </button>
            )}
          </div>
        )}

        {/* INVOICED / PAID */}
        {(status === 'INVOICED' || status === 'PAID') && deal && (
          <div className="space-y-3">
            {status === 'INVOICED' && (
              <div className="rounded-xl border border-[#DDE3EC] bg-[#FAFBFD] px-3.5 py-3 space-y-2">
                <p className="text-xs font-semibold text-[#0E1A2B]">
                  Add Variation (voice: &ldquo;add 1 MCB&rdquo;)
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={varDesc}
                    onChange={(e) => setVarDesc(e.target.value)}
                    placeholder="Description…"
                    className="flex-1 min-w-[140px] rounded-lg border border-[#D4DCE6] bg-white px-2.5 py-1.5 text-xs focus:border-[#0A5C66] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={varAmount}
                    onChange={(e) => setVarAmount(e.target.value)}
                    placeholder="₹ amt (neg to remove)"
                    className="w-32 rounded-lg border border-[#D4DCE6] bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-[#0A5C66] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Add variation"
                    onClick={handleAddVariation}
                    className="rounded-lg bg-[#0A5C66] px-3 py-1.5 text-white hover:bg-[#084A52]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                {deal.variations.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {deal.variations.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between text-xs text-[#4B5B70]"
                      >
                        <span>{v.description}</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            v.amount >= 0 ? 'text-[#084A52]' : 'text-[#C62828]'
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

            {/* Balance due summary */}
            <div className="rounded-xl border border-[#F2DCBA] bg-[#FEF4E4]/65 px-4 py-3 space-y-1.5 tabular-nums">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#4B5B70]">Base Total</span>
                <span className="font-semibold text-[#0E1A2B]">
                  {formatINR(deal.grandTotal, 0)}
                </span>
              </div>
              {deal.variationTotal !== 0 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#4B5B70]">Variations</span>
                  <span
                    className={`font-semibold ${
                      deal.variationTotal >= 0 ? 'text-[#084A52]' : 'text-[#C62828]'
                    }`}
                  >
                    {deal.variationTotal >= 0 ? '+' : ''}
                    {formatINR(deal.variationTotal, 0)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#4B5B70]">Advance Received</span>
                <span className="font-semibold text-[#085A35]">
                  - {formatINR(deal.advanceReceived, 0)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#F2DCBA] pt-2 mt-1 text-sm font-bold">
                <span className="text-[#7C4000]">Balance Due</span>
                <span className={balanceDue <= 0 ? 'text-[#085A35]' : 'text-[#7C4000]'}>
                  {formatINR(Math.max(0, balanceDue), 0)}
                </span>
              </div>
            </div>

            {status === 'INVOICED' && (
              <div className="rounded-xl border border-[#DDE3EC] bg-[#FAFBFD] px-3.5 py-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-xs font-semibold text-[#0E1A2B]">Record Payment</p>
                  <p className="text-[11px] font-medium text-[#8A4D00]">
                    Payment is not auto-confirmed in this MVP.
                  </p>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <IndianRupee className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#708096]" />
                    <input
                      type="text"
                      value={paymentInput}
                      onChange={(e) => setPaymentInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleRecordPayment()}
                      placeholder="Amount received…"
                      className="w-full rounded-lg border border-[#D4DCE6] bg-white pl-7 pr-3 py-1.5 text-xs tabular-nums focus:border-[#0D7A49] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleRecordPayment}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0D7A49] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#085A35]"
                  >
                    <Minus className="h-3 w-3" /> Record
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[deal.advance40, Math.round(balanceDue / 2), balanceDue]
                    .filter((a) => a > 0)
                    .map((amt, idx) => (
                      <button
                        key={`${amt}-${idx}`}
                        type="button"
                        onClick={() => setPaymentInput(String(amt))}
                        className="rounded-full border border-[#D4DCE6] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#0E1A2B] tabular-nums hover:bg-[#E8EDF3]"
                      >
                        {formatINR(amt, 0)}
                      </button>
                    ))}
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleInvoiceDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCE6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0E1A2B] hover:bg-[#F3F5F8]"
              >
                <FileDown className="h-3.5 w-3.5 text-[#0A5C66]" />
                Download Invoice PDF
              </button>
            </div>
          </div>
        )}

        {status === 'PAID' && (
          <div className="rounded-xl border border-[#B4DFC9] bg-[#E8F7F0] px-4 py-3 text-xs font-bold text-[#085A35] tabular-nums">
            ✓ Fully paid. Balance due: {formatINR(0, 0)}
          </div>
        )}
      </div>
    </section>
  );
}
