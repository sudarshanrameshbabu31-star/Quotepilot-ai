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
    <aside
      aria-live="polite"
      className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-t-[3px] border-t-indigo-600 px-4 py-3"
    >
      <div className="min-w-0">
        <div className="text-xs font-semibold text-slate-600">{label}</div>
        <div className="text-[11px] text-slate-500 tabular-nums">
          Taxable {formatINR(evaluation.taxableTotal, 0)} · GST {formatINR(evaluation.totalGst, 0)}
        </div>
      </div>
      <div className="text-right">
        <div className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl tabular-nums">
          {formatINR(evaluation.grandTotal, 2)}
        </div>
        {!isB2B && (
          <div className="text-[11px] font-bold text-emerald-700 tabular-nums">
            Final Price: {formatINR(evaluation.grandTotal, 0)} | Your Profit:{' '}
            {formatINR(evaluation.netProfit, 0)} ({evaluation.marginPct.toFixed(1)}%)
          </div>
        )}
      </div>
    </aside>
  );
}
