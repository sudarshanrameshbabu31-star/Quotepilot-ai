'use client';

import React from 'react';
import {
  BookOpen,
  Check,
  ChevronRight,
  FileDown,
  FileText,
  Mic,
  Smartphone,
} from 'lucide-react';

export type WorkflowStep = 'chat' | 'quote' | 'deal' | 'pdf' | 'khata';

interface WorkflowStepperProps {
  activeStep: WorkflowStep;
  onSelectStep: (step: WorkflowStep) => void;
  hasChatMessages: boolean;
  quoteLineCount: number;
  quoteTotalFormatted?: string;
  dealStatus?: string;
  ledgerCount: number;
  totalReceivableFormatted?: string;
}

export default function WorkflowStepper({
  activeStep,
  onSelectStep,
  hasChatMessages,
  quoteLineCount,
  quoteTotalFormatted,
  dealStatus,
  ledgerCount,
  totalReceivableFormatted,
}: WorkflowStepperProps) {
  const steps: Array<{
    id: Exclude<WorkflowStep, 'khata'>;
    num: string;
    label: string;
    icon: React.ReactNode;
    badge?: string;
    done: boolean;
  }> = [
    {
      id: 'chat',
      num: '1',
      label: 'User Speaks',
      icon: <Mic className="h-3.5 w-3.5" />,
      badge: quoteLineCount > 0 ? 'Parsed' : undefined,
      done: hasChatMessages && quoteLineCount > 0,
    },
    {
      id: 'quote',
      num: '2',
      label: 'Quote & Line Items',
      icon: <FileText className="h-3.5 w-3.5" />,
      badge:
        quoteLineCount > 0
          ? `${quoteLineCount}${quoteTotalFormatted ? ` · ${quoteTotalFormatted}` : ''}`
          : undefined,
      done: quoteLineCount > 0 && Boolean(dealStatus && dealStatus !== 'DRAFT'),
    },
    {
      id: 'deal',
      num: '3',
      label: 'Deal & WhatsApp',
      icon: <Smartphone className="h-3.5 w-3.5" />,
      badge: dealStatus && dealStatus !== 'DRAFT' ? dealStatus : undefined,
      done: Boolean(dealStatus && ['QUOTED', 'ACCEPTED', 'JOB', 'INVOICED', 'PAID'].includes(dealStatus)),
    },
    {
      id: 'pdf',
      num: '4',
      label: 'PDF & Payment',
      icon: <FileDown className="h-3.5 w-3.5" />,
      badge: quoteLineCount > 0 ? 'Ready' : undefined,
      done: dealStatus === 'INVOICED' || dealStatus === 'PAID',
    },
  ];

  return (
    <nav
      aria-label="Quote workflow steps"
      className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2 sm:px-4"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {steps.map((step, idx) => {
          const isCurrent = activeStep === step.id;
          return (
            <React.Fragment key={step.id}>
              {idx > 0 && (
                <ChevronRight
                  aria-hidden="true"
                  className="hidden h-3.5 w-3.5 shrink-0 text-slate-400 md:inline-block"
                />
              )}
              <button
                type="button"
                onClick={() => onSelectStep(step.id)}
                aria-current={isCurrent ? 'step' : undefined}
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.98] ${
                  isCurrent
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_6px_18px_-3px_rgba(79,70,229,0.45),inset_0_1px_0_rgba(255,255,255,0.4)]'
                    : 'glass-sub text-slate-700 hover:text-indigo-700'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    isCurrent
                      ? 'bg-white/25 text-white'
                      : step.done
                      ? 'bg-indigo-600 text-white'
                      : 'bg-indigo-500/12 text-indigo-700'
                  }`}
                >
                  {step.done && !isCurrent ? <Check className="h-3 w-3" /> : step.num}
                </span>
                {step.icon}
                <span>{step.label}</span>
                {step.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      isCurrent
                        ? 'bg-white/25 text-white'
                        : 'bg-indigo-500/12 text-indigo-700'
                    }`}
                  >
                    {step.badge}
                  </span>
                )}
              </button>
            </React.Fragment>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onSelectStep('khata')}
        aria-current={activeStep === 'khata' ? 'page' : undefined}
        className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.98] ${
          activeStep === 'khata'
            ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_6px_18px_-3px_rgba(79,70,229,0.45),inset_0_1px_0_rgba(255,255,255,0.4)]'
            : 'neu-btn text-slate-700 hover:text-indigo-700'
        }`}
      >
        <BookOpen className="h-3.5 w-3.5" />
        <span>Dues ({ledgerCount})</span>
        {totalReceivableFormatted && (
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
              activeStep === 'khata'
                ? 'bg-white/25 text-white'
                : 'bg-rose-100 text-rose-700'
            }`}
          >
            {totalReceivableFormatted}
          </span>
        )}
      </button>
    </nav>
  );
}
