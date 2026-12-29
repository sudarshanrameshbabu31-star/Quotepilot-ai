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
  UserPlus,
} from 'lucide-react';
import {
  CATALOG_NOTICE,
  findCatalogItem,
  getDropdownCatalogForMode,
  getSellerForMode,
  QuoteMode,
  TRADE_LABELS,
} from '@/data/catalog';
import {
  CustomerProfile,
  formatCustomerLabel,
  getCustomersForMode,
} from '@/data/customers';
import {
  formatINR,
  QuoteEvaluation,
  QuoteLineInput,
} from '@/lib/marginEngine';
import { PaymentRequestState } from '@/lib/paymentState';
import { getUpsellSuggestions } from '@/lib/upsell';
import { generateQuotationPdf } from '@/lib/pdfGenerator';

export interface ClonedPriceDiff {
  sku: string;
  name: string;
  oldPrice: number;
  currentPrice: number;
  pctDiff: number;
}

export interface ClonedPriceCheck {
  quoteId: string;
  quotedAt: string;
  diffs: ClonedPriceDiff[];
}

interface QuoteWorkspaceProps {
  quoteMode: QuoteMode;
  b2bFloorPct: 15 | 20 | 25;
  onChangeB2bFloorPct: (floor: 15 | 20 | 25) => void;
  b2bMarginOverride20: boolean;
  onToggleB2bMarginOverride20: (val: boolean) => void;
  clonedPriceCheck?: ClonedPriceCheck | null;
  onKeepOldClonedPrices?: () => void;
  onUseCurrentClonedPrices?: () => void;
  paymentRequest?: PaymentRequestState;
  customer: CustomerProfile;
  customers?: CustomerProfile[];
  onSelectCustomer: (customerId: string) => void;
  onOpenNewCustomer?: () => void;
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
  quoteMode,
  b2bFloorPct,
  onChangeB2bFloorPct,
  b2bMarginOverride20,
  onToggleB2bMarginOverride20,
  clonedPriceCheck,
  onKeepOldClonedPrices,
  onUseCurrentClonedPrices,
  paymentRequest,
  customer,
  customers,
  onSelectCustomer,
  onOpenNewCustomer,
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
  const modeCatalog = getDropdownCatalogForMode(quoteMode);
  const modeCustomers = customers && customers.length > 0 ? customers : getCustomersForMode(quoteMode);
  const seller = getSellerForMode(quoteMode);
  const isB2B = quoteMode === 'B2B_PROJECT';
  const upsells = getUpsellSuggestions(lines);

