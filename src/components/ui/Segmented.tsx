'use client';

import React from 'react';
import { cn } from '@/lib/cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  title?: string;
}

export default function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: {
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'neu-track inline-flex rounded-xl p-0.5 text-xs font-bold',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.title}
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'min-h-[44px] sm:min-h-[36px] rounded-[10px] px-3 py-1.5 transition-all duration-200 active:scale-[0.98]',
              active
                ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_6px_16px_-2px_rgba(79,70,229,0.42),inset_0_1px_0_rgba(255,255,255,0.4)]'
                : 'text-slate-600 hover:text-indigo-700'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
