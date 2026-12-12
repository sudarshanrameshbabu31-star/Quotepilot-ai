'use client';

import React from 'react';
import { cn } from '@/lib/cn';

export type PillTone = 'green' | 'amber' | 'red' | 'blue' | 'neutral';

const TONE_CLASSES: Record<PillTone, string> = {
  green: 'border-emerald-200 bg-emerald-50/90 text-emerald-800',
  amber: 'border-amber-200 bg-amber-50/90 text-amber-900',
  red: 'border-rose-200 bg-rose-50/90 text-rose-800',
  blue: 'border-blue-200 bg-blue-50/90 text-blue-800',
  neutral: 'border-slate-200 bg-white/85 text-slate-700',
};

export default function Pill({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: PillTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold whitespace-nowrap',
        TONE_CLASSES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
