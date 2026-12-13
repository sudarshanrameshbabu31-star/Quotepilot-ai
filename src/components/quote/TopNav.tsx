'use client';

import React from 'react';
import {
  ChevronDown,
  KeyRound,
  Menu,
  Moon,
  ShieldCheck,
  SquarePen,
  Sun,
  Trash2,
  Undo2,
} from 'lucide-react';
import { QuoteMode } from '@/data/catalog';
import Segmented from '@/components/ui/Segmented';

interface TopNavProps {
  quoteMode: QuoteMode;
  onSwitchQuoteMode: (mode: QuoteMode) => void;
  sessionApiKey: string;
  sessionSarvamKey: string;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onOpenApiKeys: () => void;
  onUndo: () => void;
  undoCount: number;
  onClearData: () => void;
  menuRef: React.RefObject<HTMLDivElement | null>;
  historySidebarOpen: boolean;
  onToggleHistorySidebar: () => void;
  historyCount: number;
  historyRecordingEnabled: boolean;
  onToggleHistoryRecording: () => void;
  onNewChat: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export default function TopNav({
  quoteMode,
  onSwitchQuoteMode,
  sessionApiKey,
  sessionSarvamKey,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onOpenApiKeys,
  onUndo,
  undoCount,
  onClearData,
  menuRef,
  historySidebarOpen,
  onToggleHistorySidebar,
  historyCount,
  historyRecordingEnabled,
  onToggleHistoryRecording,
  onNewChat,
  theme,
  onToggleTheme,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/85 bg-gradient-to-r from-white/70 via-indigo-50/55 to-sky-50/65 dark:border-white/15 dark:from-slate-900/80 dark:via-indigo-950/70 dark:to-slate-900/80 text-slate-900 backdrop-blur-2xl backdrop-saturate-200 shadow-[0_10px_34px_-6px_rgba(37,99,235,0.14),inset_0_-1px_0_rgba(255,255,255,0.75)] dark:shadow-[0_10px_34px_-6px_rgba(2,6,23,0.65),inset_0_-1px_0_rgba(255,255,255,0.1)]">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onToggleHistorySidebar}
            aria-expanded={historySidebarOpen}
            aria-label={historySidebarOpen ? 'Hide chat history' : 'Show chat history'}
            title={historySidebarOpen ? 'Hide history' : 'Show history'}
            className={`relative min-h-[44px] w-[44px] sm:min-h-[38px] sm:w-[38px] inline-flex items-center justify-center rounded-xl transition-all duration-200 ${
              historySidebarOpen
                ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_6px_18px_-3px_rgba(79,70,229,0.45),inset_0_1px_0_rgba(255,255,255,0.4)]'
                : 'neu-btn text-slate-800 hover:text-indigo-700'
            }`}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={historySidebarOpen ? 'text-white' : 'text-indigo-600'}
            >
              <rect x="3" y="4" width="18" height="16" rx="4" />
              <path d="M9.5 4v16" />
              <path d="M5.75 9.5h1.5" />
              <path d="M5.75 13h1.5" />
              <path d="M13 9.5h4.5" />
              <path d="M13 13.5h3" />
            </svg>
            {historyCount > 0 && (
              <span
                className={`absolute -top-1 -right-1 min-w-[16px] h-4 rounded-full px-1 flex items-center justify-center text-[9px] font-bold tabular-nums shadow-sm ${
                  historySidebarOpen
                    ? 'bg-white text-indigo-700'
                    : 'bg-indigo-600 text-white'
                }`}
              >
                {historyCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseMenu();
              onNewChat();
            }}
            aria-label="New chat"
            title="New chat"
            className="neu-btn min-h-[44px] w-[44px] sm:min-h-[38px] sm:w-[38px] inline-flex items-center justify-center rounded-xl text-indigo-600 hover:text-indigo-700"
          >
            <SquarePen className="h-4 w-4" />
          </button>

          <svg
            width="38"
            height="38"
            viewBox="0 0 38 38"
            fill="none"
            aria-hidden="true"
            className="shrink-0 drop-shadow-[0_6px_14px_rgba(79,70,229,0.34)]"
          >
            <defs>
              <linearGradient id="bqSquircleGrad" x1="2" y1="2" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                <stop stopColor="#0EA5E9" />
                <stop offset="0.38" stopColor="#2563EB" />
                <stop offset="0.72" stopColor="#4F46E5" />
                <stop offset="1" stopColor="#9333EA" />
              </linearGradient>
              <linearGradient id="bqGlassSheen" x1="4" y1="2" x2="26" y2="28" gradientUnits="userSpaceOnUse">
                <stop stopColor="#FFFFFF" stopOpacity="0.45" />
                <stop offset="0.6" stopColor="#FFFFFF" stopOpacity="0.06" />
                <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>
            <rect x="2" y="2" width="34" height="34" rx="10.5" fill="url(#bqSquircleGrad)" />
            <rect x="2" y="2" width="34" height="34" rx="10.5" fill="url(#bqGlassSheen)" />
            <rect
              x="2.6"
              y="2.6"
              width="32.8"
              height="32.8"
              rx="10"
              stroke="white"
              strokeOpacity="0.45"
              strokeWidth="1.2"
            />
            {/* Speech-quote bubble with voice waveform bars */}
            <path
              d="M11 14.5C11 11.4624 13.4624 9 16.5 9H21.5C24.5376 9 27 11.4624 27 14.5V19.5C27 22.5376 24.5376 25 21.5 25H16.2L11.6 28.4C11.28 28.64 10.82 28.41 10.82 28.01L11 24.2C11 23.1 11 21.1 11 19.5V14.5Z"
              fill="white"
              fillOpacity="0.96"
            />
            <line x1="15.2" y1="15.2" x2="15.2" y2="19.2" stroke="#4F46E5" strokeWidth="2.1" strokeLinecap="round" />
            <line x1="19" y1="13" x2="19" y2="21.4" stroke="#2563EB" strokeWidth="2.1" strokeLinecap="round" />
            <line x1="22.8" y1="14.6" x2="22.8" y2="19.8" stroke="#7C3AED" strokeWidth="2.1" strokeLinecap="round" />
            {/* AI Sparkle accent */}
            <path
              d="M30 6.5L30.8 8.7L33 9.5L30.8 10.3L30 12.5L29.2 10.3L27 9.5L29.2 8.7L30 6.5Z"
              fill="#FDE047"
            />
          </svg>
          <div>
            <h1 className="bg-gradient-to-r from-slate-900 via-indigo-900 to-blue-800 dark:from-white dark:via-indigo-200 dark:to-sky-300 bg-clip-text text-base font-extrabold tracking-tight text-transparent sm:text-lg">
              BolQuote AI
            </h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-600">
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
              No audio stored. Keys stay in sessionStorage.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="neu-btn min-h-[44px] w-[44px] sm:min-h-[38px] sm:w-[38px] inline-flex items-center justify-center rounded-xl text-slate-800 hover:text-indigo-700"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-600" />
            )}
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={onToggleMenu}
              className={`min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-200 ${
                menuOpen
                  ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_6px_18px_-3px_rgba(79,70,229,0.45),inset_0_1px_0_rgba(255,255,255,0.4)]'
                  : 'neu-btn text-slate-800 hover:text-indigo-700'
              }`}
            >
              <Menu className="h-4 w-4" />
              <span>Menu</span>
              <ChevronDown
                className={`h-3.5 w-3.5 opacity-70 transition-transform duration-200 ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="glass-popover thin-scroll absolute right-0 top-12 z-40 w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-5rem)] overflow-y-auto rounded-2xl p-4 text-slate-900 ring-1 ring-slate-900/5"
              >
                <div className="mb-3 space-y-2 border-b border-white/70 pb-3">
                  <div className="glass-sub flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900">Quote Mode</div>
                      <div className="text-[10px] text-slate-500">
                        {quoteMode === 'B2B_PROJECT' ? 'B2B Project' : 'B2C Retail'}
                      </div>
                    </div>
                    <Segmented
                      ariaLabel="Quote mode"
                      value={quoteMode}
                      onChange={onSwitchQuoteMode}
                      options={[
                        { value: 'B2C_FAST', label: 'B2C' },
                        { value: 'B2B_PROJECT', label: 'B2B' },
                      ]}
                    />
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMenu();
                      onOpenApiKeys();
                    }}
                    className="neu-btn w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 hover:text-indigo-700"
                  >
                    <span className="inline-flex items-center gap-2">
                      <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
                      <span>API Keys</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-600">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          sessionApiKey || sessionSarvamKey
                            ? 'bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.7)]'
                            : 'bg-indigo-300'
                        }`}
                      />
                      {sessionApiKey || sessionSarvamKey ? 'Configured' : 'Key not set'}
                    </span>
                  </button>
                </div>

                <div>
                  <div className="glass-sub flex items-center justify-between gap-2 rounded-xl px-3 py-2.5">
                    <div>
                      <div className="text-xs font-bold text-slate-900">History Recording</div>
                      <div className="text-[10px] text-slate-500">
                        {historyRecordingEnabled
                          ? 'Saving revisions & chat history'
                          : 'Paused (temporary chat mode)'}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={historyRecordingEnabled}
                      onClick={onToggleHistoryRecording}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                        historyRecordingEnabled
                          ? 'border border-blue-200 bg-blue-600 text-white shadow-sm'
                          : 'border border-slate-300 bg-white/80 text-slate-600'
                      }`}
                    >
                      {historyRecordingEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/70 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      onUndo();
                      onCloseMenu();
                    }}
                    disabled={undoCount === 0}
                    className="neu-btn min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 disabled:opacity-40"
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
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-300/80 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-700 shadow-[0_4px_12px_rgba(220,38,38,0.12),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-md transition hover:bg-red-500/25 active:scale-[0.98]"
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
