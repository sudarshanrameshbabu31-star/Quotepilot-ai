'use client';

import React from 'react';
import { History, PanelLeftClose, RotateCcw, Undo2 } from 'lucide-react';
import { formatINR } from '@/lib/marginEngine';

export interface ChangeHistoryItem<TSnapshot = unknown> {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  totalBefore?: number;
  lineCountBefore?: number;
  snapshot?: TSnapshot;
}

interface ChangeHistoryPanelProps<TSnapshot = unknown> {
  items: ChangeHistoryItem<TSnapshot>[];
  undoCount: number;
  onUndo: () => void;
  onRestoreSnapshot: (item: ChangeHistoryItem<TSnapshot>) => void;
  currentCustomerLabel: string;
  currentLineCount: number;
  currentGrandTotal: number;
  historyRecordingEnabled: boolean;
  onToggleHistoryRecording: () => void;
  onCollapseSidebar: () => void;
}

export default function ChangeHistoryPanel<TSnapshot>({
  items,
  undoCount,
  onUndo,
  onRestoreSnapshot,
  currentCustomerLabel,
  currentLineCount,
  currentGrandTotal,
  historyRecordingEnabled,
  onToggleHistoryRecording,
  onCollapseSidebar,
}: ChangeHistoryPanelProps<TSnapshot>) {
  return (
    <aside
      aria-label="Change history"
      className="glass-popover flex h-full flex-col rounded-2xl overflow-hidden shadow-2xl ring-1 ring-slate-900/5"
    >
      {/* Header */}
      <div className="glass-header-bar flex items-center justify-between gap-2 px-4 py-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_4px_12px_rgba(79,70,229,0.35)]">
            <History className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-[14px] font-bold tracking-tight text-slate-900">
                Change History
              </h2>
              {items.length > 0 && (
                <span className="rounded-full border border-indigo-200/85 bg-indigo-500/12 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 tabular-nums">
                  {items.length}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-slate-500">
              Live quote revisions &amp; checkpoints
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={historyRecordingEnabled}
            onClick={onToggleHistoryRecording}
            title={
              historyRecordingEnabled
                ? 'Disable history recording'
                : 'Enable history recording'
            }
            className={`min-h-[32px] rounded-lg px-2 py-1 text-[10px] font-bold transition ${
              historyRecordingEnabled
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                : 'border border-slate-300/80 bg-white/75 text-slate-600 hover:bg-white'
            }`}
          >
            {historyRecordingEnabled ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={undoCount === 0}
            title={undoCount > 0 ? 'Undo last quote change' : 'Nothing to undo'}
            className="neu-btn min-h-[32px] inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-800 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5 text-blue-600" />
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={onCollapseSidebar}
            aria-label="Hide history sidebar"
            title="Hide history sidebar"
            className="neu-btn min-h-[32px] w-8 inline-flex items-center justify-center rounded-lg text-slate-600"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!historyRecordingEnabled && (
        <div className="border-b border-amber-200/80 bg-amber-50/75 px-3.5 py-2 text-[11px] font-medium text-amber-900 shrink-0">
          History is disabled. New messages and changes won&apos;t be recorded.
        </div>
      )}

      {/* Active Quote Snapshot Summary */}
      <div className="border-b border-white/70 bg-white/30 px-3.5 py-2.5 shrink-0">
        <div className="glass-sub rounded-xl px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
              Current State
            </span>
            <span className="text-[11px] font-bold text-slate-900 tabular-nums">
              {currentLineCount > 0 ? formatINR(currentGrandTotal, 0) : 'Empty'}
            </span>
          </div>
          <div className="mt-0.5 truncate text-[11px] font-semibold text-slate-700">
            {currentCustomerLabel}
          </div>
          <div className="text-[10px] text-slate-500 tabular-nums">
            {currentLineCount} {currentLineCount === 1 ? 'line item' : 'line items'}
          </div>
        </div>
      </div>

      {/* Revision List */}
      <div className="thin-scroll flex-1 overflow-y-auto px-3 py-3 space-y-2">
        {items.length === 0 ? (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center px-3 py-6 text-center">
            <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl border border-white/85 bg-white/60 text-slate-400">
              <History className="h-4 w-4" />
            </div>
            <p className="text-xs font-semibold text-slate-700">No changes yet</p>
            <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
              Every voice command, discount, GST toggle, or quote update will appear here.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="glass-sub rounded-xl p-2.5 transition hover:bg-white/75"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 leading-snug">
                  {item.title}
                </span>
                <span className="shrink-0 text-[10px] text-slate-500 tabular-nums">
                  {new Date(item.timestamp).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              {item.detail && (
                <p className="mt-0.5 text-[11px] text-slate-600 leading-snug line-clamp-2">
                  {item.detail}
                </p>
              )}
              {(item.snapshot || typeof item.totalBefore === 'number') && (
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/70 pt-1.5">
                  <span className="text-[10px] text-slate-500 tabular-nums">
                    {typeof item.lineCountBefore === 'number'
                      ? `Before: ${item.lineCountBefore} line${item.lineCountBefore === 1 ? '' : 's'}${
                          item.totalBefore && item.totalBefore > 0
                            ? ` · ${formatINR(item.totalBefore, 0)}`
                            : ''
                        }`
                      : 'Revision logged'}
                  </span>
                  {item.snapshot && (
                    <button
                      type="button"
                      onClick={() => onRestoreSnapshot(item)}
                      className="neu-btn inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold text-blue-700"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      Restore
                    </button>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
