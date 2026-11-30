'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Clock,
  TrendingUp,
  TrendingDown,
  Minus,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';
import { CatalogItem, RateHistoryEntry } from '@/data/catalog';
import { formatINR, QuoteEvaluation } from '@/lib/marginEngine';

interface MarginCoachBannerProps {
  evaluation: QuoteEvaluation;
  staleItems: (CatalogItem & { rateHistory: RateHistoryEntry[] })[];
  appliedInterpretation?: string | null;
  onRateDecision: (
    sku: string,
    direction: 'same' | 'up' | 'down',
    options?: { newPrice?: number; percent?: number }
  ) => void;
  onUpdateAllStaleRates: () => void;
  onApplyCounterOffer?: (amountInclGst: number) => void;
}

function MarginGaugeBar({ evaluation }: { evaluation: QuoteEvaluation }) {
  const { totalCost, floor, greenThreshold, taxableTotal, marginCheckAdvisory } = evaluation;
  if (totalCost <= 0) return null;

  const focusValue = marginCheckAdvisory ? marginCheckAdvisory.netTaxable : taxableTotal;
  const minBound = totalCost * 0.88;
  const maxBound = Math.max(greenThreshold * 1.18, taxableTotal * 1.08, focusValue * 1.08, minBound + 1);
  const toPct = (v: number) =>
    Math.max(2, Math.min(98, ((v - minBound) / (maxBound - minBound)) * 100));

  const floorPct = toPct(floor);
  const greenPct = Math.max(floorPct + 4, Math.min(96, toPct(greenThreshold)));
  const quotePct = toPct(taxableTotal);
  const offerPct = marginCheckAdvisory ? toPct(marginCheckAdvisory.netTaxable) : null;

  return (
    <div className="mt-3.5 rounded-xl border border-[#E6EAEF] bg-[#FAFBFD] px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B5B70]">
        <span className="font-semibold text-[#0E1A2B]">Margin Floor Spectrum (Excl. GST)</span>
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#0E1A2B]" />
            Floor: <strong className="text-[#0E1A2B]">{formatINR(floor, 0)}</strong>
          </span>
          {marginCheckAdvisory && (
            <span className="inline-flex items-center gap-1">
              <span
                className={`h-2 w-2 rounded-full ${
                  marginCheckAdvisory.light === 'RED'
                    ? 'bg-[#C62828]'
                    : marginCheckAdvisory.light === 'YELLOW'
                    ? 'bg-[#C26D00]'
                    : 'bg-[#0D7A49]'
                }`}
              />
              Customer Offer:{' '}
              <strong className="text-[#0E1A2B]">
                {formatINR(marginCheckAdvisory.netTaxable, 0)}
              </strong>
            </span>
          )}
        </div>
      </div>

      {/* Spectrum Track */}
      <div className="relative mt-2.5 h-2.5 w-full rounded-full bg-[#E2E8F0] overflow-visible">
        {/* Red zone */}
        <div
          className="absolute inset-y-0 left-0 rounded-l-full bg-[#F5B7B7]"
          style={{ width: `${floorPct}%` }}
        />
        {/* Yellow zone */}
        <div
          className="absolute inset-y-0 bg-[#F9D9A7]"
          style={{ left: `${floorPct}%`, width: `${Math.max(0, greenPct - floorPct)}%` }}
        />
        {/* Green zone */}
        <div
          className="absolute inset-y-0 right-0 rounded-r-full bg-[#A3DFC2]"
          style={{ left: `${greenPct}%` }}
        />

        {/* Floor threshold tick */}
        <div
          title={`Cost floor: ${formatINR(floor, 0)}`}
          className="absolute -top-1 h-4.5 w-0.5 bg-[#0E1A2B]"
          style={{ left: `${floorPct}%`, height: '18px' }}
        />

        {/* Current quote marker */}
        <div
          title={`Current quote taxable: ${formatINR(taxableTotal, 0)}`}
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#0A5C66] shadow-sm transition-all duration-300"
          style={{ left: `${quotePct}%` }}
        />

        {/* Customer offer marker (when checking margin) */}
        {offerPct !== null && marginCheckAdvisory && (
          <div
            title={`Customer offer pre-GST: ${formatINR(marginCheckAdvisory.netTaxable, 0)}`}
            className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow transition-all duration-300 ${
              marginCheckAdvisory.light === 'RED'
                ? 'bg-[#C62828]'
                : marginCheckAdvisory.light === 'YELLOW'
                ? 'bg-[#C26D00]'
                : 'bg-[#0D7A49]'
            }`}
            style={{ left: `${offerPct}%` }}
          />
        )}
      </div>
    </div>
  );
}

export default function MarginCoachBanner({
  evaluation,
  staleItems,
  appliedInterpretation,
  onRateDecision,
  onUpdateAllStaleRates,
  onApplyCounterOffer,
}: MarginCoachBannerProps) {
  const [customRateInput, setCustomRateInput] = useState<Record<string, string>>({});
  const [rateCheckExpanded, setRateCheckExpanded] = useState(false);
  const [rateCheckDismissed, setRateCheckDismissed] = useState(false);

  const lightStyles = {
    GREEN: {
      rail: 'border-l-[#0D7A49]',
      surface: 'glass-panel border-[#B4DFC9]/80',
      pill: 'bg-[#E8F7F0]/90 text-[#085A35] border-[#B4DFC9]',
      profitColor: 'text-[#085A35]',
      icon: <CheckCircle2 className="h-4 w-4 text-[#0D7A49]" />,
      label: 'GREEN · Above Floor + 5 pts',
    },
    YELLOW: {
      rail: 'border-l-[#C26D00]',
      surface: 'glass-panel border-[#F2DCBA]/90',
      pill: 'bg-[#FEF4E4]/90 text-[#8A4D00] border-[#F5D0A9]',
      profitColor: 'text-[#8A4D00]',
      icon: <AlertTriangle className="h-4 w-4 text-[#C26D00]" />,
      label: 'YELLOW · At Floor to +5 pts',
    },
    RED: {
      rail: 'border-l-[#C62828]',
      surface: 'glass-panel border-[#F2C7C7]/90',
      pill: 'bg-[#FDECEC]/90 text-[#9E1C1C] border-[#F5B7B7]',
      profitColor: 'text-[#C62828]',
      icon: <ShieldAlert className="h-4 w-4 text-[#C62828]" />,
      label: 'RED · Below Cost Floor',
    },
  }[evaluation.trafficLight];

  const hasLines = evaluation.lines.length > 0;

  return (
    <div className="space-y-2.5">
      {/* Margin Guard Hero Band */}
      <section
        className={`rounded-2xl border border-l-4 p-4 shadow-[0_1px_3px_rgba(14,26,43,0.05)] transition-colors ${lightStyles.surface} ${lightStyles.rail}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${lightStyles.pill}`}
            >
              {lightStyles.icon}
              {lightStyles.label}
            </span>
            <span className="text-xs text-[#4B5B70]">
              Markup on cost basis (advisory only)
            </span>
          </div>
          <span className="text-[11px] text-[#708096]">
            Input tax credit not modeled
          </span>
        </div>

        {hasLines ? (
          <>
            <div className="mt-3.5 grid grid-cols-2 gap-3 lg:grid-cols-12">
              {/* Hero Metric: Net Profit */}
              <div className="glass-sub col-span-2 rounded-xl px-3.5 py-2.5 lg:col-span-4">
                <div className="text-[11px] font-medium text-[#4B5B70]">
                  Your profit after expenses
                </div>
                <div className={`mt-0.5 flex items-baseline gap-2 tabular-nums ${lightStyles.profitColor}`}>
                  <span className="text-2xl font-extrabold tracking-tight">
                    {formatINR(evaluation.profit, 0)}
                  </span>
                  <span className="text-xs font-bold">
                    ({(evaluation.profitPctOnCost * 100).toFixed(1)}%)
                  </span>
                </div>
              </div>

              <div className="glass-sub rounded-xl px-3 py-2.5 lg:col-span-2">
                <div className="text-[11px] text-[#4B5B70]">Total Cost (Excl. GST)</div>
                <div className="mt-1 text-sm font-bold text-[#0E1A2B] tabular-nums">
                  {formatINR(evaluation.totalCost, 0)}
                </div>
              </div>

              <div className="glass-sub rounded-xl px-3 py-2.5 lg:col-span-3">
                <div className="text-[11px] text-[#4B5B70]">
                  Floor ({(evaluation.minMarginPct * 100).toFixed(0)}% markup)
                </div>
                <div className="mt-1 text-sm font-bold text-[#0E1A2B] tabular-nums">
                  {formatINR(evaluation.floor, 0)} + GST
                </div>
              </div>

              <div className="col-span-2 rounded-xl border border-[#94CBD1] bg-[#E6F3F4]/70 px-3 py-2.5 lg:col-span-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-[#084A52]">
                    Counter-Offer (₹10 ceil)
                  </span>
                  {onApplyCounterOffer && evaluation.counterOfferWithGst > 0 && (
                    <button
                      type="button"
                      onClick={() => onApplyCounterOffer(evaluation.counterOfferWithGst)}
                      title="Lock this counter-offer as final deal price"
                      className="inline-flex items-center gap-0.5 rounded-md bg-[#0A5C66] px-2 py-0.5 text-[10px] font-bold text-white transition hover:bg-[#084A52]"
                    >
                      Lock
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-[#04282D] tabular-nums">
                  {formatINR(evaluation.counterOfferPreGst, 0)} + GST
                </div>
                <div className="text-[11px] text-[#4B5B70] tabular-nums">
                  {formatINR(evaluation.counterOfferWithGst, 0)} incl. GST
                </div>
              </div>
            </div>

            <MarginGaugeBar evaluation={evaluation} />
          </>
        ) : (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#D4DCE6] bg-[#FAFBFD] px-3.5 py-2.5 text-xs text-[#4B5B70]">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0A5C66]" />
              Margin Guard watches every quote against your cost floor + GST split in real time.
            </span>
            <span className="text-[11px] text-[#708096]">
              Speak, type, or pick a scenario to start
            </span>
          </div>
        )}

        {evaluation.hasMissingCosts && (
          <div className="mt-2.5 rounded-lg border border-[#F5D0A9] bg-[#FEF4E4] px-3 py-1.5 text-xs font-semibold text-[#7C4000]">
            Profit counted on {evaluation.countedLines} of {evaluation.totalLines}{' '}
            lines. Add missing costs.
          </div>
        )}

        {appliedInterpretation && (
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#C5E4E7] bg-[#E6F3F4] px-2.5 py-1 text-xs font-semibold text-[#06383E]">
            {appliedInterpretation}
          </div>
        )}

        {evaluation.marginCheckAdvisory && (
          <div
            className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              evaluation.marginCheckAdvisory.light === 'RED'
                ? 'border-[#F5B7B7] bg-[#FDECEC] text-[#7F1D1D]'
                : evaluation.marginCheckAdvisory.light === 'YELLOW'
                ? 'border-[#F5D0A9] bg-[#FEF4E4] text-[#7C4000]'
                : 'border-[#B4DFC9] bg-[#E8F7F0] text-[#085A35]'
            }`}
          >
            <div>
              <span className="font-bold">
                Margin Check ({evaluation.marginCheckAdvisory.light}):{' '}
              </span>
              <span>{evaluation.marginCheckAdvisory.message}</span>
            </div>
            {onApplyCounterOffer &&
              evaluation.marginCheckAdvisory.light === 'RED' &&
              evaluation.counterOfferWithGst > 0 && (
                <button
                  type="button"
                  onClick={() => onApplyCounterOffer(evaluation.counterOfferWithGst)}
                  className="shrink-0 rounded-lg bg-[#0A5C66] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#084A52]"
                >
                  Apply Safe Counter ({formatINR(evaluation.counterOfferWithGst, 0)})
                </button>
              )}
          </div>
        )}
      </section>

      {/* Dismissible Stale Rate Check Pill */}
      {staleItems.length > 0 && !rateCheckDismissed && (
        <div className="rounded-xl border border-[#F2DCBA] bg-[#FEF4E4]/90 px-3.5 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#7C4000]">
              <Clock className="h-3.5 w-3.5 text-[#C26D00]" />
              <span>
                {staleItems.length} item{staleItems.length > 1 ? 's' : ''} rate &gt;7d old (
                {staleItems.map((i) => i.sku).join(', ')})
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onUpdateAllStaleRates}
                className="rounded-md bg-[#C26D00] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#9E5800]"
              >
                Mark Same
              </button>
              <button
                type="button"
                onClick={() => setRateCheckExpanded((v) => !v)}
                className="rounded-md border border-[#E5C08D] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#7C4000] transition hover:bg-[#FEF4E4]"
              >
                {rateCheckExpanded ? 'Hide' : 'Review'}
              </button>
              <button
                type="button"
                onClick={() => setRateCheckDismissed(true)}
                aria-label="Dismiss rate check"
                className="rounded-md px-1.5 py-1 text-[11px] font-semibold text-[#8A4D00] hover:bg-[#FDE6C4]"
              >
                ✕
              </button>
            </div>
          </div>

          {rateCheckExpanded && (
            <div className="mt-2.5 space-y-2 border-t border-[#F2DCBA] pt-2.5">
              {staleItems.map((item) => {
                const lastHist = item.rateHistory[item.rateHistory.length - 1];
                return (
                  <div
                    key={item.sku}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F2DCBA] bg-white px-3 py-2 text-xs"
                  >
                    <div className="text-[#0E1A2B]">
                      <span className="font-semibold">{item.name}</span> was{' '}
                      <strong className="tabular-nums">{formatINR(item.sellPrice, 0)}</strong> on{' '}
                      <span className="tabular-nums">{item.ratesUpdatedAt}</span>. Same, increased or
                      reduced?
                      {lastHist && (
                        <span className="ml-2 inline-flex items-center gap-0.5 text-[11px] text-[#4B5B70]">
                          {lastHist.direction === 'up' && (
                            <TrendingUp className="h-3 w-3 text-[#C62828]" />
                          )}
                          {lastHist.direction === 'down' && (
                            <TrendingDown className="h-3 w-3 text-[#0D7A49]" />
                          )}
                          {lastHist.direction === 'same' && (
                            <Minus className="h-3 w-3 text-[#708096]" />
                          )}
                          {lastHist.direction}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRateDecision(item.sku, 'same')}
                        className="rounded-md border border-[#DDE3EC] bg-[#F7F9FB] px-2.5 py-1 text-[11px] font-semibold text-[#0E1A2B] hover:bg-[#EDF1F7]"
                      >
                        Same
                      </button>
                      <button
                        type="button"
                        onClick={() => onRateDecision(item.sku, 'up', { percent: 5 })}
                        className="rounded-md border border-[#F5B7B7] bg-[#FDECEC] px-2.5 py-1 text-[11px] font-semibold text-[#9E1C1C] hover:bg-[#FAD6D6]"
                      >
                        Up 5%
                      </button>
                      <input
                        type="number"
                        placeholder="New ₹"
                        value={customRateInput[item.sku] ?? ''}
                        onChange={(e) =>
                          setCustomRateInput((prev) => ({
                            ...prev,
                            [item.sku]: e.target.value,
                          }))
                        }
                        className="w-20 rounded-md border border-[#D4DCE6] px-2 py-1 text-[11px] tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = parseFloat(customRateInput[item.sku] ?? '');
                          if (Number.isFinite(val) && val > 0) {
                            onRateDecision(
                              item.sku,
                              val >= item.sellPrice ? 'up' : 'down',
                              { newPrice: val }
                            );
                          }
                        }}
                        className="rounded-md bg-[#0E1A2B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1E2E45]"
                      >
                        Set
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
