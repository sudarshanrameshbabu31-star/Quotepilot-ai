'use client';

import React from 'react';
import {
  BookOpen,
  ChevronDown,
  Cpu,
  FileText,
  KeyRound,
  Menu,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Undo2,
} from 'lucide-react';
import { QuoteMode } from '@/data/catalog';
import Segmented from '@/components/ui/Segmented';

export type WorkspaceTabId = 'quote' | 'channel' | 'khata';

interface TopNavProps {
  quoteMode: QuoteMode;
  onSwitchQuoteMode: (mode: QuoteMode) => void;
  engineMode: 'gemini' | 'fallback';
  engineReason: string;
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
  workspaceOpen: boolean;
  activeTab: WorkspaceTabId;
  onOpenSection: (tab: WorkspaceTabId) => void;
  quoteLineCount: number;
  quoteTotalFormatted?: string;
  dealStatus?: string;
  ledgerCount: number;
  totalReceivableFormatted?: string;
  historySidebarOpen: boolean;
  onToggleHistorySidebar: () => void;
  historyCount: number;
  historyRecordingEnabled: boolean;
  onToggleHistoryRecording: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export default function TopNav({
  quoteMode,
  onSwitchQuoteMode,
  engineMode,
  engineReason,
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
  workspaceOpen,
  activeTab,
  onOpenSection,
  quoteLineCount,
  quoteTotalFormatted,
  dealStatus,
  ledgerCount,
  totalReceivableFormatted,
  historySidebarOpen,
  onToggleHistorySidebar,
  historyCount,
  historyRecordingEnabled,
  onToggleHistoryRecording,
  theme,
  onToggleTheme,
}: TopNavProps) {
  const sections: Array<{
    id: WorkspaceTabId;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    badge?: string;
    badgeTone?: 'blue' | 'rose';
  }> = [
    {
      id: 'quote',
      label: 'Quote & Job Costing',
      subtitle:
        quoteLineCount > 0 && quoteTotalFormatted
          ? `${quoteLineCount} item${quoteLineCount === 1 ? '' : 's'} · ${quoteTotalFormatted}`
          : 'Line items, GST & margin coach',
      icon: <FileText className="h-4 w-4 text-blue-600" />,
      badge: quoteLineCount > 0 ? String(quoteLineCount) : undefined,
      badgeTone: 'blue',
    },
    {
      id: 'channel',
      label: 'Deal & WhatsApp',
      subtitle: 'PDF preview, payment QR & delivery',
      icon: <Smartphone className="h-4 w-4 text-blue-600" />,
      badge: dealStatus && dealStatus !== 'DRAFT' ? dealStatus : undefined,
      badgeTone: 'blue',
    },
    {
      id: 'khata',
      label: `Customer Dues (${ledgerCount})`,
      subtitle: 'Pending balances & khata ledger',
      icon: <BookOpen className="h-4 w-4 text-blue-600" />,
      badge: totalReceivableFormatted,
      badgeTone: 'rose',
    },
  ];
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

          <svg
            width="34"
            height="34"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0 drop-shadow-[0_4px_10px_rgba(79,70,229,0.3)]"
          >
            <defs>
              <linearGradient id="bqLogoGrad" x1="2" y1="3" x2="24" y2="25" gradientUnits="userSpaceOnUse">
                <stop stopColor="#2563EB" />
                <stop offset="0.55" stopColor="#4F46E5" />
                <stop offset="1" stopColor="#7C3AED" />
              </linearGradient>
            </defs>
            <rect x="2" y="3" width="20" height="22" rx="3" fill="#1D4ED8" />
            <rect x="6" y="3" width="16" height="22" rx="2" fill="url(#bqLogoGrad)" />
            <line x1="9" y1="9" x2="18" y2="9" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="9" y1="13.5" x2="18" y2="13.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="9" y1="18" x2="14.5" y2="18" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="22" cy="21" r="5" fill="#0F172A" />
            <path d="M20 21l1.4 1.4 2.6-2.8" stroke="#38BDF8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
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
                menuOpen || workspaceOpen
                  ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_6px_18px_-3px_rgba(79,70,229,0.45),inset_0_1px_0_rgba(255,255,255,0.4)]'
                  : 'neu-btn text-slate-800 hover:text-indigo-700'
              }`}
            >
              <Menu className="h-4 w-4" />
              <span>Menu</span>
              {quoteLineCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    menuOpen || workspaceOpen
                      ? 'bg-white/25 text-white'
                      : 'bg-indigo-600/12 text-indigo-700'
                  }`}
                >
                  {quoteLineCount}
                </span>
              )}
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
                  <div className="mb-2 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Workspace Sections
                  </div>
                  <div className="space-y-1.5">
                    {sections.map((sec) => {
                      const isCurrent = workspaceOpen && activeTab === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onOpenSection(sec.id);
                            onCloseMenu();
                          }}
                          className={`w-full min-h-[44px] flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                            isCurrent
                              ? 'border border-white bg-white/90 shadow-sm ring-1 ring-blue-500/20'
                              : 'glass-sub hover:bg-white/80'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10">
                              {sec.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-slate-900">
                                {sec.label}
                              </div>
                              <div className="truncate text-[10px] text-slate-500">
                                {sec.subtitle}
                              </div>
                            </div>
                          </div>
                          {sec.badge && (
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                                sec.badgeTone === 'rose'
                                  ? 'border border-rose-200/80 bg-rose-50 text-rose-700'
                                  : 'border border-blue-200/80 bg-blue-50 text-blue-700'
                              }`}
                            >
                              {sec.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3 border-t border-white/70 pt-3">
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

                <div className="mt-3 border-t border-white/70 pt-3">
                  <div className="glass-sub rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Cpu className="h-3.5 w-3.5 text-blue-600" />
                        {engineMode === 'gemini' ? 'Gemini Active' : 'Built-in Engine'}
                      </span>
                      <span className="rounded-full border border-blue-200/80 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-700 backdrop-blur-md">
                        {engineMode === 'gemini' ? 'Cloud' : 'Zero-Key'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      {engineMode === 'gemini'
                        ? 'Gemini parser active.'
                        : `Rule-based fallback (${engineReason}).`}
                    </p>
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
