'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { QuoteEvaluation } from '@/lib/marginEngine';
import Pill from '@/components/ui/Pill';
import Button from '@/components/ui/Button';

interface MarginWhisperProps {
  evaluation: QuoteEvaluation;
  whatIfLabel?: string | null;
  onClearWhatIf?: () => void;
  onApplySafeCounter?: (maxSafeDiscountPct: number, maxSafeDiscountAmount: number) => void;
}

export default function MarginWhisper({
  evaluation,
  whatIfLabel,
  onClearWhatIf,
  onApplySafeCounter,
}: MarginWhisperProps) {
  if (evaluation.lines.length === 0) return null;

  const isBreached = evaluation.isFloorBreached;
  const zeroSafeDiscount = evaluation.maxSafeDiscountPct <= 0;

  const tone =
    evaluation.trafficLight === 'RED'
      ? 'red'
      : evaluation.trafficLight === 'AMBER'
      ? 'amber'
      : 'green';

  const Icon =
    evaluation.trafficLight === 'RED'
      ? ShieldAlert
      : evaluation.trafficLight === 'AMBER'
      ? AlertTriangle
      : CheckCircle2;

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 text-xs ${
        tone === 'red'
          ? 'border-rose-200 bg-rose-50/90 text-rose-950'
          : tone === 'amber'
          ? 'border-amber-200 bg-amber-50/90 text-amber-950'
          : 'border-emerald-200 bg-emerald-50/85 text-emerald-950'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={tone}>
            <Icon className="h-3.5 w-3.5" />
            {evaluation.trafficLight}
          </Pill>
          <span className="font-semibold tabular-nums">
            Margin (markup on cost): {evaluation.marginPct.toFixed(1)}% | Floor:{' '}
            {evaluation.minMarginFloorPct.toFixed(0)}%
          </span>
          {whatIfLabel && (
            <span className="rounded bg-white/80 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {whatIfLabel} (preview)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {whatIfLabel && onClearWhatIf && (
            <Button variant="outline" size="sm" onClick={onClearWhatIf}>
              Dismiss What-If
            </Button>
          )}
          {isBreached && onApplySafeCounter && (
            <Button
              variant="secondary"
              size="sm"
              disabled={zeroSafeDiscount}
              onClick={() =>
                onApplySafeCounter(
                  evaluation.maxSafeDiscountPct,
                  evaluation.maxSafeDiscountAmount
                )
              }
              className="bg-amber-600 hover:bg-amber-700"
            >
              Apply Safe Counter (Max {Math.max(0, evaluation.maxSafeDiscountPct).toFixed(1)}%)
            </Button>
          )}
        </div>
      </div>

      {isBreached && zeroSafeDiscount && (
        <p className="mt-1.5 text-[11px] font-semibold text-rose-800">
          Price is already below your floor. Raise the price or lower the floor.
        </p>
      )}
    </div>
  );
}