  const [selectedSku, setSelectedSku] = useState(modeCatalog[0].sku);
  const [finalPriceDraft, setFinalPriceDraft] = useState('');
  const [discountDraft, setDiscountDraft] = useState('');
  const [discountMode, setDiscountMode] = useState<'pct' | 'amt'>('pct');
  const [customerPhoneDraft, setCustomerPhoneDraft] = useState(customer.phone ?? '');
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    setCustomerPhoneDraft(customer.phone ?? '');
  }, [customer.id, customer.phone]);

  useEffect(() => {
    setSelectedSku(getDropdownCatalogForMode(quoteMode)[0].sku);
  }, [quoteMode]);

  const showQr = Boolean(paymentRequest?.showQr);

  useEffect(() => {
    let active = true;
    if (!showQr || !paymentRequest?.upiUri) {
      setQrDataUrl('');
      onQrDataUrl?.('');
      return;
    }
    QRCode.toDataURL(paymentRequest.upiUri, { width: 140, margin: 1 })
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
  }, [showQr, paymentRequest?.upiUri, onQrDataUrl]);

  const handleAddSku = (skuToAdd: string, defaultQty = 1) => {
    const item = findCatalogItem(skuToAdd);
    if (!item) return;
    onUpdateLines([
      ...lines,
      {
        id: `ln-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sku: item.sku,
        name: item.name,
        qty: item.displayDashQty ? 1 : defaultQty,
        unit: item.unit,
        materialCost: item.materialCost,
        labourCost: item.labourCost,
        otherCost: 0,
        sellPrice: item.sellPrice,
        includedItemsText: item.includedItemsText,
        extraChargesNote: item.extraChargesNote,
      },
    ]);
  };

  const extraWireLine = lines.find(
    (l) => l.sku === 'CAB-4SQ' && l.name === 'Additional Wire Charges (Modified Layout)'
  );
  const extraWireMetres = extraWireLine ? extraWireLine.qty : 0;

  const handleExtraWireChange = (nextMetres: number) => {
    const cleanM = Math.max(0, Math.round(nextMetres));
    const cable = findCatalogItem('CAB-4SQ');
    if (!cable) return;
    const without = lines.filter(
      (l) => !(l.sku === 'CAB-4SQ' && l.name === 'Additional Wire Charges (Modified Layout)')
    );
    if (cleanM === 0) {
      onUpdateLines(without);
      return;
    }
    onUpdateLines([
      ...without,
      {
        id: extraWireLine?.id ?? `ln-wire-${Date.now()}`,
        sku: cable.sku,
        name: 'Additional Wire Charges (Modified Layout)',
        qty: cleanM,
        unit: cable.unit,
        materialCost: cable.materialCost,
        labourCost: cable.labourCost,
        otherCost: 0,
        sellPrice: cable.sellPrice,
      },
    ]);
  };

  const handleAddCatalogItem = () => {
    handleAddSku(selectedSku, 1);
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

    const paymentRows: string[] = [];
    if (!isB2B && paymentRequest) {
      if (paymentRequest.showQr) {
        paymentRows.push(`${paymentRequest.label} (UPI ${seller.upiVpa}): Rs.${paymentRequest.qrAmount.toFixed(2)}`);
      } else if (paymentRequest.receiptSummary) {
        paymentRows.push(paymentRequest.receiptSummary);
      } else {
        paymentRows.push(paymentRequest.label);
      }
    }

    const msg = [
      `Namaste ${customer.name},`,
      `${isB2B ? 'Commercial BOQ Estimate' : 'Quotation'} ${quoteNumber} from ${seller.name} (Prop: ${seller.proprietor}) [Demo]:`,
      ...summaryLines,
      `Taxable: Rs.${evaluation.taxableTotal.toFixed(2)}`,
      taxText,
      ...(Math.abs(evaluation.roundOff) > 0
        ? [`Round-off: Rs.${evaluation.roundOff.toFixed(2)}`]
        : []),
      `Grand Total: Rs.${evaluation.grandTotal.toFixed(2)}`,
      ...paymentRows,
      `Work Schedule: ${seller.workSchedule}`,
      `Payment Terms: ${seller.paymentTerms}`,
      `Note: ${isB2B ? 'ESTIMATE - NOT A TAX INVOICE.' : 'Commercial quote only, not a tax invoice.'} Verify HSN/GST with your CA.`,
    ].join('\n');

    const phone = customerPhoneDraft.replace(/\D/g, '');
    const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
    return `${base}?text=${encodeURIComponent(msg)}`;
  };

  const businessWaDisplay = process.env.NEXT_PUBLIC_BUSINESS_WHATSAPP || '8667359809';

  const numericCellInputClass =
    'rounded-md border border-slate-200/90 bg-white/80 px-2 py-1 text-right text-xs tabular-nums text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none';

  return (
    <div className="space-y-4">
      {/* Seller, Margin Floor & Customer Strip */}
      <section className="glass-panel rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/70">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-900">
              {seller.name}
            </span>
            <span className="text-[11px] font-medium text-slate-600">
              GSTIN {seller.gstin}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isB2B && (
              <>
                <div
                  role="group"
                  aria-label="B2B margin floor"
                  className="inline-flex items-center rounded-lg border border-white/90 bg-white/75 p-0.5 text-[11px] font-bold"
                >
                  <span className="px-2 text-slate-600">Floor:</span>
                  {([15, 20, 25] as const).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => onChangeB2bFloorPct(pct)}
                      className={`min-h-[36px] rounded-md px-2.5 py-1 transition ${b2bFloorPct === pct
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-700 hover:text-slate-900'
                        }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onToggleB2bMarginOverride20(!b2bMarginOverride20)}
                  className={`min-h-[36px] rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${b2bMarginOverride20
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-white/90 bg-white/75 text-slate-700 hover:bg-white'
                    }`}
                >
                  {b2bMarginOverride20 ? '20% Margin Override: ON' : 'Flat 20% Margin Override'}
                </button>
              </>
            )}
            {/* Compact GST Included / Excluded toggle */}
            <div
              role="group"
              aria-label="GST pricing mode"
              className="inline-flex rounded-lg border border-white/90 bg-white/75 p-0.5 text-[11px] font-semibold"
            >
              <button
                type="button"
                onClick={() => onToggleTaxInclusive(true)}
                className={`rounded-md px-2.5 py-1 transition ${taxInclusive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                GST Included
              </button>
              <button
                type="button"
                onClick={() => onToggleTaxInclusive(false)}
                className={`rounded-md px-2.5 py-1 transition ${!taxInclusive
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
              {modeCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatCustomerLabel(c)}
                </option>
              ))}
            </select>
            {onOpenNewCustomer && (
              <button
                type="button"
                onClick={onOpenNewCustomer}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/90 px-2.5 py-1.5 text-[11px] font-bold text-blue-800 transition hover:bg-blue-100"
              >
                <UserPlus className="h-3.5 w-3.5" />
                + New Customer
              </button>
            )}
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
              className={`mt-0.5 text-base font-bold tabular-nums ${pendingUdhaar > 0 ? 'text-rose-700' : 'text-slate-900'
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
              {modeCatalog.map((item) => (
                <option key={item.sku} value={item.sku}>
                  [{TRADE_LABELS[item.trade]}] {item.name} (₹{item.sellPrice.toLocaleString('en-IN')})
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
          {clonedPriceCheck && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950">
              {clonedPriceCheck.diffs.length === 0 ? (
                <span className="font-semibold">
                  Prices unchanged since {clonedPriceCheck.quotedAt}
                </span>
              ) : (
                <>
                  <div className="space-y-0.5">
                    <div className="font-bold">
                      Rate check for {clonedPriceCheck.quoteId} ({clonedPriceCheck.quotedAt}):
                    </div>
                    <div className="text-[11px]">
                      {clonedPriceCheck.diffs
                        .map(
                          (d) =>
                            `${d.sku}: ${formatINR(d.oldPrice, 0)} → ${formatINR(d.currentPrice, 0)} (${d.pctDiff >= 0 ? '+' : ''}${d.pctDiff.toFixed(1)}%)`
                        )
                        .join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {onKeepOldClonedPrices && (
                      <button
                        type="button"
                        onClick={onKeepOldClonedPrices}
                        className="min-h-[36px] rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-50"
                      >
                        Keep old prices
                      </button>
                    )}
                    {onUseCurrentClonedPrices && (
                      <button
                        type="button"
                        onClick={onUseCurrentClonedPrices}
                        className="min-h-[36px] rounded-lg bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800"
                      >
                        Use current prices
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {upsells.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {upsells.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleAddSku(u.missingSku, u.defaultQty)}
                  className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50/90 px-3 py-1 text-[11px] font-bold text-blue-800 transition hover:bg-blue-100"
                >
                  {u.label}
                </button>
              ))}
            </div>
          )}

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
                        {onLoadQuickDemo && !isB2B && (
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
                        {(line.sku === 'SOL-5KW-KIT' || line.sku === 'SOL-3KW-TK') && (
                          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-700">
                            <span className="font-medium">Extra wire (m):</span>
                            <button
                              type="button"
                              aria-label="Decrease extra wire metres"
                              onClick={() => handleExtraWireChange(extraWireMetres - 5)}
                              className="h-6 w-6 rounded border border-slate-300 bg-white font-bold hover:bg-slate-50"
                            >
                              -
                            </button>
                            <span className="w-8 text-center font-semibold tabular-nums">
                              {extraWireMetres}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase extra wire metres"
                              onClick={() => handleExtraWireChange(extraWireMetres + 5)}
                              className="h-6 w-6 rounded border border-slate-300 bg-white font-bold hover:bg-slate-50"
                            >
                              +
                            </button>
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
                          className={`w-[74px] rounded-md border px-1.5 py-1 text-right text-xs tabular-nums focus:border-blue-500 focus:outline-none ${line.materialCost === null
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
                        className={`py-2.5 px-1 text-right font-bold tabular-nums ${!line.costCounted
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
                      className={`rounded px-1.5 py-0.5 ${discountMode === 'pct' ? 'bg-slate-900 text-white' : 'text-slate-600'
                        }`}
                    >
                      %
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountMode('amt')}
                      className={`rounded px-1.5 py-0.5 ${discountMode === 'amt' ? 'bg-slate-900 text-white' : 'text-slate-600'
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
                {!isB2B ? (
                  <div className="glass-sub flex items-center gap-3.5 rounded-xl p-3.5 md:col-span-6">
                    {showQr && qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="Dynamic UPI QR"
                        className="h-24 w-24 shrink-0 rounded-lg border border-white bg-white p-1.5 shadow-sm"
                      />
                    ) : (
                      <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white/80 text-center px-1 text-[10px] text-slate-500">
                        {paymentRequest?.label ?? 'No QR in Draft'}
                      </div>
                    )}
                    <div className="space-y-1 text-xs">
                      <div className="text-sm font-bold text-slate-900 tabular-nums">
                        {paymentRequest?.showQr
                          ? `${paymentRequest.label}: `
                          : '40% Advance: '}
                        <span className="text-blue-700">
                          {formatINR(
                            paymentRequest?.showQr
                              ? paymentRequest.qrAmount
                              : evaluation.advance40,
                            0
                          )}
                        </span>
                      </div>
                      {paymentRequest && !paymentRequest.showQr && (
                        <div className="text-[11px] font-semibold text-emerald-700">
                          {paymentRequest.receiptSummary ?? paymentRequest.label}
                        </div>
                      )}
                      {showQr && (
                        <div className="text-[11px] text-slate-600">
                          Demo VPA:{' '}
                          <code className="rounded bg-white/90 border border-slate-200 px-1.5 py-0.5 text-slate-900">
                            {seller.upiVpa}
                          </code>
                        </div>
                      )}
                      <p className="text-[11px] text-slate-600 leading-snug">
                        <strong className="text-slate-900">Schedule:</strong>{' '}
                        {seller.workSchedule}
                      </p>
                      <p className="text-[11px] text-slate-600 leading-snug">
                        <strong className="text-slate-900">Terms:</strong>{' '}
                        {seller.paymentTerms}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="glass-sub flex flex-col justify-center gap-1.5 rounded-xl p-3.5 md:col-span-6 text-xs">
                    <div className="text-sm font-bold text-slate-900">
                      B2B Commercial BOQ Estimate
                    </div>
                    <p className="text-[11px] font-semibold text-amber-800">
                      ESTIMATE - NOT A TAX INVOICE (UPI QR &amp; payment links hidden)
                    </p>
                    {b2bMarginOverride20 && (
                      <div className="rounded-lg border border-blue-200 bg-blue-50/90 px-2.5 py-1.5 text-xs font-bold text-blue-900 tabular-nums">
                        Estimate: {formatINR(evaluation.taxableTotal, 0)} (includes 20% estimated margin)
                      </div>
                    )}
                    <p className="text-[11px] text-slate-600">
                      <strong className="text-slate-900">Schedule:</strong> {seller.workSchedule}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      <strong className="text-slate-900">Terms:</strong> {seller.paymentTerms}
                    </p>
                  </div>
                )}

                <div className="glass-sub flex flex-col justify-between gap-3 rounded-xl p-3.5 md:col-span-6">
                  <div className="space-y-1.5 text-xs tabular-nums">
                    {!isB2B && (
                      <div className="rounded-md bg-slate-900/5 px-2 py-1 text-[11px] font-bold text-slate-800">
                        Final Price: {formatINR(evaluation.grandTotal, 0)} | Your Profit:{' '}
                        {formatINR(evaluation.netProfit, 0)}
                      </div>
                    )}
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
                          qrDataUrl: showQr ? qrDataUrl || undefined : undefined,
                          paymentRequest,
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
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      <MessageCircle className="h-4 w-4 text-emerald-400" />
                      Share via WhatsApp
                    </a>
                  </div>

                  {/* Customer WhatsApp Number & Honest Sharing Note */}
                  <div className="mt-2 rounded-lg border border-slate-200/80 bg-white/70 p-2.5 text-[11px] space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="wa-customer-phone" className="font-semibold text-slate-800">
                        Customer WhatsApp #:
                      </label>
                      <input
                        id="wa-customer-phone"
                        type="tel"
                        value={customerPhoneDraft}
                        onChange={(e) => setCustomerPhoneDraft(e.target.value)}
                        placeholder="9198XXXXXXXX"
                        className="w-36 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <p className="text-slate-600 leading-snug">
                      Owner business #: <strong className="text-slate-800">{businessWaDisplay}</strong>. Browser sharing opens the WhatsApp account signed in on your device (manual send — not auto-marked as sent).
                    </p>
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
