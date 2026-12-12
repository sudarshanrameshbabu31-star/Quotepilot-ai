'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  FileDown,
  FileText,
  MessageCircle,
  Plus,
  Trash2,
  RotateCcw,
  ShieldCheck,
  Lock,
  Mic,
  Calculator,
  Send,
} from 'lucide-react';
import { CATALOG, CATALOG_NOTICE, DEMO_COMPANY, TRADE_LABELS } from '@/data/catalog';
import {
  CustomerProfile,
  formatCustomerLabel,
  SEED_CUSTOMERS,
} from '@/data/customers';
import {
  formatINR,
  QuoteEvaluation,
  QuoteLineInput,
} from '@/lib/marginEngine';
import { generateQuotationPdf } from '@/lib/pdfGenerator';

interface QuoteWorkspaceProps {
  customer: CustomerProfile;
  onSelectCustomer: (customerId: string) => void;
  pendingUdhaar: number;
  lines: QuoteLineInput[];
  onUpdateLines: (lines: QuoteLineInput[]) => void;
  extraExpenses: number;
  onUpdateExtraExpenses: (amount: number) => void;
  taxInclusive: boolean;
  onToggleTaxInclusive: (inclusive: boolean) => void;
  discountPct: number | null;
  discountAmount: number | null;
  onUpdateDiscount: (opts: { pct: number | null; amount: number | null }) => void;
  finalTotal: number | null;
  onClearFinalTotal: () => void;
  onSetFinalTotal: (amount: number) => void;
  evaluation: QuoteEvaluation;
  quoteNumber: string;
  isPreview?: boolean;
  onGenerateQuote?: () => void;
  onQrDataUrl?: (dataUrl: string) => void;
  onQuoteSaved: (channel: 'pdf' | 'whatsapp') => void;
  onLoadQuickDemo?: () => void;
}

