'use client';

/**
 * DealLifecyclePanel.tsx
 *
 * Shows the status chip strip, PREVIEW state (locked amounts + Download),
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
import { formatINR } from '@/lib/marginEngine';
import { generateInvoicePdf } from '@/lib/pdfGenerator';
import { QuoteEvaluation } from '@/lib/marginEngine';
import { CustomerProfile } from '@/data/customers';

interface DealLifecyclePanelProps {
  deal: Deal | null;
  evaluation: QuoteEvaluation;
  customer: CustomerProfile;
  quoteNumber: string;
  qrDataUrl: string;
  isPreview: boolean;
  onConfirmSend: () => Promise<void>;    // locks amounts, moves to QUOTED
  onRecordAdvance: (amount: number) => void;
  onCreateInvoice: () => void;
  onAddVariation: (v: Omit<InvoiceVariation, 'id' | 'createdAt'>) => void;
  onDownloadPdf: () => void;
  onOpenWhatsApp: () => void;
}

function StatusStrip({ status }: { status: DealStatus }) {
  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-1">
      {DEAL_STATUS_ORDER.map((s, i) => {
        const active = s === status;
        const past = DEAL_STATUS_ORDER.indexOf(s) < DEAL_STATUS_ORDER.indexOf(status);
        return (
          <React.Fragment key={s}>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap transition ${
                active
                  ? DEAL_STATUS_COLOR[s]
                  : past
                  ? 'bg-slate-100 text-slate-500 border-slate-200'
                  : 'bg-white text-slate-400 border-slate-200'
              }`}
            >
              {past && <Check className="h-3 w-3 mr-0.5" />}
              {DEAL_STATUS_LABEL[s]}
            </span>
            {i < DEAL_STATUS_ORDER.length - 1 && (
              <span className="text-slate-300 text-xs">›</span>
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
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-indigo-600" />
          <span className="text-sm font-bold text-slate-800">Deal Lifecycle</span>
          <span className="text-xs text-slate-500 font-mono">{quoteNumber}</span>
        </div>
        <StatusStrip status={status} />
      </div>

      <div className="p-4 space-y-4">

        {/* DRAFT: guidance only */}
        {status === 'DRAFT' && !isPreview && (
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-600">
            <p className="font-semibold mb-1">In DRAFT</p>
            <p>Refine the quote by voice or table edits. When ready, click <strong>Generate Quote</strong> in the Quote table.</p>
          </div>
        )}

        {/* PREVIEW: locked amounts + download + confirm */}
        {isPreview && (
          <div className="rounded-xl border-2 border-indigo-300 bg-indigo-50 p-4 space-y-3">
            <div className="flex items-center gap-2 mb-1">
              <Lock className="h-4 w-4 text-indigo-600" />
              <span className="text-sm font-bold text-indigo-900">Preview — amounts locked</span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-500">Grand Total (GST incl.)</p>
                <p className="text-xl font-bold text-slate-900">{formatINR(evaluation.grandTotal, 0)}</p>
              </div>
              <div>
                <p className="text-slate-500">40% Advance</p>
                <p className="text-xl font-bold text-emerald-700">{formatINR(evaluation.advance40, 0)}</p>
              </div>
            </div>
            <div className="text-[10px] text-indigo-700">
              {evaluation.isIntraState
                ? `CGST ${formatINR(evaluation.cgst, 0)} + SGST ${formatINR(evaluation.sgst, 0)}`
                : `IGST ${formatINR(evaluation.igst, 0)} (inter-state)`}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={onDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileDown className="h-3.5 w-3.5" /> Download PDF
              </button>
              <button
                onClick={handleConfirm}
                disabled={isSending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {isSending ? (
                  'Sending…'
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" /> Confirm &amp; Send
                  </>
                )}
              </button>
            </div>
            <p className="text-[10px] text-slate-500">
              Nothing is marked sent before you tap Confirm &amp; Send.
            </p>
          </div>
        )}

        {/* QUOTED / ACCEPTED: open WhatsApp button */}
        {(status === 'QUOTED' || status === 'ACCEPTED') && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Quote sent to {customer.name} &middot; {customer.area}
            </p>
            <p className="text-[11px] text-slate-500">
              Total: <strong>{formatINR(deal?.grandTotal ?? 0, 0)}</strong> &nbsp;|&nbsp;
              40% Advance: <strong>{formatINR(deal?.advance40 ?? 0, 0)}</strong>
            </p>
            <button
              onClick={onOpenWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Share2 className="h-3.5 w-3.5" />
              Open in WhatsApp
            </button>
            <p className="text-[10px] text-slate-500 italic">
              WhatsApp opens with the message ready. You tap Send.
            </p>
          </div>
        )}

        {/* JOB card */}
        {(status === 'JOB' || status === 'INVOICED' || status === 'PAID') && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 space-y-2">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-indigo-600" />
              <span className="text-xs font-bold text-indigo-900">Job Card</span>
            </div>
            <p className="text-xs text-slate-700">
              <strong>Customer:</strong> {customer.name} · {customer.area} · {customer.project}
            </p>
            <p className="text-xs text-slate-700">
              <strong>Locked Total:</strong> {formatINR(deal?.grandTotal ?? 0, 0)}
            </p>
            {status === 'JOB' && (
              <button
                onClick={onCreateInvoice}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
              >
                <FileText className="h-3.5 w-3.5" />
                Create Invoice
              </button>
            )}
          </div>
        )}

        {/* INVOICED: variations + advance recording + balance due */}
        {(status === 'INVOICED' || status === 'PAID') && deal && (
          <div className="space-y-3">
            {/* Variation input */}
            {status === 'INVOICED' && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 space-y-2">
                <p className="text-xs font-semibold text-slate-700">Add Variation (voice: &ldquo;add 1 MCB&rdquo;)</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={varDesc}
                    onChange={(e) => setVarDesc(e.target.value)}
                    placeholder="Description…"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                  <input
                    type="text"
                    value={varAmount}
                    onChange={(e) => setVarAmount(e.target.value)}
                    placeholder="₹ amt (neg to remove)"
                    className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                  <button
                    onClick={handleAddVariation}
                    className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-white hover:bg-indigo-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                {deal.variations.length > 0 && (
                  <div className="space-y-1">
                    {deal.variations.map((v) => (
                      <div key={v.id} className="flex items-center justify-between text-[11px] text-slate-700">
                        <span>{v.description}</span>
                        <span className={v.amount >= 0 ? 'text-indigo-700' : 'text-rose-600'}>
                          {v.amount >= 0 ? '+' : ''}{formatINR(v.amount, 0)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Balance due summary */}
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Base Total</span>
                <span className="font-semibold">{formatINR(deal.grandTotal, 0)}</span>
              </div>
              {deal.variationTotal !== 0 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Variations</span>
                  <span className={`font-semibold ${deal.variationTotal >= 0 ? 'text-indigo-700' : 'text-rose-600'}`}>
                    {deal.variationTotal >= 0 ? '+' : ''}{formatINR(deal.variationTotal, 0)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Advance Received</span>
                <span className="font-semibold text-emerald-700">- {formatINR(deal.advanceReceived, 0)}</span>
              </div>
              <div className="flex items-center justify-between text-sm font-bold border-t border-amber-200 pt-2 mt-1">
                <span className="text-amber-900">Balance Due</span>
                <span className={balanceDue <= 0 ? 'text-emerald-700' : 'text-amber-900'}>
                  {formatINR(Math.max(0, balanceDue), 0)}
                </span>
              </div>
            </div>

            {/* Record payment */}
            {status === 'INVOICED' && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Record Payment
                </p>
                <p className="text-[10px] text-amber-600 font-medium">
                  Payment is not auto-confirmed in this MVP.
                </p>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <IndianRupee className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={paymentInput}
                      onChange={(e) => setPaymentInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleRecordPayment()}
                      placeholder="Amount received…"
                      className="w-full rounded-lg border border-slate-300 bg-white pl-7 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                  </div>
                  <button
                    onClick={handleRecordPayment}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Minus className="h-3 w-3" /> Record
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[deal.advance40, Math.round(balanceDue / 2), balanceDue].filter(a => a > 0).map((amt) => (
                    <button
                      key={amt}
                      onClick={() => setPaymentInput(String(amt))}
                      className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] text-slate-700 hover:bg-slate-300"
                    >
                      {formatINR(amt, 0)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Invoice PDF */}
            <div className="flex gap-2">
              <button
                onClick={handleInvoiceDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileDown className="h-3.5 w-3.5" />
                Download Invoice PDF
              </button>
            </div>
          </div>
        )}

        {/* PAID state */}
        {status === 'PAID' && (
          <div className="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-xs text-green-800 font-semibold">
            ✓ Fully paid. Balance due: {formatINR(0, 0)}
          </div>
        )}
      </div>
    </div>
  );
}
