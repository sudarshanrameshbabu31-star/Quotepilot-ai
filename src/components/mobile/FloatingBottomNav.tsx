'use client';

import React from 'react';
import { BookOpen, FileDown, FileText, Mic, Smartphone } from 'lucide-react';
import { cn } from '@/lib/cn';

export type MobileNavTab = 'speak' | 'quote' | 'deal' | 'pdf' | 'dues';

interface FloatingBottomNavProps {
  activeTab: MobileNavTab;
  onSelect: (tab: MobileNavTab) => void;
}

const ITEMS: { id: MobileNavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'speak', label: 'Speak', icon: Mic },
  { id: 'quote', label: 'Quote', icon: FileText },
  { id: 'deal', label: 'Deal', icon: Smartphone },
  { id: 'pdf', label: 'PDF', icon: FileDown },
  { id: 'dues', label: 'Dues', icon: BookOpen },
];

export default function FloatingBottomNav({ activeTab, onSelect }: FloatingBottomNavProps) {
  const activeIdx = Math.max(0, ITEMS.findIndex((i) => i.id === activeTab));

  return (
    <nav
      aria-label="Mobile workflow navigation"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 lg:hidden"
    >
      <div className="glass-popover relative grid grid-cols-5 items-center rounded-2xl p-1 shadow-[0_14px_38px_-8px_rgba(15,23,42,0.28)]">
        {/* Smooth sliding active-tab pill */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-0.5rem)/5)] rounded-xl bg-blue-600 shadow-sm transition-transform duration-300 ease-out"
          style={{ transform: `translateX(${activeIdx * 100}%)` }}
        />

        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative z-10 flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-bold transition-colors',
                active ? 'text-white' : 'text-slate-700 hover:text-slate-900'
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