export default function QuoteWorkspace({
  customer,
  onSelectCustomer,
  pendingUdhaar,
  lines,
  onUpdateLines,
  extraExpenses,
  onUpdateExtraExpenses,
  taxInclusive,
  onToggleTaxInclusive,
  discountPct,
  discountAmount,
  onUpdateDiscount,
  finalTotal,
  onClearFinalTotal,
  onSetFinalTotal,
  evaluation,
  quoteNumber,
  isPreview = false,
  onGenerateQuote,
  onQrDataUrl,
  onQuoteSaved,
  onLoadQuickDemo,
}: QuoteWorkspaceProps) {
  const [selectedSku, setSelectedSku] = useState(CATALOG[0].sku);
  const [finalPriceDraft, setFinalPriceDraft] = useState('');
  const [discountDraft, setDiscountDraft] = useState('');
  const [discountMode, setDiscountMode] = useState<'pct' | 'amt'>('pct');
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (evaluation.lines.length === 0 || evaluation.advance40 <= 0) {
      setQrDataUrl('');
      onQrDataUrl?.('');
      return;
    }
    QRCode.toDataURL(evaluation.upiUri, { width: 140, margin: 1 })
      .then((url) => {
        if (active) {
          setQrDataUrl(url);
          onQrDataUrl?.(url);
        }
      })
      .catch(() => {
        if (active) {
          setQrDataUrl('');
          onQrDataUrl?.('');
        }
      });
    return () => {
      active = false;
    };
  }, [evaluation.upiUri, evaluation.lines.length, evaluation.advance40, onQrDataUrl]);

  const handleAddCatalogItem = () => {
    const item = CATALOG.find((c) => c.sku === selectedSku);
    if (!item) return;
    onUpdateLines([
      ...lines,
      {
        id: `ln-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sku: item.sku,
        name: item.name,
        qty: 1,
        unit: item.unit,
        materialCost: item.materialCost,
        labourCost: item.labourCost,
        otherCost: 0,
        sellPrice: item.sellPrice,
      },
    ]);
  };

  const updateLineField = (
    id: string,
    field: 'qty' | 'materialCost' | 'labourCost' | 'otherCost' | 'sellPrice',
    raw: string
  ) => {
    onUpdateLines(
      lines.map((l) => {
        if (l.id !== id) return l;
        if (field === 'materialCost' && raw.trim() === '') {
          return { ...l, materialCost: null };
        }
        const parsed = parseFloat(raw);
        if (!Number.isFinite(parsed) || parsed < 0) return l;
        return {
          ...l,
          [field]: field === 'qty' ? Math.max(1, Math.round(parsed)) : parsed,
        };
      })
    );
  };

  const removeLine = (id: string) => {
    onUpdateLines(lines.filter((l) => l.id !== id));
  };

  const buildWhatsAppLink = () => {
    const summaryLines = evaluation.lines.map(
      (l) =>
        `• ${l.name} (${l.displayDashQty ? '-' : `${l.qty} ${l.unit}`}) = Rs.${l.lineTotal.toLocaleString('en-IN')}`
    );
    const taxText = evaluation.isIntraState
      ? `CGST: Rs.${evaluation.cgst.toFixed(2)} | SGST: Rs.${evaluation.sgst.toFixed(2)}`
      : `IGST: Rs.${evaluation.igst.toFixed(2)}`;

    const msg = [
      `Namaste ${customer.name},`,
      `Quotation ${quoteNumber} from ${DEMO_COMPANY.name} (Prop: ${DEMO_COMPANY.proprietor}) [Demo]:`,
      ...summaryLines,
      `Taxable: Rs.${evaluation.taxableTotal.toFixed(2)}`,
      taxText,
      ...(Math.abs(evaluation.roundOff) > 0
        ? [`Round-off: Rs.${evaluation.roundOff.toFixed(2)}`]
        : []),
      `Grand Total: Rs.${evaluation.grandTotal.toFixed(2)}`,
      `40% Advance (UPI ${DEMO_COMPANY.upiVpa}): Rs.${evaluation.advance40}`,
      `Work Schedule: ${DEMO_COMPANY.workSchedule}`,
      `Payment Terms: ${DEMO_COMPANY.paymentTerms}`,
      `Note: Commercial quote only, not a tax invoice.`,
    ].join('\n');

    const phone = (customer.phone ?? '').replace(/\D/g, '');
    const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
    return `${base}?text=${encodeURIComponent(msg)}`;
  };

  const numericCellInputClass =
    'rounded-md border border-slate-200/90 bg-white/80 px-2 py-1 text-right text-xs tabular-nums text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none';

  return (
    <div className="space-y-4">
      {/* Customer & Smart GST Profile Strip */}
      <section className="glass-panel rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/70">
          <div>
            <h3 className="text-[14px] font-bold text-slate-900">
              Customer &amp; Smart GST
            </h3>
            <p className="text-[11px] text-slate-500">
              Demo rules. Real place-of-supply rules vary.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Compact GST Included / Excluded toggle */}
            <div
              role="group"
              aria-label="GST pricing mode"
              className="inline-flex rounded-lg border border-white/90 bg-white/75 p-0.5 text-[11px] font-semibold"
            >
              <button
                type="button"
                onClick={() => onToggleTaxInclusive(true)}
                className={`rounded-md px-2.5 py-1 transition ${
                  taxInclusive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                GST Included
              </button>
              <button
                type="button"
                onClick={() => onToggleTaxInclusive(false)}
                className={`rounded-md px-2.5 py-1 transition ${
                  !taxInclusive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                GST Excluded
              </button>
            </div>
            <select
              aria-label="Select customer"
              value={customer.id}
              onChange={(e) => onSelectCustomer(e.target.value)}
              className="rounded-lg border border-white/90 bg-white/75 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {SEED_CUSTOMERS.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatCustomerLabel(c)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
          <div className="glass-sub rounded-xl px-3 py-2.5">
            <div className="text-[11px] text-slate-500">Selected Customer</div>
            <div className="mt-0.5 font-semibold text-slate-900">
              {formatCustomerLabel(customer)}
            </div>
            {customer.gstin && (
              <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                GSTIN: {customer.gstin}
              </div>
            )}
          </div>

          <div className="glass-sub rounded-xl px-3 py-2.5">
            <div className="text-[11px] text-slate-500">Customer Dues</div>
            <div
              className={`mt-0.5 text-base font-bold tabular-nums ${
                pendingUdhaar > 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {formatINR(pendingUdhaar, 0)}
            </div>
          </div>

          <div className="glass-sub rounded-xl px-3 py-2.5">
            <div className="text-[11px] text-slate-500">Place of Supply Rule</div>
            <div className="mt-1 inline-flex items-center gap-1 rounded-md border border-blue-200/80 bg-blue-50/85 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              {evaluation.gstRuleBadge}
            </div>
          </div>
        </div>
      </section>

      {/* Job Costing & Quotation Sheet */}
      <section className="glass-panel rounded-2xl border-t-[3px] border-t-blue-600 overflow-hidden">
        <div className="glass-header-bar flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[14px] font-bold text-slate-900">
                Job Costing &amp; Quotation Table
              </h3>
              <span className="rounded-md bg-white/80 border border-white px-2 py-0.5 text-[11px] font-bold text-slate-800 tabular-nums">
                {quoteNumber}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {CATALOG_NOTICE} · Every cell is editable by tap or voice.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <select
              aria-label="Add item from catalog"
              value={selectedSku}
              onChange={(e) => setSelectedSku(e.target.value)}
              className="max-w-[230px] rounded-lg border border-white/90 bg-white/80 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {CATALOG.map((item) => (
                <option key={item.sku} value={item.sku}>
                  [{TRADE_LABELS[item.trade]}] {item.name} (₹{item.sellPrice})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddCatalogItem}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </div>

        <div className="p-4">
          {finalTotal !== null && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/75 px-3.5 py-2 text-xs text-blue-950">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-blue-600" />
                Final deal price locked at{' '}
                <strong className="tabular-nums">{formatINR(finalTotal, 2)}</strong> (discount
                spread proportionally across lines).
              </span>
              <button
                type="button"
                onClick={onClearFinalTotal}
                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-white"
              >
                <RotateCcw className="h-3 w-3" />
                Clear final price
              </button>
            </div>
          )}

          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[660px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 pr-2"># · Item</th>
                  <th className="py-2 px-1 text-right">Qty</th>
                  <th className="py-2 px-1">Unit</th>
                  <th className="py-2 px-1 text-right">Material</th>
                  <th className="py-2 px-1 text-right">Labour</th>
                  <th className="py-2 px-1 text-right">Travel</th>
                  <th className="py-2 px-1 text-right">Sell Price</th>
                  <th className="py-2 px-1 text-right">GST%</th>
                  <th className="py-2 px-1">HSN</th>
                  <th className="py-2 px-1 text-right">Profit</th>
                  <th className="py-2 pl-1"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50">
                {evaluation.lines.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-6">
                      <div className="glass-sub rounded-xl border-dashed border-slate-300/80 p-5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-left">
                          <div className="flex items-start gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 border border-blue-200/70">
                              <Mic className="h-3.5 w-3.5" />
                            </span>
                            <div>
                              <div className="text-xs font-bold text-slate-900">1. Speak or pick a trade</div>
                              <p className="mt-0.5 text-[11px] text-slate-600">
                                English, Tamil, or Hindi auto-detected in real time.
                              </p>
                            </div>
                          </div>
                          <div className="flex items-start gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 border border-blue-200/70">
                              <Calculator className="h-3.5 w-3.5" />
                            </span>
                            <div>
                              <div className="text-xs font-bold text-slate-900">2. Guard your margin</div>
                              <p className="mt-0.5 text-[11px] text-slate-600">
                                Deterministic GST split + cost-floor counter-offer.
                              </p>
                            </div>
                          </div>
                          <div className="flex items-start gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 border border-blue-200/70">
                              <Send className="h-3.5 w-3.5" />
                            </span>
                            <div>
                              <div className="text-xs font-bold text-slate-900">3. Send PDF &amp; UPI QR</div>
                              <p className="mt-0.5 text-[11px] text-slate-600">
                                Lock preview, collect 40% advance, and track variations.
                              </p>
                            </div>
                          </div>
                        </div>
                        {onLoadQuickDemo && (
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                            <span className="text-[11px] text-slate-600">
                              Or tap &ldquo;Add&rdquo; above to build line-by-line manually.
                            </span>
                            <button
                              type="button"
                              onClick={onLoadQuickDemo}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Load Sample 3kW Solar Quote
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  evaluation.lines.map((line) => (
                    <tr key={line.id} className="align-top transition-colors hover:bg-white/45">
                      <td className="py-2.5 pr-2">
                        <div className="font-semibold text-slate-900">
                          {line.rowNumber}. {line.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{line.sku}</span>
                          {line.isTypicalTemplate && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              typical, edit
                            </span>
                          )}
                        </div>
                        {line.includedItemsText && (
                          <div className="mt-1 text-[11px] text-slate-700">
                            <span className="font-semibold">Includes:</span> {line.includedItemsText}
                          </div>
                        )}
                        {line.extraChargesNote && (
                          <div className="mt-0.5 text-[10px] font-medium text-amber-800">
                            Note: {line.extraChargesNote}
                          </div>
                        )}
                        {line.solarSplit && (
                          <div className="mt-1.5 rounded-md border border-sky-200/80 bg-sky-50/80 px-2 py-1 text-[10px] text-sky-900 tabular-nums">
                            Turnkey GST split: 70% goods ({formatINR(line.solarSplit.goodsTaxable, 0)} @ 5% ={' '}
                            {formatINR(line.solarSplit.goodsGst5, 0)}) + 30% service (
                            {formatINR(line.solarSplit.serviceTaxable, 0)} @ 18% ={' '}
                            {formatINR(line.solarSplit.serviceGst18, 0)})
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-1 text-right">
                        {line.displayDashQty ? (
                          <span className="inline-block w-12 py-1 text-right font-semibold text-slate-500">
                            -
                          </span>
                        ) : (
                          <input
                            type="number"
                            min={1}
                            aria-label={`Row ${line.rowNumber} qty`}
                            value={line.qty}
                            onChange={(e) => updateLineField(line.id, 'qty', e.target.value)}
                            className={`w-12 ${numericCellInputClass}`}
                          />
                        )}
                      </td>
                      <td className="py-2.5 px-1 text-slate-600">{line.unit}</td>
                      <td className="py-2.5 px-1 text-right">
                        <input
                          type="number"
                          min={0}
                          placeholder="missing"
                          aria-label={`Row ${line.rowNumber} material cost`}
                          value={line.materialCost === null ? '' : line.materialCost}
                          onChange={(e) =>
                            updateLineField(line.id, 'materialCost', e.target.value)
                          }
                          className={`w-[74px] rounded-md border px-1.5 py-1 text-right text-xs tabular-nums focus:border-blue-500 focus:outline-none ${
                            line.materialCost === null
                              ? 'border-rose-400 bg-rose-50 text-rose-800'
                              : 'border-slate-200/90 bg-white/80 text-slate-900'
                          }`}
                        />
                      </td>
                      <td className="py-2.5 px-1 text-right">
                        <input
                          type="number"
                          min={0}
                          aria-label={`Row ${line.rowNumber} labour cost`}
                          value={line.labourCost}
                          onChange={(e) =>
                            updateLineField(line.id, 'labourCost', e.target.value)
                          }
                          className={`w-14 ${numericCellInputClass}`}
                        />
                      </td>
                      <td className="py-2.5 px-1 text-right">
                        <input
                          type="number"
                          min={0}
                          aria-label={`Row ${line.rowNumber} travel/other cost`}
                          value={line.otherCost}
                          onChange={(e) =>
                            updateLineField(line.id, 'otherCost', e.target.value)
                          }
                          className={`w-14 ${numericCellInputClass}`}
                        />
                      </td>
                      <td className="py-2.5 px-1 text-right">
                        <input
                          type="number"
                          min={0}
                          aria-label={`Row ${line.rowNumber} selling price`}
                          value={line.sellPrice}
                          onChange={(e) =>
                            updateLineField(line.id, 'sellPrice', e.target.value)
                          }
                          className={`w-[78px] font-semibold ${numericCellInputClass}`}
                        />
                      </td>
                      <td className="py-2.5 px-1 text-right text-slate-600 tabular-nums">
                        {line.gstPct}%
                      </td>
                      <td className="py-2.5 px-1 text-slate-600 tabular-nums">
                        {line.hsn}
                      </td>
                      <td
                        className={`py-2.5 px-1 text-right font-bold tabular-nums ${
                          !line.costCounted
                            ? 'text-slate-400'
                            : line.lineProfit >= 0
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {line.costCounted ? formatINR(line.lineProfit, 0) : 'Add cost'}
                      </td>
                      <td className="py-2.5 pl-1 text-right">
                        <button
                          type="button"
                          aria-label={`Remove row ${line.rowNumber}`}
                          onClick={() => removeLine(line.id)}
                          className="rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {evaluation.lines.length > 0 && (
            <div className="mt-4 space-y-4 border-t border-white/70 pt-4">
              <div className="glass-sub flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <label htmlFor="extra-expense" className="font-semibold text-slate-900">
                    Deal Travel / Site Expense (₹)
                  </label>
                  <input
                    id="extra-expense"
                    type="number"
                    min={0}
                    value={extraExpenses}
                    onChange={(e) =>
                      onUpdateExtraExpenses(Math.max(0, parseFloat(e.target.value) || 0))
                    }
                    className="w-24 rounded-md border border-slate-200/90 bg-white/85 px-2.5 py-1 text-right tabular-nums focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex rounded-md border border-slate-200/90 bg-white/85 p-0.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setDiscountMode('pct')}
                      className={`rounded px-1.5 py-0.5 ${
                        discountMode === 'pct' ? 'bg-slate-900 text-white' : 'text-slate-600'
                      }`}
                    >
                      %
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountMode('amt')}
                      className={`rounded px-1.5 py-0.5 ${
                        discountMode === 'amt' ? 'bg-slate-900 text-white' : 'text-slate-600'
                      }`}
                    >
                      ₹
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    placeholder={discountMode === 'pct' ? 'Discount %' : 'Discount ₹'}
                    value={discountDraft}
                    onChange={(e) => setDiscountDraft(e.target.value)}
                    className="w-28 rounded-md border border-slate-200/90 bg-white/85 px-2.5 py-1 text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = parseFloat(discountDraft);
                      if (Number.isFinite(val) && val > 0) {
                        onUpdateDiscount(
                          discountMode === 'pct'
                            ? { pct: val, amount: null }
                            : { pct: null, amount: val }
                        );
                        setDiscountDraft('');
                      }
                    }}
                    className="rounded-lg border border-slate-300 bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-white"
                  >
                    Apply Discount
                  </button>
                  {(discountPct || discountAmount) && (
                    <button
                      type="button"
                      onClick={() => onUpdateDiscount({ pct: null, amount: null })}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    placeholder="Final deal ₹ (incl. GST)"
                    value={finalPriceDraft}
                    onChange={(e) => setFinalPriceDraft(e.target.value)}
                    className="w-44 rounded-md border border-slate-200/90 bg-white/85 px-2.5 py-1 text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = parseFloat(finalPriceDraft);
                      if (Number.isFinite(val) && val > 0) {
                        onSetFinalTotal(val);
                        setFinalPriceDraft('');
                      }
                    }}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    Set Final Price
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                <div className="glass-sub flex items-center gap-3.5 rounded-xl p-3.5 md:col-span-6">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Demo 40% Advance UPI QR"
                      className="h-24 w-24 shrink-0 rounded-lg border border-white bg-white p-1.5 shadow-sm"
                    />
                  ) : (
                    <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white/80 text-[10px] text-slate-400">
                      QR
                    </div>
                  )}
                  <div className="space-y-1 text-xs">
                    <div className="text-sm font-bold text-slate-900 tabular-nums">
                      40% Advance: <span className="text-blue-700">{formatINR(evaluation.advance40, 0)}</span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Demo VPA:{' '}
                      <code className="rounded bg-white/90 border border-slate-200 px-1.5 py-0.5 text-slate-900">
                        {DEMO_COMPANY.upiVpa}
                      </code>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      <strong className="text-slate-900">Schedule:</strong>{' '}
                      {DEMO_COMPANY.workSchedule}
                    </p>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      <strong className="text-slate-900">Terms:</strong>{' '}
                      {DEMO_COMPANY.paymentTerms}
                    </p>
                  </div>
                </div>

                <div className="glass-sub flex flex-col justify-between gap-3 rounded-xl p-3.5 md:col-span-6">
                  <div className="space-y-1.5 text-xs tabular-nums">
                    {evaluation.discountAmountApplied > 0 && (
                      <div className="flex justify-between text-emerald-700 font-medium">
                        <span>Discount ({evaluation.discountPctApplied.toFixed(1)}%)</span>
                        <span>-₹{evaluation.discountAmountApplied.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-600">
                      <span>Taxable Value (Excl. GST)</span>
                      <span className="font-medium text-slate-900">
                        ₹{evaluation.taxableTotal.toFixed(2)}
                      </span>
                    </div>
                    {evaluation.isIntraState ? (
                      <>
                        <div className="flex justify-between text-slate-600">
                          <span>CGST (Demo)</span>
                          <span>₹{evaluation.cgst.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>SGST (Demo)</span>
                          <span>₹{evaluation.sgst.toFixed(2)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between text-slate-600">
                        <span>IGST (Demo)</span>
                        <span>₹{evaluation.igst.toFixed(2)}</span>
                      </div>
                    )}
                    {Math.abs(evaluation.roundOff) > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Round-off (to finalTotal)</span>
                        <span>₹{evaluation.roundOff.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between border-t border-slate-200/80 pt-2 text-slate-900">
                      <span className="text-xs font-bold">Grand Total (Incl. GST)</span>
                      <span className="text-base font-extrabold">
                        ₹{evaluation.grandTotal.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {onGenerateQuote && !isPreview && evaluation.lines.length > 0 && (
                      <button
                        type="button"
                        onClick={onGenerateQuote}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-700"
                      >
                        <FileText className="h-4 w-4" />
                        Generate Quote
                      </button>
                    )}
                    {isPreview && (
                      <div className="w-full rounded-lg border border-blue-200 bg-blue-50/90 px-3 py-2 text-xs font-semibold text-blue-900">
                        Preview ready — open the Deal &amp; WhatsApp tab to Confirm &amp; Send
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        generateQuotationPdf({
                          quoteNumber,
                          customer,
                          evaluation,
                          qrDataUrl: qrDataUrl || undefined,
                        });
                        onQuoteSaved('pdf');
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/90 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-900 transition hover:bg-white"
                    >
                      <FileDown className="h-4 w-4 text-blue-600" />
                      Download PDF
                    </button>
                    <a
                      href={buildWhatsAppLink()}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onQuoteSaved('whatsapp')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      <MessageCircle className="h-4 w-4 text-emerald-400" />
                      Share via wa.me
                    </a>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
