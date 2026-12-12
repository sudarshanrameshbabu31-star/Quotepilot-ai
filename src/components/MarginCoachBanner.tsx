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
  whatIfEvaluation?: QuoteEvaluation | null;
  whatIfLabel?: string | null;
  onClearWhatIf?: () => void;
  onApplySafeCounter?: (maxSafeDiscountPct: number, maxSafeDiscountAmount: number) => void;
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
    <div className="glass-sub mt-3.5 rounded-xl px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <span className="font-semibold text-slate-900">Margin Floor Spectrum (Excl. GST)</span>
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-slate-900" />
            Floor: <strong className="text-slate-900">{formatINR(floor, 0)}</strong>
          </span>
          {marginCheckAdvisory && (
            <span className="inline-flex items-center gap-1">
              <span
                className={`h-2 w-2 rounded-full ${
                  marginCheckAdvisory.light === 'RED'
                    ? 'bg-rose-600'
                    : marginCheckAdvisory.light === 'AMBER'
                    ? 'bg-amber-600'
                    : 'bg-emerald-600'
                }`}
              />
              Customer Offer:{' '}
              <strong className="text-slate-900">
                {formatINR(marginCheckAdvisory.netTaxable, 0)}
              </strong>
            </span>
          )}
        </div>
      </div>

      {/* Spectrum Track */}
      <div className="relative mt-2.5 h-2.5 w-full rounded-full bg-slate-200/80 overflow-visible">
        <div
          className="absolute inset-y-0 left-0 rounded-l-full bg-rose-300/80"
          style={{ width: `${floorPct}%` }}
        />
        <div
          className="absolute inset-y-0 bg-amber-300/80"
          style={{ left: `${floorPct}%`, width: `${Math.max(0, greenPct - floorPct)}%` }}
        />
        <div
          className="absolute inset-y-0 right-0 rounded-r-full bg-emerald-300/80"
          style={{ left: `${greenPct}%` }}
        />

        <div
          title={`Cost floor: ${formatINR(floor, 0)}`}
          className="absolute -top-1 w-0.5 bg-slate-900"
          style={{ left: `${floorPct}%`, height: '18px' }}
        />

        <div
          title={`Current quote taxable: ${formatINR(taxableTotal, 0)}`}
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-blue-600 shadow-sm transition-all duration-300"
          style={{ left: `${quotePct}%` }}
        />

        {offerPct !== null && marginCheckAdvisory && (
          <div
            title={`Customer offer pre-GST: ${formatINR(marginCheckAdvisory.netTaxable, 0)}`}
            className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow transition-all duration-300 ${
              marginCheckAdvisory.light === 'RED'
                ? 'bg-rose-600'
                : marginCheckAdvisory.light === 'AMBER'
                ? 'bg-amber-600'
                : 'bg-emerald-600'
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
  whatIfEvaluation,
  whatIfLabel,
  onClearWhatIf,
  onApplySafeCounter,
  onRateDecision,
  onUpdateAllStaleRates,
  onApplyCounterOffer,
}: MarginCoachBannerProps) {
  const [customRateInput, setCustomRateInput] = useState<Record<string, string>>({});
  const [rateCheckExpanded, setRateCheckExpanded] = useState(false);
  const [rateCheckDismissed, setRateCheckDismissed] = useState(false);

  const activeEval = whatIfEvaluation ?? evaluation;
  const hasLines = activeEval.lines.length > 0;

  const lightStyles = !hasLines
    ? {
        rail: 'border-l-blue-500/80',
        surface: 'glass-panel',
        pill: 'bg-white/75 text-slate-700 border-white/90',
        profitColor: 'text-slate-900',
        icon: <ShieldCheck className="h-4 w-4 text-blue-600" />,
        label: 'Margin Guard · Ready',
      }
    : {
        GREEN: {
          rail: 'border-l-emerald-500',
          surface: 'glass-panel',
          pill: 'bg-emerald-50/90 text-emerald-800 border-emerald-200',
          profitColor: 'text-emerald-700',
          icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
          label: `GREEN · >= ${activeEval.minMarginFloorPct.toFixed(0)}% Floor`,
        },
        AMBER: {
          rail: 'border-l-amber-500',
          surface: 'glass-panel',
          pill: 'bg-amber-50/90 text-amber-800 border-amber-200',
          profitColor: 'text-amber-700',
          icon: <AlertTriangle className="h-4 w-4 text-amber-600" />,
          label: `AMBER · Below ${activeEval.minMarginFloorPct.toFixed(0)}% Floor`,
        },
        RED: {
          rail: 'border-l-rose-500',
          surface: 'glass-panel',
          pill: 'bg-rose-50/90 text-rose-800 border-rose-200',
          profitColor: 'text-rose-700',
          icon: <ShieldAlert className="h-4 w-4 text-rose-600" />,
          label: 'RED · Negative Margin',
        },
      }[activeEval.trafficLight];

  return (
    <div className="space-y-2.5">
      {/* Margin Guard Hero Band */}
      <section className={`rounded-2xl border-l-4 p-4 transition-colors ${lightStyles.surface} ${lightStyles.rail}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${lightStyles.pill}`}
            >
              {lightStyles.icon}
              {lightStyles.label}
            </span>
            <span className="text-xs text-slate-600">
              Margin (markup on cost) · seller only
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Input tax credit not modeled
          </span>
        </div>

        {hasLines ? (
          <>
            <div className="mt-3.5 grid grid-cols-2 gap-3 lg:grid-cols-12">
              <div className="glass-sub col-span-2 rounded-xl px-3.5 py-2.5 lg:col-span-4">
                <div className="text-[11px] font-medium text-slate-600">
                  Margin (markup on cost){whatIfEvaluation ? ' · What-If' : ''}
                </div>
                <div className={`mt-0.5 flex items-baseline gap-2 tabular-nums ${lightStyles.profitColor}`}>
                  <span className="text-2xl font-extrabold tracking-tight">
                    {formatINR(activeEval.netProfit, 0)}
                  </span>
                  <span className="text-xs font-bold">
                    ({activeEval.marginPct.toFixed(1)}%)
                  </span>
                </div>
              </div>

              <div className="glass-sub rounded-xl px-3 py-2.5 lg:col-span-2">
                <div className="text-[11px] text-slate-600">Total Cost (Excl. GST)</div>
                <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                  {formatINR(activeEval.totalCost, 0)}
                </div>
              </div>

              <div className="glass-sub rounded-xl px-3 py-2.5 lg:col-span-3">
                <div className="text-[11px] text-slate-600">
                  Floor ({activeEval.minMarginFloorPct.toFixed(0)}% markup)
                </div>
                <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                  {formatINR(activeEval.floor, 0)} + GST
                </div>
              </div>

              <div className="col-span-2 rounded-xl border border-blue-200/80 bg-blue-50/65 backdrop-blur-md px-3 py-2.5 lg:col-span-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-blue-800">
                    Safe Max Discount
                  </span>
                  {onApplySafeCounter && activeEval.isFloorBreached && (
                    <button
                      type="button"
                      onClick={() =>
                        onApplySafeCounter(
                          activeEval.maxSafeDiscountPct,
                          activeEval.maxSafeDiscountAmount
                        )
                      }
                      title="Snap discount to safe ceiling"
                      className="inline-flex items-center gap-0.5 rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white transition hover:bg-blue-700"
                    >
                      Snap
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-slate-900 tabular-nums">
                  {activeEval.maxSafeDiscountPct.toFixed(2)}% ({formatINR(activeEval.maxSafeDiscountAmount, 0)})
                </div>
                <div className="text-[11px] text-slate-600 tabular-nums">
                  {formatINR(activeEval.counterOfferWithGst, 0)} incl. GST floor
                </div>
              </div>
            </div>

            {/* Seller-only Margin Whisper Bar */}
            <div
              className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
                activeEval.trafficLight === 'RED'
                  ? 'border-rose-200 bg-rose-50/90 text-rose-900'
                  : activeEval.trafficLight === 'AMBER'
                  ? 'border-amber-200 bg-amber-50/90 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50/85 text-emerald-900'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  Margin Whisper ({activeEval.trafficLight}):
                </span>
                <span>
                  {whatIfEvaluation
                    ? `${whatIfLabel ?? 'What-if preview'} → Margin ${activeEval.marginPct.toFixed(1)}% (Profit ${formatINR(activeEval.netProfit, 0)}). Quote unchanged.`
                    : activeEval.isFloorBreached
                    ? `Margin ${activeEval.marginPct.toFixed(1)}% is below your ${activeEval.minMarginFloorPct.toFixed(0)}% floor (${formatINR(activeEval.floor, 0)} + GST).`
                    : `Healthy margin at ${activeEval.marginPct.toFixed(1)}% (safe discount headroom: ${activeEval.maxSafeDiscountPct.toFixed(1)}%).`}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {whatIfEvaluation && onClearWhatIf && (
                  <button
                    type="button"
                    onClick={onClearWhatIf}
                    className="rounded-md border border-slate-300 bg-white/85 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-white"
                  >
                    Dismiss What-If
                  </button>
                )}
                {activeEval.isFloorBreached && onApplySafeCounter && (
                  <button
                    type="button"
                    onClick={() =>
                      onApplySafeCounter(
                        activeEval.maxSafeDiscountPct,
                        activeEval.maxSafeDiscountAmount
                      )
                    }
                    className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-amber-700"
                  >
                    Apply Safe Counter (Max {activeEval.maxSafeDiscountPct.toFixed(1)}%)
                  </button>
                )}
              </div>
            </div>

            <MarginGaugeBar evaluation={activeEval} />
          </>
        ) : (
          <div className="glass-sub mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              Margin Guard watches every quote against your cost floor + GST split in real time.
            </span>
            <span className="text-[11px] text-slate-500">
              Speak, type, or pick a scenario to start
            </span>
          </div>
        )}

        {evaluation.hasMissingCosts && (
          <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-1.5 text-xs font-semibold text-amber-900">
            Profit counted on {evaluation.countedLines} of {evaluation.totalLines}{' '}
            lines. Add missing costs.
          </div>
        )}

        {appliedInterpretation && (
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/90 px-2.5 py-1 text-xs font-semibold text-blue-800">
            {appliedInterpretation}
          </div>
        )}

        {evaluation.marginCheckAdvisory && (
          <div
            className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              evaluation.marginCheckAdvisory.light === 'RED'
                ? 'border-rose-200 bg-rose-50/90 text-rose-900'
                : evaluation.marginCheckAdvisory.light === 'AMBER'
                ? 'border-amber-200 bg-amber-50/90 text-amber-900'
                : 'border-emerald-200 bg-emerald-50/90 text-emerald-900'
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
                  className="shrink-0 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-blue-700"
                >
                  Apply Safe Counter ({formatINR(evaluation.counterOfferWithGst, 0)})
                </button>
              )}
          </div>
        )}
      </section>

      {/* Dismissible Stale Rate Check Pill */}
      {staleItems.length > 0 && !rateCheckDismissed && (
        <div className="glass-panel rounded-xl border-amber-200/80 bg-amber-50/75 px-3.5 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              <span>
                {staleItems.length} item{staleItems.length > 1 ? 's' : ''} rate &gt;7d old (
                {staleItems.map((i) => i.sku).join(', ')})
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onUpdateAllStaleRates}
                className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-amber-700"
              >
                Mark Same
              </button>
              <button
                type="button"
                onClick={() => setRateCheckExpanded((v) => !v)}
                className="rounded-md border border-amber-300 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition hover:bg-white"
              >
                {rateCheckExpanded ? 'Hide' : 'Review'}
              </button>
              <button
                type="button"
                onClick={() => setRateCheckDismissed(true)}
                aria-label="Dismiss rate check"
                className="rounded-md px-1.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
              >
                ✕
              </button>
            </div>
          </div>

          {rateCheckExpanded && (
            <div className="mt-2.5 space-y-2 border-t border-amber-200/80 pt-2.5">
              {staleItems.map((item) => {
                const lastHist = item.rateHistory[item.rateHistory.length - 1];
                return (
                  <div
                    key={item.sku}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white/85 px-3 py-2 text-xs"
                  >
                    <div className="text-slate-900">
                      <span className="font-semibold">{item.name}</span> was{' '}
                      <strong className="tabular-nums">{formatINR(item.sellPrice, 0)}</strong> on{' '}
                      <span className="tabular-nums">{item.ratesUpdatedAt}</span>. Same, increased or
                      reduced?
                      {lastHist && (
                        <span className="ml-2 inline-flex items-center gap-0.5 text-[11px] text-slate-600">
                          {lastHist.direction === 'up' && (
                            <TrendingUp className="h-3 w-3 text-rose-600" />
                          )}
                          {lastHist.direction === 'down' && (
                            <TrendingDown className="h-3 w-3 text-emerald-600" />
                          )}
                          {lastHist.direction === 'same' && (
                            <Minus className="h-3 w-3 text-slate-500" />
                          )}
                          {lastHist.direction}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRateDecision(item.sku, 'same')}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        Same
                      </button>
                      <button
                        type="button"
                        onClick={() => onRateDecision(item.sku, 'up', { percent: 5 })}
                        className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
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
                        className="w-20 rounded-md border border-slate-300 px-2 py-1 text-[11px] tabular-nums"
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
                        className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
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
