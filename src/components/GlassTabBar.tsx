'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface GlassTabItem<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
  badge?: {
    text: string;
    tone?: 'blue' | 'rose';
  };
}

interface GlassTabBarProps<T extends string> {
  tabs: GlassTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
}

interface PillRect {
  left: number;
  top: number;
  width: number;
  height: number;
  ready: boolean;
}

export default function GlassTabBar<T extends string>({
  tabs,
  activeId,
  onChange,
}: GlassTabBarProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<PillRect>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    ready: false,
  });

  const measurePill = useCallback(() => {
    const activeBtn = buttonRefs.current[activeId];
    if (!activeBtn) return;
    setPill({
      left: activeBtn.offsetLeft,
      top: activeBtn.offsetTop,
      width: activeBtn.offsetWidth,
      height: activeBtn.offsetHeight,
      ready: true,
    });
  }, [activeId]);

  const badgeSignature = tabs
    .map((t) => `${t.id}:${t.label}:${t.badge?.text ?? ''}`)
    .join('|');

  useLayoutEffect(() => {
    measurePill();
  }, [measurePill, badgeSignature]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measurePill());
    ro.observe(container);
    return () => ro.disconnect();
  }, [measurePill]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      className="glass-panel relative inline-flex flex-wrap items-center gap-1 rounded-2xl p-1"
    >
      {/* Sliding liquid-glass pill */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute rounded-xl border border-white bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 shadow-[0_8px_22px_-4px_rgba(79,70,229,0.45),inset_0_1px_0_rgba(255,255,255,0.45)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{
          left: pill.left,
          top: pill.top,
          width: pill.width,
          height: pill.height,
          opacity: pill.ready ? 1 : 0,
        }}
      />

      {tabs.map((tab) => {
        const isActive = tab.id === activeId;
        const badgeTone = tab.badge?.tone ?? 'blue';
        return (
          <button
            key={tab.id}
            ref={(el) => {
              buttonRefs.current[tab.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`relative z-10 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors duration-200 active:scale-[0.98] ${
              isActive
                ? `text-white ${!pill.ready ? 'bg-indigo-600 shadow-sm' : ''}`
                : 'text-slate-600 hover:bg-white/55 hover:text-indigo-700'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge && (
              <span
                className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums transition-colors duration-200 ${
                  isActive
                    ? 'bg-white/25 text-white'
                    : badgeTone === 'rose'
                    ? 'bg-rose-100/90 text-rose-700'
                    : 'bg-indigo-100/90 text-indigo-700'
                }`}
              >
                {tab.badge.text}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
