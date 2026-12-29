'use client';

import React, { useEffect, useRef } from 'react';
import { CheckCircle2, KeyRound, X } from 'lucide-react';

export const SESSION_SARVAM_KEY_STORAGE = 'bolquote_sarvam_api_key';

interface ApiKeysModalProps {
  open: boolean;
  serverConfigured: boolean;
  sarvamKey: string;
  onChangeSarvamKey: (val: string) => void;
  onClearKeys: () => void;
  onClose: () => void;
}

export default function ApiKeysModal({
  open,
  serverConfigured,
  sarvamKey,
  onChangeSarvamKey,
  onClearKeys,
  onClose,
}: ApiKeysModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const sarvamInputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => {
      sarvamInputRef.current?.focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const hasSarvam = sarvamKey.trim().length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="api-keys-modal-title"
        className="w-full max-w-md rounded-2xl border border-white/85 bg-white/95 p-5 text-slate-900 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28)] backdrop-blur-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-600" />
            <h2 id="api-keys-modal-title" className="text-sm font-bold text-slate-900">
              Sarvam AI Configuration
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sarvam AI modal"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className={`mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
            serverConfigured
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            {serverConfigured
              ? 'Server Sarvam AI configured — ready to use without entering any key.'
              : 'Server Sarvam key not detected — enter an optional session key below or use the built-in fallback.'}
          </span>
        </div>

        <p className="mt-3 text-xs text-slate-600 leading-relaxed">
          Optional BYOK override: stored only in <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">sessionStorage</code> for this browser tab. Never saved to disk, database, or git.
        </p>

        <div className="mt-4 space-y-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="modal-sarvam-api-key"
                className="text-xs font-bold text-slate-800"
              >
                Optional Sarvam Session Key
              </label>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  hasSarvam
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-100 text-slate-700'
                }`}
              >
                {hasSarvam ? 'Session key active' : serverConfigured ? 'Using server key' : 'Not set'}
              </span>
            </div>
            <input
              ref={sarvamInputRef}
              id="modal-sarvam-api-key"
              type="password"
              autoComplete="off"
              value={sarvamKey}
              onChange={(e) => onChangeSarvamKey(e.target.value)}
              placeholder="Optional Sarvam subscription key..."
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-200/80 pt-3">
          <button
            type="button"
            onClick={onClearKeys}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
