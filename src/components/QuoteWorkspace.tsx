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
  finalTotal: number | null;
  onClearFinalTotal: () => void;
  onSetFinalTotal: (amount: number) => void;
  evaluation: QuoteEvaluation;
  quoteNumber: string;
  isPreview?: boolean;
  onGenerateQuote?: () => void;
  onQrDataUrl?: (dataUrl: string) => void;
  onQuoteSaved: (channel: 'pdf' | 'whatsapp') => void;
}

export default function QuoteWorkspace({
  customer,
  onSelectCustomer,
  pendingUdhaar,
  lines,
  onUpdateLines,
  extraExpenses,
  onUpdateExtraExpenses,
  finalTotal,
  onClearFinalTotal,
  onSetFinalTotal,
  evaluation,
  quoteNumber,
  isPreview = false,
  onGenerateQuote,
  onQrDataUrl,
  onQuoteSaved,
}: QuoteWorkspaceProps) {
  const [selectedSku, setSelectedSku] = useState(CATALOG[0].sku);
  const [finalPriceDraft, setFinalPriceDraft] = useState('');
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

  return (
    <div className="space-y-4">
      {/* Customer & Smart GST Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Customer &amp; Smart GST
            </h3>
            <p className="text-[11px] text-slate-500">
              Demo rules. Real place-of-supply rules vary.
            </p>
          </div>
          <select
            aria-label="Select customer"
            value={customer.id}
            onChange={(e) => onSelectCustomer(e.target.value)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
          >
            {SEED_CUSTOMERS.map((c) => (
              <option key={c.id} value={c.id}>
                {formatCustomerLabel(c)}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
          <div className="rounded-lg bg-slate-50 p-2.5">
            <div className="text-[11px] text-slate-500">Selected Customer</div>
            <div className="font-semibold text-slate-900">
              {formatCustomerLabel(customer)}
            </div>
            {customer.gstin && (
              <div className="text-[11px] text-slate-500">
                GSTIN: {customer.gstin}
              </div>
            )}
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5">
            <div className="text-[11px] text-slate-500">Customer Dues</div>
            <div
              className={`text-base font-bold ${
                pendingUdhaar > 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {formatINR(pendingUdhaar, 0)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5">
            <div className="text-[11px] text-slate-500">Place of Supply Rule</div>
            <div className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
              <ShieldCheck className="h-3 w-3" />
              {evaluation.gstRuleBadge}
            </div>
          </div>
        </div>
      </div>

      {/* Editable Cost & Quote Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Job Costing &amp; Quotation Table ({quoteNumber})
            </h3>
            <p className="text-[11px] text-slate-500">
              {CATALOG_NOTICE} · Every cell is editable by tap or voice.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Add item from catalog"
              value={selectedSku}
              onChange={(e) => setSelectedSku(e.target.value)}
              className="max-w-[230px] rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs text-slate-800"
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
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </div>

        {finalTotal !== null && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-950">
            <span>
              Final deal price locked at{' '}
              <strong>{formatINR(finalTotal, 2)}</strong> (discount spread
              proportionally across lines).
            </span>
            <button
              type="button"
              onClick={onClearFinalTotal}
              className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-semibold text-indigo-700 shadow-sm hover:bg-indigo-100"
            >
              <RotateCcw className="h-3 w-3" />
              Clear final price
            </button>
          </div>
        )}

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500">
                <th className="py-2 pr-2"># · Item</th>
                <th className="py-2 px-1.5 text-right">Qty</th>
                <th className="py-2 px-1.5">Unit</th>
                <th className="py-2 px-1.5 text-right">Material</th>
                <th className="py-2 px-1.5 text-right">Labour</th>
                <th className="py-2 px-1.5 text-right">Travel/Other</th>
                <th className="py-2 px-1.5 text-right">Sell Price</th>
                <th className="py-2 px-1.5 text-right">GST%</th>
                <th className="py-2 px-1.5">HSN</th>
                <th className="py-2 px-1.5 text-right">Line Profit</th>
                <th className="py-2 pl-1"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {evaluation.lines.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-6 text-center text-slate-400">
                    No quote lines yet. Tap &ldquo;Add&rdquo; or use a &ldquo;Try saying&rdquo; chip.
                  </td>
                </tr>
              ) : (
                evaluation.lines.map((line) => (
                  <tr key={line.id} className="hover:bg-slate-50 align-top">
                    <td className="py-2 pr-2">
                      <div className="font-medium text-slate-900">
                        {line.rowNumber}. {line.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                        <span>{line.sku}</span>
                        {line.isTypicalTemplate && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.2 font-semibold text-amber-800">
                            typical, edit
                          </span>
                        )}
                      </div>
                      {line.solarSplit && (
                        <div className="mt-1 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] text-sky-900">
                          Turnkey GST split: 70% goods ({formatINR(line.solarSplit.goodsTaxable, 0)} @ 5% ={' '}
                          {formatINR(line.solarSplit.goodsGst5, 0)}) + 30% service (
                          {formatINR(line.solarSplit.serviceTaxable, 0)} @ 18% ={' '}
                          {formatINR(line.solarSplit.serviceGst18, 0)})
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-1.5 text-right">
                      {line.displayDashQty ? (
                        <span className="inline-block w-14 py-1 text-right font-semibold text-slate-500">
                          -
                        </span>
                      ) : (
                        <input
                          type="number"
                          min={1}
                          aria-label={`Row ${line.rowNumber} qty`}
                          value={line.qty}
                          onChange={(e) => updateLineField(line.id, 'qty', e.target.value)}
                          className="w-14 rounded border border-slate-300 px-1 py-1 text-right text-xs"
                        />
                      )}
                    </td>
                    <td className="py-2 px-1.5 text-slate-600">{line.unit}</td>
                    <td className="py-2 px-1.5 text-right">
                      <input
                        type="number"
                        min={0}
                        placeholder="missing"
                        aria-label={`Row ${line.rowNumber} material cost`}
                        value={line.materialCost === null ? '' : line.materialCost}
                        onChange={(e) =>
                          updateLineField(line.id, 'materialCost', e.target.value)
                        }
                        className={`w-20 rounded border px-1 py-1 text-right text-xs ${
                          line.materialCost === null
                            ? 'border-rose-400 bg-rose-50'
                            : 'border-slate-300'
                        }`}
                      />
                    </td>
                    <td className="py-2 px-1.5 text-right">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Row ${line.rowNumber} labour cost`}
                        value={line.labourCost}
                        onChange={(e) =>
                          updateLineField(line.id, 'labourCost', e.target.value)
                        }
                        className="w-16 rounded border border-slate-300 px-1 py-1 text-right text-xs"
                      />
                    </td>
                    <td className="py-2 px-1.5 text-right">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Row ${line.rowNumber} travel/other cost`}
                        value={line.otherCost}
                        onChange={(e) =>
                          updateLineField(line.id, 'otherCost', e.target.value)
                        }
                        className="w-16 rounded border border-slate-300 px-1 py-1 text-right text-xs"
                      />
                    </td>
                    <td className="py-2 px-1.5 text-right">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Row ${line.rowNumber} selling price`}
                        value={line.sellPrice}
                        onChange={(e) =>
                          updateLineField(line.id, 'sellPrice', e.target.value)
                        }
                        className="w-20 rounded border border-slate-300 px-1 py-1 text-right text-xs font-medium"
                      />
                    </td>
                    <td className="py-2 px-1.5 text-right text-slate-700">
                      {line.gstPct}%
                    </td>
                    <td className="py-2 px-1.5 text-slate-600">{line.hsn}</td>
                    <td
                      className={`py-2 px-1.5 text-right font-semibold ${
                        !line.costCounted
                          ? 'text-slate-400'
                          : line.lineProfit >= 0
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {line.costCounted ? formatINR(line.lineProfit, 0) : 'Add cost'}
                    </td>
                    <td className="py-2 pl-1 text-right">
                      <button
                        type="button"
                        aria-label={`Remove row ${line.rowNumber}`}
                        onClick={() => removeLine(line.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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

        {/* Deal Extra Travel/Expense + Set Final Price + Totals + QR */}
        {evaluation.lines.length > 0 && (
          <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-2.5 text-xs">
              <div className="flex items-center gap-2">
                <label htmlFor="extra-expense" className="font-medium text-slate-700">
                  Deal Travel / Site Expense (₹):
                </label>
                <input
                  id="extra-expense"
                  type="number"
                  min={0}
                  value={extraExpenses}
                  onChange={(e) =>
                    onUpdateExtraExpenses(Math.max(0, parseFloat(e.target.value) || 0))
                  }
                  className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  placeholder="Final deal ₹ (incl. GST)"
                  value={finalPriceDraft}
                  onChange={(e) => setFinalPriceDraft(e.target.value)}
                  className="w-40 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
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
                  className="rounded bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Set Final Price
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:col-span-6">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Demo 40% Advance UPI QR"
                    className="h-24 w-24 rounded border border-slate-200 bg-white p-1"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded border border-dashed border-slate-300 bg-white text-[10px] text-slate-400">
                    QR
                  </div>
                )}
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-emerald-800">
                    40% Advance: {formatINR(evaluation.advance40, 0)}
                  </div>
                  <div className="text-[11px] text-slate-700">
                    Demo VPA:{' '}
                    <code className="rounded bg-white px-1 py-0.5">
                      {DEMO_COMPANY.upiVpa}
                    </code>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    <strong>Schedule:</strong> {DEMO_COMPANY.workSchedule}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    <strong>Terms:</strong> {DEMO_COMPANY.paymentTerms}
                  </p>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-3 sm:col-span-6">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Taxable Value (Excl. GST)</span>
                    <span>₹{evaluation.taxableTotal.toFixed(2)}</span>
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
                  <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold text-slate-900">
                    <span>Grand Total (Incl. GST)</span>
                    <span>₹{evaluation.grandTotal.toFixed(2)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {onGenerateQuote && !isPreview && evaluation.lines.length > 0 && (
                    <button
                      type="button"
                      onClick={onGenerateQuote}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      <FileText className="h-4 w-4" />
                      Generate Quote
                    </button>
                  )}
                  {isPreview && (
                    <div className="w-full rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs text-indigo-700 font-semibold">
                      ⚠ Preview mode — go to Deal &amp; WhatsApp tab to Confirm &amp; Send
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
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <FileDown className="h-4 w-4 text-indigo-600" />
                    Download PDF
                  </button>
                  <a
                    href={buildWhatsAppLink()}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onQuoteSaved('whatsapp')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Share via wa.me
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
