'use client';

import React from 'react';
import { formatINR, QuoteEvaluation } from '@/lib/marginEngine';

interface GrandTotalBarProps {
  evaluation: QuoteEvaluation;
}

export default function GrandTotalBar({ evaluation }: GrandTotalBarProps) {
  if (evaluation.lines.length === 0) return null;

  const isB2B = evaluation.quoteMode === 'B2B_PROJECT';
  const label = isB2B
    ? 'Estimate total'
    : evaluation.taxInclusive
    ? 'Grand Total (incl. GST)'
    : 'Grand Total (excl. GST)';

  return (
    <>
      {/* Desktop prominent card on the right */}
      <aside
        aria-live="polite"
        className="hidden lg:flex glass-panel rounded-2xl border-t-[3px] border-t-blue-600 px-4 py-3 items-center justify-between gap-4"
      >
        <div>
          <div className="text-xs font-semibold text-slate-600">{label}</div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            Taxable {formatINR(evaluation.taxableTotal, 0)} · GST {formatINR(evaluation.totalGst, 0)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xl font-extrabold tracking-tight text-slate-900 tabular-nums">
            {formatINR(evaluation.grandTotal, 2)}
          </div>
          {!isB2B && (
            <div className="text-[11px] font-bold text-emerald-700 tabular-nums">
              Final Price: {formatINR(evaluation.grandTotal, 0)} | Your Profit:{' '}
              {formatINR(evaluation.netProfit, 0)}
            </div>
          )}
        </div>
      </aside>

      {/* Mobile sticky bottom bar respecting safe-area-inset-bottom */}
      <div
        aria-live="polite"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200/90 bg-white/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-xl shadow-[0_-4px_20px_rgba(15,23,42,0.08)] lg:hidden"
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-600 truncate">{label}</div>
            {!isB2B && (
              <div className="text-[11px] font-bold text-emerald-700 truncate tabular-nums">
                Profit: {formatINR(evaluation.netProfit, 0)} ({evaluation.marginPct.toFixed(1)}%)
              </div>
            )}
          </div>
          <div className="text-right shrink-0">
            <div className="text-base font-extrabold text-slate-900 tabular-nums">
              {formatINR(evaluation.grandTotal, 0)}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
