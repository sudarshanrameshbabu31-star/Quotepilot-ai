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
}

export default function MarginCoachBanner({
  evaluation,
  staleItems,
  appliedInterpretation,
  onRateDecision,
  onUpdateAllStaleRates,
}: MarginCoachBannerProps) {
  const [customRateInput, setCustomRateInput] = useState<Record<string, string>>({});
  const [rateCheckExpanded, setRateCheckExpanded] = useState(false);
  const [rateCheckDismissed, setRateCheckDismissed] = useState(false);

  const lightStyles = {
    GREEN: {
      container: 'border-emerald-300 bg-emerald-50 text-emerald-950',
      badge: 'bg-emerald-600 text-white',
      icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
      label: 'GREEN · Above Floor + 5 pts',
    },
    YELLOW: {
      container: 'border-amber-300 bg-amber-50 text-amber-950',
      badge: 'bg-amber-500 text-white',
      icon: <AlertTriangle className="h-5 w-5 text-amber-600" />,
      label: 'YELLOW · At Floor to +5 pts',
    },
    RED: {
      container: 'border-rose-300 bg-rose-50 text-rose-950',
      badge: 'bg-rose-600 text-white',
      icon: <ShieldAlert className="h-5 w-5 text-rose-600" />,
      label: 'RED · Below Cost Floor',
    },
  }[evaluation.trafficLight];

  const hasLines = evaluation.lines.length > 0;

  return (
    <div className="space-y-3">
      {/* Margin & Profit Panel */}
      <div className={`rounded-xl border p-4 shadow-sm ${lightStyles.container}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {lightStyles.icon}
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${lightStyles.badge}`}>
              {lightStyles.label}
            </span>
            <span className="text-xs font-medium opacity-80">
              Markup on cost basis (advisory only)
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-600">
            Input tax credit not modeled
          </span>
        </div>

        {hasLines ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg bg-white/85 p-2.5">
              <div className="text-[11px] text-slate-500">
                Your profit after expenses
              </div>
              <div className="text-base font-bold text-slate-900">
                {formatINR(evaluation.profit, 0)} (
                {(evaluation.profitPctOnCost * 100).toFixed(1)}%)
              </div>
            </div>
            <div className="rounded-lg bg-white/85 p-2.5">
              <div className="text-[11px] text-slate-500">Total Cost (Excl. GST)</div>
              <div className="text-sm font-bold text-slate-900">
                {formatINR(evaluation.totalCost, 0)}
              </div>
            </div>
            <div className="rounded-lg bg-white/85 p-2.5">
              <div className="text-[11px] text-slate-500">
                Floor ({(evaluation.minMarginPct * 100).toFixed(0)}% markup)
              </div>
              <div className="text-sm font-bold text-slate-900">
                {formatINR(evaluation.floor, 0)} + GST
              </div>
            </div>
            <div className="rounded-lg bg-white/85 p-2.5">
              <div className="text-[11px] text-slate-500">Counter-Offer (₹10 ceil)</div>
              <div className="text-sm font-bold text-slate-900">
                {formatINR(evaluation.counterOfferPreGst, 0)} + GST
              </div>
              <div className="text-[10px] text-slate-500">
                ({formatINR(evaluation.counterOfferWithGst, 0)} incl. GST)
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-700">
            Add items or speak a quote to calculate job cost, markup, and GST.
          </p>
        )}

        {evaluation.hasMissingCosts && (
          <div className="mt-2 rounded-lg border border-amber-300 bg-amber-100/80 px-3 py-1.5 text-xs font-semibold text-amber-950">
            Profit counted on {evaluation.countedLines} of {evaluation.totalLines}{' '}
            lines. Add missing costs.
          </div>
        )}

        {appliedInterpretation && (
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-800">
            {appliedInterpretation}
          </div>
        )}

        {evaluation.marginCheckAdvisory && (
          <div className="mt-2.5 rounded-lg border border-slate-300 bg-white/90 px-3 py-2 text-xs text-slate-800">
            <span className="font-bold uppercase text-indigo-700">
              Margin Check ({evaluation.marginCheckAdvisory.light}):{' '}
            </span>
            {evaluation.marginCheckAdvisory.message}
          </div>
        )}
      </div>

      {/* Compact Single-Line Dismissible Rate Check Pill (expandable) */}
      {staleItems.length > 0 && !rateCheckDismissed && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
              <Clock className="h-3.5 w-3.5 text-amber-700" />
              <span>
                {staleItems.length} item{staleItems.length > 1 ? 's' : ''} rate &gt;7d old (
                {staleItems.map((i) => i.sku).join(', ')})
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onUpdateAllStaleRates}
                className="rounded-md bg-amber-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-amber-800"
              >
                Mark Same
              </button>
              <button
                type="button"
                onClick={() => setRateCheckExpanded((v) => !v)}
                className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
              >
                {rateCheckExpanded ? 'Hide' : 'Review'}
              </button>
              <button
                type="button"
                onClick={() => setRateCheckDismissed(true)}
                aria-label="Dismiss rate check"
                className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-100"
              >
                ✕
              </button>
            </div>
          </div>
          {rateCheckExpanded && (
            <div className="mt-2 space-y-2 border-t border-amber-200 pt-2">
            {staleItems.map((item) => {
              const lastHist = item.rateHistory[item.rateHistory.length - 1];
              return (
                <div
                  key={item.sku}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">
                      {item.name}
                    </span>{' '}
                    was <strong>{formatINR(item.sellPrice, 0)}</strong> on{' '}
                    {item.ratesUpdatedAt}. Same, increased or reduced?
                    {lastHist && (
                      <span className="ml-2 inline-flex items-center gap-0.5 text-[11px] text-slate-500">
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
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onRateDecision(item.sku, 'same')}
                      className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Same
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRateDecision(item.sku, 'up', { percent: 5 })
                      }
                      className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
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
                      className="w-20 rounded border border-slate-300 px-1.5 py-1 text-[11px]"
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
                      className="rounded bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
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
