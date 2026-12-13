'use client';

import React from 'react';
import { cn } from '@/lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white border-indigo-400/40 shadow-[0_8px_20px_-4px_rgba(79,70,229,0.45),inset_0_1px_0_rgba(255,255,255,0.38)] hover:brightness-110',
  secondary:
    'bg-gradient-to-b from-slate-800 to-slate-900 text-white border-slate-700/60 shadow-[0_6px_16px_-4px_rgba(15,23,42,0.32),inset_0_1px_0_rgba(255,255,255,0.2)] hover:from-slate-700 hover:to-slate-900',
  outline: 'neu-btn text-slate-800',
  ghost: 'bg-transparent text-slate-700 border-transparent hover:bg-white/50',
  danger:
    'border-rose-300/85 bg-gradient-to-b from-red-500/20 to-rose-500/15 text-red-700 shadow-[0_6px_16px_rgba(225,29,72,0.18),inset_0_1px_0_rgba(255,255,255,0.72)] backdrop-blur-md hover:from-red-500/30 hover:to-rose-500/25',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-xs',
  md: 'min-h-[44px] px-4 py-2 text-xs',
};

export default function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-xl border font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    />
  );
}
