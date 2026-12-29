'use client';

import React from 'react';
import {
  ChevronDown,
  Cpu,
  KeyRound,
  Menu,
  Moon,
  SlidersHorizontal,
  Sun,
  Trash2,
  Undo2,
} from 'lucide-react';
import { QuoteMode, SellerProfile } from '@/data/catalog';
import Segmented from '@/components/ui/Segmented';

interface TopNavProps {
  activeSeller: SellerProfile;
  quoteMode: QuoteMode;
  onSwitchQuoteMode: (mode: QuoteMode) => void;
  engineMode: 'sarvam' | 'fallback';
  engineReason: string;
  sarvamConfigured: boolean;
  sessionSarvamKey: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onOpenMobileSettings: () => void;
  onOpenApiKeys: () => void;
  onUndo: () => void;
  undoCount: number;
  onClearData: () => void;
  menuRef: React.RefObject<HTMLDivElement | null>;
}

export default function TopNav({
  activeSeller,
  quoteMode,
  onSwitchQuoteMode,
  engineMode,
  engineReason,
  sarvamConfigured,
  sessionSarvamKey,
  theme,
  onToggleTheme,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onOpenMobileSettings,
  onOpenApiKeys,
  onUndo,
  undoCount,
  onClearData,
  menuRef,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/80 bg-white/75 text-slate-900 backdrop-blur-2xl shadow-[0_4px_24px_rgba(15,23,42,0.06)]">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Left: Logo + BolQuote AI */}
        <div className="flex items-center gap-2.5 min-w-0">
          <svg
            width="32"
            height="32"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="2" y="3" width="20" height="22" rx="3" fill="#1D4ED8" />
            <rect x="6" y="3" width="16" height="22" rx="2" fill="#2563EB" />
            <line x1="9" y1="9" x2="18" y2="9" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="9" y1="13.5" x2="18" y2="13.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="9" y1="18" x2="14.5" y2="18" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="22" cy="21" r="5" fill="#0F172A" />
            <path d="M20 21l1.4 1.4 2.6-2.8" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg truncate">
                BolQuote AI
              </h1>
              <span className="hidden md:inline-block rounded-lg border border-white/85 bg-white/65 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm">
                {activeSeller.name}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 lg:hidden truncate">
              Voice-first business assistant
            </p>
          </div>
        </div>

        {/* Mobile Right: One Settings/Menu Button */}
        <button
          type="button"
          onClick={onOpenMobileSettings}
          aria-label="Open settings and menu"
          className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-white/85 bg-white/75 px-3 text-xs font-semibold text-slate-800 shadow-sm"
        >
          <SlidersHorizontal className="h-5 w-5 text-indigo-600" />
        </button>

        {/* Desktop Right Controls */}
        <div className="hidden lg:flex items-center gap-2">
          <Segmented
            ariaLabel="Quote mode"
            value={quoteMode}
            onChange={onSwitchQuoteMode}
            options={[
              { value: 'B2C_FAST', label: 'B2C' },
              { value: 'B2B_PROJECT', label: 'B2B' },
            ]}
          />

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-white/85 bg-white/70 px-2.5 text-slate-800 shadow-sm hover:bg-white"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-500" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-600" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseMenu();
              onOpenApiKeys();
            }}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-white/85 bg-white/70 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm backdrop-blur-xl transition hover:bg-white"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                sarvamConfigured || sessionSarvamKey ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
            <KeyRound className="h-3.5 w-3.5 text-blue-600" />
            <span>{sarvamConfigured ? 'Sarvam Ready' : 'Sarvam Key'}</span>
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={onToggleMenu}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-white/85 bg-white/70 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm backdrop-blur-xl transition hover:bg-white"
            >
              <Menu className="h-4 w-4" />
              <span>Menu</span>
              <ChevronDown
                className={`h-3.5 w-3.5 opacity-70 transition-transform ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-12 z-40 w-72 rounded-2xl border border-white/85 bg-white/95 p-4 text-slate-900 backdrop-blur-2xl shadow-2xl ring-1 ring-slate-900/5"
              >
                <div className="glass-sub rounded-xl p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Cpu className="h-3.5 w-3.5 text-blue-600" />
                      {engineMode === 'sarvam' ? 'Sarvam 105B Active' : 'Built-in Fallback'}
                    </span>
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                      {sarvamConfigured || sessionSarvamKey ? 'Cloud Ready' : 'Zero-Key'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {engineMode === 'sarvam'
                      ? 'Saaras v4 + Sarvam 105B + Bulbul v4 Flash.'
                      : `Deterministic fallback (${engineReason}).`}
                  </p>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200/70 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      onUndo();
                      onCloseMenu();
                    }}
                    disabled={undoCount === 0}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Undo{undoCount > 0 ? ` (${undoCount})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearData();
                      onCloseMenu();
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear data
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
