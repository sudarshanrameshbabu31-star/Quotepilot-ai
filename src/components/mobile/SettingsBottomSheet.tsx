'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Moon,
  Sun,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { QuoteMode } from '@/data/catalog';
import { SpeechLocaleChoice } from '@/components/CallTranscriptPanel';

interface SettingsBottomSheetProps {
  open: boolean;
  onClose: () => void;
  quoteMode: QuoteMode;
  onSwitchQuoteMode: (mode: QuoteMode) => void;
  language: SpeechLocaleChoice;
  onLanguageChange: (lang: SpeechLocaleChoice) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  sarvamConfigured: boolean;
  hasSessionKey: boolean;
  onOpenApiKeys: () => void;
  historyCount: number;
  undoCount: number;
  onUndo: () => void;
  onClearData: () => void;
}

export default function SettingsBottomSheet({
  open,
  onClose,
  quoteMode,
  onSwitchQuoteMode,
  language,
  onLanguageChange,
  isMuted,
  onToggleMute,
  theme,
  onToggleTheme,
  sarvamConfigured,
  hasSessionKey,
  onOpenApiKeys,
  historyCount,
  undoCount,
  onUndo,
  onClearData,
}: SettingsBottomSheetProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
      return;
    }
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings and controls"
        className="glass-popover w-full max-w-lg rounded-t-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-slate-900 shadow-2xl transition-transform duration-300"
      >
        {/* Drag Handle */}
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300/90" aria-hidden="true" />

        <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
          <h2 className="text-sm font-bold text-slate-900">Settings &amp; Controls</h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3.5 text-xs max-h-[70vh] overflow-y-auto thin-scroll">
          {/* B2C / B2B Mode */}
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-800">Quote Mode</span>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white/80 p-0.5 font-bold">
              <button
                type="button"
                onClick={() => onSwitchQuoteMode('B2C_FAST')}
                className={`min-h-[38px] rounded-lg px-3 ${
                  quoteMode === 'B2C_FAST' ? 'bg-blue-600 text-white' : 'text-slate-700'
                }`}
              >
                B2C
              </button>
              <button
                type="button"
                onClick={() => onSwitchQuoteMode('B2B_PROJECT')}
                className={`min-h-[38px] rounded-lg px-3 ${
                  quoteMode === 'B2B_PROJECT' ? 'bg-slate-900 text-white' : 'text-slate-700'
                }`}
              >
                B2B
              </button>
            </div>
          </div>

          {/* Language */}
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-800">Language</span>
            <select
              aria-label="Bottom sheet language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as SpeechLocaleChoice)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 font-semibold text-slate-900"
            >
              <option value="auto">Auto</option>
              <option value="en-IN">English</option>
              <option value="ta-IN">Tamil (தமிழ்)</option>
              <option value="hi-IN">Hindi (हिन्दी)</option>
              <option value="te-IN">Telugu (తెలుగు)</option>
              <option value="kn-IN">Kannada (ಕನ್ನಡ)</option>
              <option value="ml-IN">Malayalam (മലയാളം)</option>
              <option value="bn-IN">Bengali (বাংলা)</option>
              <option value="mr-IN">Marathi (मराठी)</option>
              <option value="gu-IN">Gujarati (ગુજરાતી)</option>
              <option value="pa-IN">Punjabi (ਪੰਜਾਬੀ)</option>
              <option value="od-IN">Odia (ଓଡ଼ିଆ)</option>
            </select>
          </div>

          {/* Voice Reply & Theme */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white/85 px-3 font-semibold text-slate-800"
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-blue-600" />}
              {isMuted ? 'Voice: OFF' : 'Voice: ON'}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white/85 px-3 font-semibold text-slate-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4 text-indigo-600" />}
              {theme === 'dark' ? 'Light Theme' : 'Dark Theme'}
            </button>
          </div>

          {/* Sarvam Status */}
          <div className="glass-sub flex items-center justify-between gap-2 rounded-xl p-3">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`h-4 w-4 ${
                  sarvamConfigured || hasSessionKey ? 'text-emerald-600' : 'text-amber-600'
                }`}
              />
              <div>
                <div className="font-bold text-slate-900">
                  {sarvamConfigured
                    ? 'Sarvam AI: Server Ready'
                    : hasSessionKey
                    ? 'Sarvam AI: Session Key'
                    : 'Sarvam AI: Fallback Mode'}
                </div>
                <div className="text-[11px] text-slate-600">
                  Saved quotes &amp; history: {historyCount}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenApiKeys();
              }}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 font-semibold text-white"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Config
            </button>
          </div>

          {/* Undo & Clear Data with Confirmation */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={undoCount === 0}
              onClick={() => {
                onUndo();
                onClose();
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-800 disabled:opacity-40"
            >
              <Undo2 className="h-4 w-4" />
              Undo{undoCount > 0 ? ` (${undoCount})` : ''}
            </button>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 font-semibold text-rose-700"
              >
                <Trash2 className="h-4 w-4" />
                Clear Data
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClearData();
                  setConfirmClear(false);
                  onClose();
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 font-bold text-white"
              >
                Confirm Clear
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
