'use client';

import React from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileDown,
  FileText,
  Mic,
  QrCode,
  Send,
  Smartphone,
} from 'lucide-react';
import { CustomerProfile, formatCustomerLabel } from '@/data/customers';
import { Deal } from '@/lib/deal';
import { formatINR, QuoteEvaluation } from '@/lib/marginEngine';
import { PaymentRequestState } from '@/lib/paymentState';
import Button from '@/components/ui/Button';

interface PdfExportStepProps {
  evaluation: QuoteEvaluation;
  customer: CustomerProfile;
  quoteNumber: string;
  deal: Deal | null;
  isPreview: boolean;
  qrDataUrl: string;
  paymentRequest?: PaymentRequestState;
  onDownloadPdf: () => void;
  onConfirmSend: () => Promise<void>;
  onCreateInvoice: () => void;
  onBackToDeal: () => void;
  onBackToQuote: () => void;
  onBackToSpeak: () => void;
}

export default function PdfExportStep({
  evaluation,
  customer,
  quoteNumber,
  deal,
  isPreview,
  qrDataUrl,
  paymentRequest,
  onDownloadPdf,
  onConfirmSend,
  onCreateInvoice,
  onBackToDeal,
  onBackToQuote,
  onBackToSpeak,
}: PdfExportStepProps) {
  if (evaluation.lines.length === 0) {
    return (
      <section className="glass-panel rounded-2xl p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_10px_24px_-6px_rgba(79,70,229,0.45)]">
          <FileDown className="h-5 w-5" />
        </div>
        <h2 className="text-base font-extrabold text-slate-900">
          No quote ready for PDF yet
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
          Speak or type your items in Step 1, or add line items in Step 2, then come here to download the PDF quote and payment QR.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Button variant="primary" onClick={onBackToSpeak}>
            <Mic className="h-4 w-4" />
            Go to User Speaks
          </Button>
          <Button variant="outline" onClick={onBackToQuote}>
            <FileText className="h-4 w-4" />
            Add Line Items
          </Button>
        </div>
      </section>
    );
  }

  const isB2B = evaluation.quoteMode === 'B2B_PROJECT';

  return (
    <section className="space-y-4">
      <div className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/75 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                Step 4 · PDF &amp; Payment
              </span>
              <span className="rounded-full border border-indigo-200/80 bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">
                {deal ? deal.status : 'READY'}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-extrabold tracking-tight text-slate-900">
              {isB2B ? 'Estimate' : 'Quotation'} {quoteNumber}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Customer: <span className="font-semibold text-slate-800">{formatCustomerLabel(customer)}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={onDownloadPdf}>
              <FileDown className="h-4 w-4" />
              Download PDF
            </Button>
            {deal && isPreview && (
              <Button variant="outline" onClick={() => void onConfirmSend()}>
                <Send className="h-4 w-4" />
                Confirm &amp; Send
              </Button>
            )}
            {deal && (deal.status === 'ACCEPTED' || deal.status === 'JOB') && (
              <Button variant="outline" onClick={onCreateInvoice}>
                <CheckCircle2 className="h-4 w-4" />
                Create Invoice
              </Button>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="glass-sub rounded-xl p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Line Items
                </div>
                <div className="mt-1 text-base font-extrabold text-slate-900 tabular-nums">
                  {evaluation.lines.length}
                </div>
              </div>
              <div className="glass-sub rounded-xl p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Taxable
                </div>
                <div className="mt-1 text-base font-extrabold text-slate-900 tabular-nums">
                  {formatINR(evaluation.taxableTotal, 0)}
                </div>
              </div>
              <div className="glass-sub rounded-xl p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  GST Total
                </div>
                <div className="mt-1 text-base font-extrabold text-slate-900 tabular-nums">
                  {formatINR(evaluation.totalGst, 0)}
                </div>
              </div>
              <div className="glass-sub rounded-xl border-indigo-200/80 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                  Grand Total
                </div>
                <div className="mt-1 text-base font-extrabold text-slate-900 tabular-nums">
                  {formatINR(evaluation.grandTotal, 0)}
                </div>
              </div>
            </div>

            <div className="glass-sub rounded-xl p-3.5">
              <div className="mb-2 text-xs font-bold text-slate-800">Included Line Items</div>
              <div className="divide-y divide-white/70 text-xs">
                {evaluation.lines.map((line) => (
                  <div
                    key={line.id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">{line.name}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {line.qty} {line.unit} × {formatINR(line.sellPrice, 0)} · GST {line.gstPct}%
                      </div>
                    </div>
                    <div className="shrink-0 font-bold text-slate-900 tabular-nums">
                      {formatINR(line.lineTotal, 0)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4">
            <div className="glass-sub flex h-full flex-col items-center justify-center rounded-2xl p-5 text-center">
              <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <QrCode className="h-4 w-4 text-indigo-600" />
                <span>UPI Payment QR</span>
              </div>
              {paymentRequest?.showQr && qrDataUrl ? (
                <>
                  <img
                    src={qrDataUrl}
                    alt="UPI payment QR code"
                    className="h-40 w-40 rounded-xl border border-white bg-white p-2 shadow-sm"
                  />
                  <p className="mt-2.5 text-xs font-bold text-slate-900 tabular-nums">
                    {paymentRequest.label}: {formatINR(paymentRequest.qrAmount, 0)}
                  </p>
                </>
              ) : (
                <p className="mt-2 max-w-[220px] text-xs text-slate-600">
                  {deal
                    ? `40% Advance due: ${formatINR(evaluation.advance40, 0)}. Open Deal & WhatsApp to adjust payment stage.`
                    : 'Generate a deal preview in Step 2/3 to attach a live UPI payment QR to the PDF.'}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/75 pt-4">
          <Button variant="outline" onClick={onBackToDeal}>
            <ArrowLeft className="h-4 w-4" />
            Back to Deal &amp; WhatsApp
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={onBackToQuote}>
              <FileText className="h-4 w-4" />
              Edit Line Items
            </Button>
            <Button variant="outline" onClick={onBackToSpeak}>
              <Smartphone className="h-4 w-4" />
              Back to Chat
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
