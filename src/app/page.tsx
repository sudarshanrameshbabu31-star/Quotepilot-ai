'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, FileDown } from 'lucide-react';
import { QuoteMode } from '@/data/catalog';
import {
  ALL_CUSTOMERS,
  B2B_CUSTOMERS,
  B2B_PAST_QUOTES,
  CustomerProfile,
  formatCustomerLabel,
  getCustomersForMode,
  matchCustomers,
  SEED_CUSTOMERS,
} from '@/data/customers';
import {
  clearAllLocalData,
  computeAllDerivedDues,
  computeDerivedCustomerDue,
  getEffectiveCatalogItem,
  getInitialLedgerEntries,
  getStaleItemsInQuote,
  LedgerEntry,
  loadDeals,
  loadLedgerEntries,
  loadRateOverrides,
  loadSavedQuotes,
  RateOverride,
  SavedQuote,
  saveDeals,
  saveLedgerEntries,
  saveQuotesList,
  saveRateOverrides,
} from '@/lib/ledger';
import {
  evaluateQuote,
  formatINR,
  ParsedSpeechResult,
  QuoteLineInput,
  round2,
} from '@/lib/marginEngine';
import {
  Deal,
  DealPaymentKind,
  computeBalanceDue,
  InvoiceVariation,
  makeDeal,
  makeInvoiceNumber,
  recordDealPayment,
} from '@/lib/deal';
import { getPaymentRequest } from '@/lib/paymentState';
import {
  buildOutboundPayload,
  buildWaLink,
  buildQuoteSummaryText,
  getChannel,
  OutboundQuotePayload,
} from '@/lib/channel';
import {
  generateQuotationPdf,
  generateQuotationPdfDataUrl,
} from '@/lib/pdfGenerator';
import CallTranscriptPanel, {
  AudioSubmitPayload,
  CopilotFeedItem,
  SpeechLocaleChoice,
  TRY_SAYING_CHIPS,
} from '@/components/CallTranscriptPanel';
import MarginCoachBanner from '@/components/MarginCoachBanner';
import QuoteWorkspace, { ClonedPriceCheck } from '@/components/QuoteWorkspace';
import KhataLedger from '@/components/KhataLedger';
import SimulatedWhatsApp from '@/components/SimulatedWhatsApp';
import DealLifecyclePanel from '@/components/DealLifecyclePanel';
import ApiKeysModal, {
  SESSION_GEMINI_KEY_STORAGE,
  SESSION_SARVAM_KEY_STORAGE,
} from '@/components/ApiKeysModal';
import NewCustomerModal, { inferStateFromGstin } from '@/components/NewCustomerModal';
import TopNav from '@/components/quote/TopNav';
import GrandTotalBar from '@/components/quote/GrandTotalBar';
import ChangeHistoryPanel, { ChangeHistoryItem } from '@/components/quote/ChangeHistoryPanel';
import WorkflowStepper, { WorkflowStep } from '@/components/quote/WorkflowStepper';
import PdfExportStep from '@/components/quote/PdfExportStep';
import Button from '@/components/ui/Button';

const CUSTOM_CUSTOMERS_KEY = 'bolquote_custom_customers_v1';

interface AnalyzeApiResponse {
  parsed: ParsedSpeechResult;
  transcript?: string;
  engine: 'gemini' | 'fallback';
  reason?: string;
}

interface QuoteSnapshot {
  customerId: string;
  lines: QuoteLineInput[];
  extraExpenses: number;
  taxInclusive: boolean;
  discountPct: number | null;
  discountAmount: number | null;
  finalTotal: number | null;
  advisoryOffer: { amount: number; includesGst: boolean } | null;
}

/** Parse voice payment commands: "advance received 5000", "record payment 2500" */
function parsePaymentVoice(text: string): number | null {
  const m = text.match(
    /(?:advance\s+received|record\s+payment|payment\s+received|received|paid)\s+(?:rs\.?|₹)?\s*([0-9][0-9,]*)/i
  );
  if (!m) return null;
  const val = parseFloat(m[1].replace(/,/g, ''));
  return isNaN(val) || val <= 0 ? null : val;
}

/** Parse "create invoice" voice command */
function isCreateInvoiceCommand(text: string): boolean {
  return /\bcreate\s+invoice\b/i.test(text);
}

export default function HomePage() {
  const [language, setLanguage] = useState<SpeechLocaleChoice>('auto');
  const [detectedLanguage, setDetectedLanguage] = useState<'en' | 'ta' | 'hi' | 'mixed'>('en');
  const [syncedTranscript, setSyncedTranscript] = useState<{ text: string; id: number } | null>(null);
  const [isMuted, setIsMuted] = useState(true); // Default Voice Reply: OFF
  const [workflowStep, setWorkflowStep] = useState<WorkflowStep>('chat');

  const [customCustomers, setCustomCustomers] = useState<CustomerProfile[]>([]);
  const [newCustomerModalOpen, setNewCustomerModalOpen] = useState(false);

interface ModeDraftState {
  customerId: string;
  lines: QuoteLineInput[];
  extraExpenses: number;
  taxInclusive: boolean;
  discountPct: number | null;
  discountAmount: number | null;
  finalTotal: number | null;
  b2bMarginOverride20: boolean;
}

  const [quoteMode, setQuoteMode] = useState<QuoteMode>('B2C_FAST');
  const [b2bFloorPct, setB2bFloorPct] = useState<15 | 20 | 25>(15);
  const [b2bMarginOverride20, setB2bMarginOverride20] = useState(false);
  const [clonedPriceCheck, setClonedPriceCheck] = useState<ClonedPriceCheck | null>(null);
  const [pendingMoneyAction, setPendingMoneyAction] = useState<{
    kind: 'record_payment' | 'create_invoice' | 'accept_quote';
    label: string;
    amount?: number;
  } | null>(null);
  const modeDraftsRef = useRef<Record<QuoteMode, ModeDraftState>>({
    B2C_FAST: {
      customerId: SEED_CUSTOMERS[0].id,
      lines: [],
      extraExpenses: 0,
      taxInclusive: true,
      discountPct: null,
      discountAmount: null,
      finalTotal: null,
      b2bMarginOverride20: false,
    },
    B2B_PROJECT: {
      customerId: B2B_CUSTOMERS[0].id,
      lines: [],
      extraExpenses: 0,
      taxInclusive: false,
      discountPct: null,
      discountAmount: null,
      finalTotal: null,
      b2bMarginOverride20: false,
    },
  });

  const [selectedCustomerId, setSelectedCustomerId] = useState(SEED_CUSTOMERS[0].id);
  const [lines, setLines] = useState<QuoteLineInput[]>([]);
  const [extraExpenses, setExtraExpenses] = useState(0);
  const [taxInclusive, setTaxInclusive] = useState(true);
  const [discountPct, setDiscountPct] = useState<number | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number | null>(null);
  const [whatIfDiscount, setWhatIfDiscount] = useState<{
    pct?: number;
    amount?: number;
    label: string;
  } | null>(null);
  const [finalTotal, setFinalTotal] = useState<number | null>(null);
  const [advisoryOffer, setAdvisoryOffer] = useState<{
    amount: number;
    includesGst: boolean;
  } | null>(null);
  const [undoStack, setUndoStack] = useState<QuoteSnapshot[]>([]);
  const [changeHistory, setChangeHistory] = useState<ChangeHistoryItem<QuoteSnapshot>[]>([]);
  const [historySidebarOpen, setHistorySidebarOpen] = useState(false);
  const [historyRecordingEnabled, setHistoryRecordingEnabled] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const [disambiguationMatches, setDisambiguationMatches] = useState<CustomerProfile[]>([]);
  const [pendingMissingPrompt, setPendingMissingPrompt] = useState<string | null>(null);
  const [appliedInterpretation, setAppliedInterpretation] = useState<string | null>(null);

  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>(getInitialLedgerEntries());
  const [savedQuotes, setSavedQuotes] = useState<SavedQuote[]>([]);
  const [rateOverrides, setRateOverrides] = useState<Record<string, RateOverride>>({});

  const [feed, setFeed] = useState<CopilotFeedItem[]>([]);
  const [engineMode, setEngineMode] = useState<'gemini' | 'fallback'>('fallback');
  const [, setEngineReason] = useState<string>('missing_api_key');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [quoteSeq, setQuoteSeq] = useState(101);
  const [sessionApiKey, setSessionApiKey] = useState('');
  const [sessionSarvamKey, setSessionSarvamKey] = useState('');
  const [apiKeysModalOpen, setApiKeysModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!historySidebarOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHistorySidebarOpen(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [historySidebarOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  // Deal lifecycle
  const [deal, setDeal] = useState<Deal | null>(null);
  const [allDeals, setAllDeals] = useState<Deal[]>([]);
  const [isPreview, setIsPreview] = useState(false);
  const [sentPayload, setSentPayload] = useState<OutboundQuotePayload | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const dealsRef = useRef<Deal[]>([]);

  useEffect(() => {
    try {
      const gKey = window.sessionStorage.getItem(SESSION_GEMINI_KEY_STORAGE) ?? '';
      const sKey = window.sessionStorage.getItem(SESSION_SARVAM_KEY_STORAGE) ?? '';
      if (gKey) setSessionApiKey(gKey);
      if (sKey) setSessionSarvamKey(sKey);
    } catch {
      // Ignore sessionStorage errors
    }
    setLedgerEntries(loadLedgerEntries());
    setSavedQuotes(loadSavedQuotes());
    setRateOverrides(loadRateOverrides());
    try {
      const rawCustom = window.localStorage.getItem(CUSTOM_CUSTOMERS_KEY);
      if (rawCustom) {
        const parsedCustom = JSON.parse(rawCustom);
        if (Array.isArray(parsedCustom)) setCustomCustomers(parsedCustom);
      }
    } catch {
      // Ignore storage errors
    }
    try {
      const savedRec = window.localStorage.getItem('bolquote_history_recording_enabled');
      if (savedRec === 'false') setHistoryRecordingEnabled(false);
      const savedTheme = window.localStorage.getItem('bolquote_theme');
      if (savedTheme === 'dark' || savedTheme === 'light') {
        setTheme(savedTheme);
      }
    } catch {
      // Ignore storage errors
    }
    const loaded = loadDeals();
    dealsRef.current = loaded;
    setAllDeals(loaded);
    // Resume the most recent non-PAID deal if it exists
    const active = loaded.find(
      (d) => d.status !== 'PAID' && d.status !== 'DRAFT'
    );
    if (active) {
      setDeal(active);
      setQuoteMode(active.quoteMode ?? 'B2C_FAST');
      setB2bMarginOverride20(Boolean(active.b2bMarginOverride20));
      setSelectedCustomerId(active.customer.id);
      setLines(active.lines);
      setExtraExpenses(active.extraExpenses);
      setTaxInclusive(active.taxInclusive ?? true);
      setDiscountPct(active.discountPct ?? null);
      setDiscountAmount(active.discountAmount ?? null);
      setFinalTotal(active.finalTotal);
    }
  }, []);

  const allCustomersList = useMemo(
    () => [...ALL_CUSTOMERS, ...customCustomers],
    [customCustomers]
  );

  const modeCustomersList = useMemo(
    () => [...getCustomersForMode(quoteMode), ...customCustomers],
    [quoteMode, customCustomers]
  );

  const selectedCustomer = useMemo(
    () =>
      allCustomersList.find((c) => c.id === selectedCustomerId) ??
      modeCustomersList[0],
    [allCustomersList, modeCustomersList, selectedCustomerId]
  );

  const pendingUdhaar = useMemo(
    () => computeDerivedCustomerDue(selectedCustomer.id, allDeals),
    [selectedCustomer.id, allDeals]
  );

  const totalReceivable = useMemo(
    () =>
      computeAllDerivedDues(allDeals, allCustomersList).reduce(
        (sum, b) => sum + Math.max(0, b.balance),
        0
      ),
    [allDeals, allCustomersList]
  );

  const handleSaveNewCustomer = useCallback((newCust: CustomerProfile) => {
    setCustomCustomers((prev) => {
      const next = [...prev, newCust];
      try {
        window.localStorage.setItem(CUSTOM_CUSTOMERS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    setSelectedCustomerId(newCust.id);
  }, []);

  const catalogLookup = useCallback(
    (sku: string) => getEffectiveCatalogItem(sku, rateOverrides),
    [rateOverrides]
  );

  const evaluation = useMemo(
    () =>
      evaluateQuote({
        lines,
        customer: selectedCustomer,
        extraExpenses,
        taxInclusive,
        quoteMode,
        b2bMarginOverride20,
        minMarginFloorPct: quoteMode === 'B2B_PROJECT' ? b2bFloorPct : 12,
        discountPct,
        discountAmount,
        finalTotal,
        advisoryOffer,
        catalogLookup,
      }),
    [
      lines,
      selectedCustomer,
      extraExpenses,
      taxInclusive,
      quoteMode,
      b2bMarginOverride20,
      b2bFloorPct,
      discountPct,
      discountAmount,
      finalTotal,
      advisoryOffer,
      catalogLookup,
    ]
  );

  const whatIfEvaluation = useMemo(() => {
    if (!whatIfDiscount) return null;
    return evaluateQuote({
      lines,
      customer: selectedCustomer,
      extraExpenses,
      taxInclusive,
      quoteMode,
      b2bMarginOverride20,
      minMarginFloorPct: quoteMode === 'B2B_PROJECT' ? b2bFloorPct : 12,
      discountPct: whatIfDiscount.pct ?? null,
      discountAmount: whatIfDiscount.amount ?? null,
      finalTotal: null,
      advisoryOffer: null,
      catalogLookup,
    });
  }, [
    whatIfDiscount,
    lines,
    selectedCustomer,
    extraExpenses,
    taxInclusive,
    quoteMode,
    b2bMarginOverride20,
    b2bFloorPct,
    catalogLookup,
  ]);

  const paymentRequest = useMemo(
    () => (deal ? getPaymentRequest(deal) : undefined),
    [deal]
  );

  const handleSwitchQuoteMode = useCallback(
    (nextMode: QuoteMode) => {
      if (nextMode === quoteMode) return;
      modeDraftsRef.current[quoteMode] = {
        customerId: selectedCustomerId,
        lines,
        extraExpenses,
        taxInclusive,
        discountPct,
        discountAmount,
        finalTotal,
        b2bMarginOverride20,
      };
      const target = modeDraftsRef.current[nextMode];
      setQuoteMode(nextMode);
      setSelectedCustomerId(target.customerId);
      setLines(target.lines);
      setExtraExpenses(target.extraExpenses);
      setTaxInclusive(target.taxInclusive);
      setDiscountPct(target.discountPct);
      setDiscountAmount(target.discountAmount);
      setFinalTotal(target.finalTotal);
      setB2bMarginOverride20(target.b2bMarginOverride20);
      setWhatIfDiscount(null);
      setAdvisoryOffer(null);
    },
    [
      quoteMode,
      selectedCustomerId,
      lines,
      extraExpenses,
      taxInclusive,
      discountPct,
      discountAmount,
      finalTotal,
      b2bMarginOverride20,
    ]
  );

  const staleItems = useMemo(
    () => getStaleItemsInQuote(lines, rateOverrides),
    [lines, rateOverrides]
  );

  const quoteNumber = `BQ-${quoteSeq}`;

  // ─── Save deal helper ─────────────────────────────────────────────────────
  const persistDeal = useCallback((updated: Deal) => {
    setDeal(updated);
    const all = dealsRef.current.filter((d) => d.id !== updated.id);
    const nextDeals = [...all, updated];
    dealsRef.current = nextDeals;
    setAllDeals(nextDeals);
    saveDeals(nextDeals);
  }, []);

  // ─── Speech (Sarvam TTS -> browser speechSynthesis fallback) ──────────────
  const speakReply = useCallback(
    async (
      text: string,
      langOverride?: 'en' | 'ta' | 'hi' | 'mixed',
      force = false
    ) => {
      if ((isMuted && !force) || typeof window === 'undefined') return;
      const cleanText = text.trim().slice(0, 2500);
      if (!cleanText) return;

      const activeLang = langOverride ?? detectedLanguage;
      const languageCode =
        activeLang === 'ta'
          ? 'ta-IN'
          : activeLang === 'hi'
          ? 'hi-IN'
          : 'en-IN';

      if (sessionSarvamKey.trim()) {
        try {
          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-sarvam-api-key': sessionSarvamKey.trim(),
            },
            body: JSON.stringify({ text: cleanText, language_code: languageCode }),
          });
          const data = (await res.json()) as {
            ok?: boolean;
            audioBase64?: string;
            mimeType?: string;
          };
          if (data.ok && data.audioBase64) {
            const audio = new Audio(
              `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
            );
            await audio.play();
            return;
          }
        } catch {
          // Fall through to browser speechSynthesis
        }
      }

      if (!('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(cleanText);
        u.lang = languageCode;
        u.rate = 1.04;
        window.speechSynthesis.speak(u);
      } catch {
        // Ignore speech synthesis failures
      }
    },
    [isMuted, detectedLanguage, sessionSarvamKey]
  );

  // ─── Undo & Change History ────────────────────────────────────────────────
  const pushUndoSnapshot = useCallback(
    (title = 'Quote updated', detail?: string) => {
      const snapshot: QuoteSnapshot = {
        customerId: selectedCustomerId,
        lines,
        extraExpenses,
        taxInclusive,
        discountPct,
        discountAmount,
        finalTotal,
        advisoryOffer,
      };
      setUndoStack((prev) => [...prev.slice(-14), snapshot]);
      if (historyRecordingEnabled) {
        setChangeHistory((prev) => [
          {
            id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title,
            detail:
              detail ??
              `${formatCustomerLabel(selectedCustomer)} · ${evaluation.lines.length} line(s)`,
            timestamp: new Date().toISOString(),
            totalBefore: evaluation.grandTotal,
            lineCountBefore: evaluation.lines.length,
            snapshot,
          },
          ...prev.slice(0, 39),
        ]);
      }
    },
    [
      selectedCustomerId,
      selectedCustomer,
      lines,
      extraExpenses,
      taxInclusive,
      discountPct,
      discountAmount,
      finalTotal,
      advisoryOffer,
      evaluation.grandTotal,
      evaluation.lines.length,
      historyRecordingEnabled,
    ]
  );

  const applyQuoteSnapshot = useCallback((snap: QuoteSnapshot) => {
    setSelectedCustomerId(snap.customerId);
    setLines(snap.lines);
    setExtraExpenses(snap.extraExpenses);
    setTaxInclusive(snap.taxInclusive);
    setDiscountPct(snap.discountPct);
    setDiscountAmount(snap.discountAmount);
    setWhatIfDiscount(null);
    setFinalTotal(snap.finalTotal);
    setAdvisoryOffer(snap.advisoryOffer);
  }, []);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return false;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    applyQuoteSnapshot(prev);
    if (historyRecordingEnabled) {
      setChangeHistory((hist) => [
        {
          id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: 'Reverted last change (Undo)',
          detail: `${prev.lines.length} line(s) restored`,
          timestamp: new Date().toISOString(),
        },
        ...hist.slice(0, 39),
      ]);
    }
    return true;
  }, [undoStack, applyQuoteSnapshot, historyRecordingEnabled]);

  const handleRestoreSnapshot = useCallback(
    (item: ChangeHistoryItem<QuoteSnapshot>) => {
      if (!item.snapshot) return;
      pushUndoSnapshot('Checkpoint before restore', `Restoring: ${item.title}`);
      applyQuoteSnapshot(item.snapshot);
    },
    [pushUndoSnapshot, applyQuoteSnapshot]
  );

  // ─── Rate decision ────────────────────────────────────────────────────────
  const applyRateDecision = useCallback(
    (sku: string, direction: 'same' | 'up' | 'down', options?: { newPrice?: number; percent?: number }) => {
      const current = getEffectiveCatalogItem(sku, rateOverrides);
      if (!current) return null;

      let nextSell = current.sellPrice;
      if (options?.newPrice && options.newPrice > 0) {
        nextSell = round2(options.newPrice);
      } else if (options?.percent && options.percent > 0) {
        const factor = direction === 'down' ? 1 - options.percent / 100 : 1 + options.percent / 100;
        nextSell = round2(current.sellPrice * factor);
      }

      const today = new Date().toISOString().slice(0, 10);
      const nextOverrides: Record<string, RateOverride> = {
        ...rateOverrides,
        [sku]: {
          sku,
          sellPrice: nextSell,
          materialCost: current.materialCost,
          ratesUpdatedAt: today,
          rateHistory: [
            ...current.rateHistory,
            { date: today, sellPrice: nextSell, materialCost: current.materialCost, direction },
          ],
        },
      };
      setRateOverrides(nextOverrides);
      saveRateOverrides(nextOverrides);
      setLines((prev) => prev.map((l) => (l.sku === sku ? { ...l, sellPrice: nextSell } : l)));
      return nextSell;
    },
    [rateOverrides]
  );

  const handleUpdateAllStaleRates = () => {
    staleItems.forEach((item) => applyRateDecision(item.sku, 'same'));
  };

  // ─── Generate Quote (DRAFT → PREVIEW) ────────────────────────────────────
  const handleGenerateQuote = useCallback(async () => {
    if (evaluation.lines.length === 0) return;

    const newDeal = makeDeal({
      customer: selectedCustomer,
      quoteNumber,
      status: 'DRAFT',
      quoteMode,
      b2bMarginOverride20,
      taxInclusive,
      discountPct,
      discountAmount,
      lines,
      evaluatedLines: evaluation.lines,
      extraExpenses,
      finalTotal,
      grandTotal: evaluation.grandTotal,
      advance40: evaluation.advance40,
      taxableTotal: evaluation.taxableTotal,
      cgst: evaluation.cgst,
      sgst: evaluation.sgst,
      igst: evaluation.igst,
      totalGst: evaluation.totalGst,
      isIntraState: evaluation.isIntraState,
      upiUri: '',
      balanceDue: evaluation.grandTotal,
    });

    // Save PDF data URL to deal record
    try {
      const reqState = getPaymentRequest(newDeal);
      const pdfDataUrl = generateQuotationPdfDataUrl({
        quoteNumber,
        customer: selectedCustomer,
        evaluation,
        qrDataUrl: reqState.showQr ? qrDataUrl : undefined,
        paymentRequest: reqState,
      });
      newDeal.pdfDataUrl = pdfDataUrl;
    } catch {
      // skip PDF if error
    }

    persistDeal(newDeal);
    setIsPreview(true);
    setWorkflowStep('deal');

    // Save to saved quotes list
    const entry: SavedQuote = {
      id: `qt-${Date.now()}`,
      quoteNumber,
      customerId: selectedCustomer.id,
      customerLabel: formatCustomerLabel(selectedCustomer),
      grandTotal: evaluation.grandTotal,
      advance40: evaluation.advance40,
      linesSnapshot: evaluation.lines.map((l) => ({
        sku: l.sku,
        name: l.name,
        qty: l.qty,
        sellPrice: l.sellPrice,
        lineTotal: l.lineTotal,
      })),
      createdAt: new Date().toISOString(),
    };
    setSavedQuotes((prev) => {
      const next = [...prev, entry];
      saveQuotesList(next);
      return next;
    });
    setQuoteSeq((n) => n + 1);
  }, [
    evaluation,
    selectedCustomer,
    quoteNumber,
    lines,
    extraExpenses,
    taxInclusive,
    discountPct,
    discountAmount,
    finalTotal,
    qrDataUrl,
    persistDeal,
  ]);

  // ─── Confirm & Send (PREVIEW → QUOTED) ───────────────────────────────────
  const handleConfirmSend = useCallback(async () => {
    if (!deal) return;

    const channel = getChannel();
    const updated: Deal = {
      ...deal,
      status: 'QUOTED',
      quotedAt: new Date().toISOString(),
    };
    persistDeal(updated);
    setIsPreview(false);

    const payload = buildOutboundPayload(updated);
    await channel.sendQuote(payload);
    setSentPayload(payload);
    setWorkflowStep('deal');

    speakReply(
      updated.quoteMode === 'B2B_PROJECT'
        ? `Estimate ${quoteNumber} sent. Total ${formatINR(updated.grandTotal, 0)}.`
        : `Quote ${quoteNumber} sent. Total ${formatINR(updated.grandTotal, 0)}. 40% Advance ${formatINR(updated.advance40, 0)}.`
    );
  }, [deal, selectedCustomer, quoteNumber, persistDeal, speakReply]);

  // ─── Customer accepted → JOB ──────────────────────────────────────────────
  const handleCustomerAccepted = useCallback(() => {
    if (!deal) return;
    const updated: Deal = {
      ...deal,
      status: 'JOB',
      jobScope: deal.evaluatedLines.map((l) => `${l.name} ×${l.qty}`).join(', '),
    };
    persistDeal(updated);
    speakReply(`${deal.customer.name} accepted. Moved to Job.`);
  }, [deal, persistDeal, speakReply]);

  // ─── Customer rejected ─────────────────────────────────────────────────────
  const handleCustomerRejected = useCallback(() => {
    if (!deal) return;
    speakReply('Customer rejected the quote.');
  }, [deal, speakReply]);

  // ─── Create Invoice (JOB → INVOICED) ─────────────────────────────────────
  const handleCreateInvoice = useCallback(() => {
    if (!deal || deal.status !== 'JOB') return;
    const invoiceNumber = makeInvoiceNumber(deal.quoteNumber);
    const updated: Deal = {
      ...deal,
      status: 'INVOICED',
      invoiceNumber,
      invoicedAt: new Date().toISOString(),
      balanceDue: computeBalanceDue(deal),
    };
    persistDeal(updated);
    speakReply(`Invoice ${invoiceNumber} created. Balance due ${formatINR(updated.balanceDue, 0)}.`);
  }, [deal, persistDeal, speakReply]);

  // ─── Add Variation ────────────────────────────────────────────────────────
  const handleAddVariation = useCallback(
    (v: Omit<InvoiceVariation, 'id' | 'createdAt'>) => {
      if (!deal || deal.status !== 'INVOICED') return;
      const variation: InvoiceVariation = {
        ...v,
        id: `var-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      const nextVariations = [...deal.variations, variation];
      const nextVariationTotal = round2(nextVariations.reduce((s, x) => s + x.amount, 0));
      const updated: Deal = {
        ...deal,
        variations: nextVariations,
        variationTotal: nextVariationTotal,
        balanceDue: computeBalanceDue({
          ...deal,
          variationTotal: nextVariationTotal,
        }),
      };
      persistDeal(updated);
    },
    [deal, persistDeal]
  );

  // ─── Record Advance/Payment ───────────────────────────────────────────────
  const handleRecordAdvance = useCallback(
    (amount: number, kind: DealPaymentKind = 'other'): string | null => {
      if (!deal) return 'No active deal.';
      const res = recordDealPayment(deal, amount, kind);
      if (!res.ok) {
        return res.error;
      }
      const updated = res.deal;
      persistDeal(updated);

      // Add payment entry to Khata history
      const payEntry: LedgerEntry = {
        id: `led-pay-${Date.now()}`,
        customerId: deal.customer.id,
        customerLabel: formatCustomerLabel(deal.customer),
        type: 'payment',
        amount: res.payment.amount,
        note: `Payment recorded${deal.invoiceNumber ? ` for ${deal.invoiceNumber}` : ''}`,
        createdAt: new Date().toISOString(),
      };
      setLedgerEntries((prev) => {
        const next = [...prev, payEntry];
        saveLedgerEntries(next);
        return next;
      });

      speakReply(
        updated.status === 'PAID'
          ? `Fully paid. Balance is zero.`
          : `Recorded ${formatINR(res.payment.amount, 0)}. Balance due ${formatINR(updated.balanceDue, 0)}.`
      );
      return null;
    },
    [deal, persistDeal, speakReply]
  );

  // ─── Open in WhatsApp ─────────────────────────────────────────────────────
  const handleOpenWhatsApp = useCallback(async () => {
    if (!deal) return;
    const summaryText = buildQuoteSummaryText(deal);
    const waLink = buildWaLink(deal.customer.phone, summaryText);

    // Try Web Share API with PDF file
    if (
      deal.pdfDataUrl &&
      typeof navigator !== 'undefined' &&
      'share' in navigator &&
      'canShare' in navigator
    ) {
      try {
        const response = await fetch(deal.pdfDataUrl);
        const blob = await response.blob();
        const file = new File([blob], `${deal.quoteNumber}.pdf`, { type: 'application/pdf' });
        if ((navigator as Navigator & { canShare: (d: ShareData) => boolean }).canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: `Quote ${deal.quoteNumber}`, text: summaryText });
          return;
        }
      } catch {
        // Fall through to wa.me link
      }
    }

    // Fallback: download PDF + open wa.me
    if (deal.pdfDataUrl) {
      const a = document.createElement('a');
      a.href = deal.pdfDataUrl;
      a.download = `${deal.quoteNumber}.pdf`;
      a.click();
    }
    window.open(waLink, '_blank', 'noopener,noreferrer');
  }, [deal]);

  const applyAnalyzeResult = useCallback(
    async (text: string, data: AnalyzeApiResponse) => {
      setEngineMode(data.engine);
      if (data.reason) setEngineReason(data.reason);
      setDetectedLanguage(data.parsed.detectedLanguage);

      const cmds = data.parsed.commands;
      if (cmds.length === 0) {
        const reply = "I didn't catch that. Try one of the examples below:";
        speakReply(reply, data.parsed.detectedLanguage);
        setFeed((prev) => [
          {
            id: `fd-${Date.now()}`,
            spokenText: text,
            replyText: reply,
            detectedLanguage: data.parsed.detectedLanguage,
            engine: data.engine,
            timestamp: new Date().toISOString(),
            notUnderstood: true,
          },
          ...prev,
        ]);
        return;
      }

      if (cmds[0].type === 'quote_mode' && cmds[0].quoteMode) {
        handleSwitchQuoteMode(cmds[0].quoteMode);
        const reply =
          cmds[0].quoteMode === 'B2B_PROJECT'
            ? 'Switched to B2B / Project mode.'
            : 'Switched to B2C / Retail mode.';
        speakReply(reply, data.parsed.detectedLanguage);
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
          ...prev,
        ]);
        return;
      }

      if (cmds[0].type === 'add_customer' && cmds[0].customerName) {
        const gstin = cmds[0].customerGstin ?? '';
        const { stateName } = inferStateFromGstin(gstin);
        const newCust: CustomerProfile = {
          id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: cmds[0].customerName,
          area: cmds[0].customerArea ?? 'Chennai',
          project: cmds[0].customerProject ?? 'General Quote',
          aliases: [cmds[0].customerName.toLowerCase()],
          phone: cmds[0].customerPhone,
          gstin: gstin || undefined,
          state: stateName,
          udhaar: 0,
        };
        handleSaveNewCustomer(newCust);
        const reply = `Added customer ${newCust.name} (${newCust.area}) with ₹0 due.`;
        speakReply(reply, data.parsed.detectedLanguage);
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
          ...prev,
        ]);
        return;
      }

      if (cmds[0].type === 'accept_quote' && deal) {
        setPendingMoneyAction({
          kind: 'accept_quote',
          label: `Accept quote ${deal.quoteNumber} and move to Job?`,
        });
        return;
      }

      if (cmds[0].type === 'mark_job' && deal) {
        const updated: Deal = {
          ...deal,
          status: 'JOB',
          jobScope: deal.evaluatedLines.map((l) => `${l.name} ×${l.qty}`).join(', '),
        };
        persistDeal(updated);
        const reply = `Marked ${deal.quoteNumber} as Job.`;
        speakReply(reply, data.parsed.detectedLanguage);
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
          ...prev,
        ]);
        return;
      }

      if (cmds[0].type === 'create_invoice' && deal && deal.status === 'JOB') {
        setPendingMoneyAction({
          kind: 'create_invoice',
          label: `Create invoice for ${deal.customer.name} (${formatINR(deal.grandTotal, 0)})?`,
        });
        return;
      }

      if (cmds[0].type === 'record_payment' && cmds[0].amount) {
        if (!deal) {
          const reply = 'No active deal to record payment on. Generate a quote first.';
          speakReply(reply, data.parsed.detectedLanguage);
          setFeed((prev) => [
            { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
            ...prev,
          ]);
          return;
        }
        const fromLabel = cmds[0].customerQuery ? ` from ${cmds[0].customerQuery}` : '';
        setPendingMoneyAction({
          kind: 'record_payment',
          amount: cmds[0].amount,
          label: `Record ${formatINR(cmds[0].amount, 0)}${fromLabel}?`,
        });
        return;
      }

      if (cmds[0].type === 'undo') {
        const ok = handleUndo();
        const reply = ok ? 'Reverted last quote change.' : 'Nothing to undo.';
        speakReply(reply);
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
          ...prev,
        ]);
        return;
      }

      if (cmds[0].type === 'who_owes') {
        setWorkflowStep('khata');
        const balances = computeAllDerivedDues(allDeals, ALL_CUSTOMERS).filter(
          (b) => b.balance > 0
        );
        const reply =
          balances.length === 0
            ? 'No pending customer dues.'
            : `Customer dues: ${balances.map((b) => `${b.customer.name} (${b.customer.area}) ${formatINR(b.balance, 0)}`).join('; ')}.`;
        speakReply(reply);
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
          ...prev,
        ]);
        return;
      }

      if (cmds[0].type === 'rate_update') {
        const targetSku = cmds[0].sku ?? staleItems[0]?.sku;
        if (targetSku) {
          const updated = applyRateDecision(targetSku, cmds[0].rateDirection ?? 'same', {
            newPrice: cmds[0].amount,
            percent: cmds[0].percent,
          });
          const reply = updated !== null ? `Updated ${targetSku} rate to ${formatINR(updated, 0)}.` : 'Rate update skipped.';
          speakReply(reply);
          setFeed((prev) => [
            { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
            ...prev,
          ]);
        }
        return;
      }

      pushUndoSnapshot('Voice quote update', text);

      let nextCustomer = selectedCustomer;
      let nextMode = quoteMode;
      let nextLines = [...lines];
      let nextExtra = extraExpenses;
      let nextTaxInclusive = taxInclusive;
      let nextDiscountPct = discountPct;
      let nextDiscountAmount = discountAmount;
      let nextFinal = finalTotal;
      let nextAdvisory = advisoryOffer;
      let missingPrompt: string | null = null;
      let hasCheckMargin = false;
      let checkMarginAmount: number | undefined;
      let gstIncludedPref = taxInclusive;
      const interpParts: string[] = [];

      const hasCreateQuote = cmds.some((c) => c.type === 'create_quote');
      const hasCloneQuote = cmds.some((c) => c.type === 'clone_quote');
      if (hasCreateQuote || hasCloneQuote) {
        nextLines = [];
        nextExtra = 0;
        nextDiscountPct = null;
        nextDiscountAmount = null;
        nextFinal = null;
        nextAdvisory = null;
        setWhatIfDiscount(null);
        setIsPreview(false);
        setAppliedInterpretation(null);
      }

      for (const cmd of cmds) {
        if (cmd.type === 'clone_quote') {
          const matchedCust = cmd.customerQuery
            ? matchCustomers(cmd.customerQuery)[0]
            : undefined;
          const template =
            B2B_PAST_QUOTES.find(
              (q) =>
                (matchedCust && q.customerId === matchedCust.id) ||
                (cmd.customerQuery &&
                  cmd.customerQuery.toLowerCase().includes(q.quoteId.toLowerCase()))
            ) ?? B2B_PAST_QUOTES[0];
          if (template) {
            nextMode = template.quoteMode;
            setQuoteMode(template.quoteMode);
            nextTaxInclusive = template.taxInclusive;
            const cust =
              ALL_CUSTOMERS.find((c) => c.id === template.customerId) ?? nextCustomer;
            nextCustomer = cust;
            setSelectedCustomerId(cust.id);
            nextLines = template.lines.map((tl, i) => {
              const item = catalogLookup(tl.sku);
              return {
                id: `ln-clone-${Date.now()}-${i}`,
                sku: tl.sku,
                name: item?.name ?? tl.sku,
                qty: tl.qty,
                unit: item?.unit ?? 'Nos',
                materialCost: tl.materialCost,
                labourCost: tl.labourCost,
                otherCost: tl.otherCost,
                sellPrice: tl.sellPrice,
                includedItemsText: item?.includedItemsText,
                extraChargesNote: item?.extraChargesNote,
              };
            });
            const diffs = template.lines
              .map((tl) => {
                const cur = catalogLookup(tl.sku);
                if (!cur || cur.sellPrice === tl.sellPrice) return null;
                const pctDiff =
                  tl.sellPrice > 0
                    ? ((cur.sellPrice - tl.sellPrice) / tl.sellPrice) * 100
                    : 0;
                return {
                  sku: tl.sku,
                  name: cur.name,
                  oldPrice: tl.sellPrice,
                  currentPrice: cur.sellPrice,
                  pctDiff,
                };
              })
              .filter((x): x is NonNullable<typeof x> => x !== null);
            setClonedPriceCheck({
              quoteId: template.quoteId,
              quotedAt: template.quotedAt,
              diffs,
            });
            interpParts.push(`cloned ${template.quoteId} (${cust.name})`);
          }
        }
        if (cmd.type === 'create_quote' && cmd.customerQuery) {
          const matches = matchCustomers(cmd.customerQuery);
          if (matches.length > 1) {
            setDisambiguationMatches(matches);
            const reply = `Which ${matches[0].name}? Tap ${matches.map((m) => m.area).join(', ')} or say the area.`;
            speakReply(reply);
          } else if (matches.length === 1) {
            nextCustomer = matches[0];
            setSelectedCustomerId(matches[0].id);
            setDisambiguationMatches([]);
          }
        }

        if ((cmd.type === 'add_item' || cmd.type === 'add_catalog_item') && cmd.sku) {
          const item = catalogLookup(cmd.sku);
          if (item) {
            nextLines.push({
              id: `ln-${Date.now()}-${item.sku}-${Math.random().toString(36).slice(2, 5)}`,
              sku: item.sku,
              name: cmd.itemQuery ?? item.name,
              qty: item.displayDashQty ? 1 : (cmd.qty ?? 1),
              unit: item.unit,
              materialCost: item.materialCost,
              labourCost: item.labourCost,
              otherCost: 0,
              sellPrice: item.sellPrice,
              includedItemsText: item.includedItemsText,
              extraChargesNote: item.extraChargesNote,
            });
          }
        }

        if (cmd.type === 'remove_item' && cmd.rowIndex) {
          nextLines = nextLines.filter((_, i) => i !== cmd.rowIndex! - 1);
        }

        if (cmd.type === 'change_qty' && cmd.qty) {
          const targetIdx = (cmd.rowIndex ?? 1) - 1;
          if (nextLines[targetIdx]) {
            nextLines[targetIdx] = { ...nextLines[targetIdx], qty: cmd.qty };
          }
        }

        if (cmd.type === 'set_cost') {
          if (cmd.missingPricePrompt) {
            missingPrompt = cmd.missingPricePrompt;
          } else if (cmd.amount !== undefined && cmd.costField) {
            if (cmd.rowIndex && nextLines[cmd.rowIndex - 1]) {
              const idx = cmd.rowIndex - 1;
              const l = nextLines[idx];
              nextLines[idx] = {
                ...l,
                materialCost: cmd.costField === 'material' ? cmd.amount : l.materialCost,
                labourCost: cmd.costField === 'labour' ? cmd.amount : l.labourCost,
                otherCost: cmd.costField === 'travel' || cmd.costField === 'other' ? cmd.amount : l.otherCost,
              };
            } else if (cmd.costField === 'labour') {
              nextLines = nextLines.map((l) =>
                l.unit === 'point' ? { ...l, labourCost: cmd.amount! } : l
              );
              interpParts.push(`₹${cmd.amount}/pt labour cost`);
            }
          }
        }

        if (cmd.type === 'add_expense' && cmd.amount !== undefined) {
          nextExtra = round2(nextExtra + cmd.amount);
          interpParts.push(`+₹${cmd.amount} travel/expense`);
        }

        if (cmd.type === 'set_markup' && cmd.percent !== undefined) {
          const pct = cmd.percent / 100;
          nextLines = nextLines.map((l) => {
            if (l.materialCost === null) return l;
            const unitCost = l.materialCost + l.labourCost + l.otherCost / Math.max(1, l.qty);
            return { ...l, sellPrice: round2(unitCost * (1 + pct)) };
          });
          interpParts.push(`${cmd.percent}% markup on cost`);
        }

        if (cmd.type === 'gst_extra') {
          gstIncludedPref = false;
          nextTaxInclusive = false;
          interpParts.push('GST extra');
        }
        if (cmd.type === 'gst_included') {
          gstIncludedPref = true;
          nextTaxInclusive = true;
          interpParts.push('GST included');
        }
        if (cmd.type === 'tax_mode' && cmd.taxInclusive !== undefined) {
          gstIncludedPref = cmd.taxInclusive;
          nextTaxInclusive = cmd.taxInclusive;
          interpParts.push(cmd.taxInclusive ? 'GST included' : 'GST extra');
        }
        if (cmd.type === 'apply_discount') {
          if (cmd.what_if) {
            if (cmd.requested_discount_pct !== undefined) {
              setWhatIfDiscount({
                pct: cmd.requested_discount_pct,
                label: `What-if ${cmd.requested_discount_pct}% discount`,
              });
            } else if (cmd.requested_discount_amount !== undefined) {
              setWhatIfDiscount({
                amount: cmd.requested_discount_amount,
                label: `What-if ${formatINR(cmd.requested_discount_amount, 0)} discount`,
              });
            }
          } else {
            setWhatIfDiscount(null);
            if (cmd.requested_discount_pct !== undefined) {
              nextDiscountPct = cmd.requested_discount_pct;
              nextDiscountAmount = null;
              nextFinal = null;
              interpParts.push(`${cmd.requested_discount_pct}% discount`);
            } else if (cmd.requested_discount_amount !== undefined) {
              nextDiscountAmount = cmd.requested_discount_amount;
              nextDiscountPct = null;
              nextFinal = null;
              interpParts.push(`${formatINR(cmd.requested_discount_amount, 0)} discount`);
            }
          }
        }
        if (cmd.type === 'check_margin') {
          hasCheckMargin = true;
          if (cmd.amount !== undefined) checkMarginAmount = cmd.amount;
        }
        if (cmd.type === 'set_final_price' && cmd.amount !== undefined) {
          nextFinal = cmd.amount;
          nextDiscountPct = null;
          nextDiscountAmount = null;
          interpParts.push(`final price ₹${cmd.amount.toLocaleString('en-IN')}`);
        }
      }

      if (interpParts.length > 0) {
        setAppliedInterpretation(`Applied: ${interpParts.join(' · ')}`);
      }

      if (hasCheckMargin && checkMarginAmount !== undefined) {
        nextAdvisory = { amount: checkMarginAmount, includesGst: gstIncludedPref };
      }

      setPendingMissingPrompt(missingPrompt);
      setLines(nextLines);
      setExtraExpenses(nextExtra);
      setTaxInclusive(nextTaxInclusive);
      setDiscountPct(nextDiscountPct);
      setDiscountAmount(nextDiscountAmount);
      setFinalTotal(nextFinal);
      setAdvisoryOffer(nextAdvisory);

      const freshEval = evaluateQuote({
        lines: nextLines,
        customer: nextCustomer,
        extraExpenses: nextExtra,
        taxInclusive: nextTaxInclusive,
        quoteMode: nextMode,
        b2bMarginOverride20,
        minMarginFloorPct: nextMode === 'B2B_PROJECT' ? b2bFloorPct : 12,
        discountPct: nextDiscountPct,
        discountAmount: nextDiscountAmount,
        finalTotal: nextFinal,
        advisoryOffer: nextAdvisory,
        catalogLookup,
      });

      let replyText = '';
      if (missingPrompt) {
        replyText = missingPrompt;
      } else if (freshEval.marginCheckAdvisory) {
        replyText = freshEval.marginCheckAdvisory.message;
      } else if (freshEval.lines.length > 0) {
        replyText = `Quote for ${nextCustomer.name} (${nextCustomer.area}): ${freshEval.lines.length} line(s), total ${formatINR(freshEval.grandTotal, 0)} incl. GST. Profit ${formatINR(freshEval.profit, 0)} (${freshEval.trafficLight}).`;
      } else {
        replyText = `Ready for ${formatCustomerLabel(nextCustomer)}.`;
      }

      speakReply(replyText, data.parsed.detectedLanguage);
      setFeed((prev) => [
        { id: `fd-${Date.now()}`, spokenText: text, replyText, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
        ...prev,
      ]);
    },
    [
      selectedCustomer,
      lines,
      staleItems,
      ledgerEntries,
      extraExpenses,
      taxInclusive,
      discountPct,
      discountAmount,
      finalTotal,
      advisoryOffer,
      catalogLookup,
      speakReply,
      handleUndo,
      applyRateDecision,
      pushUndoSnapshot,
    ]
  );

  // ─── Main transcript handler ──────────────────────────────────────────────
  const handleRunTranscript = useCallback(
    async (text: string) => {
      if (/^\s*(?:generate\s+quote|preview\s+quote)\s*$/i.test(text) && evaluation.lines.length > 0) {
        await handleGenerateQuote();
        const reply = `Preview ready for ${selectedCustomer.name}: ${formatINR(evaluation.grandTotal, 0)}. Say "confirm" or tap Confirm & Send.`;
        speakReply(reply);
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage, engine: engineMode, timestamp: new Date().toISOString() },
          ...prev,
        ]);
        return;
      }

      if (isPreview && /^\s*(?:confirm|yes|send\s+it|confirm\s+and\s+send)\s*$/i.test(text)) {
        await handleConfirmSend();
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: `Confirmed & sent quote to ${selectedCustomer.name}.`, detectedLanguage, engine: engineMode, timestamp: new Date().toISOString() },
          ...prev,
        ]);
        return;
      }

      const paymentAmt = parsePaymentVoice(text);
      if (paymentAmt !== null && deal && (deal.status === 'JOB' || deal.status === 'INVOICED')) {
        handleRecordAdvance(paymentAmt);
        const reply = `Recorded payment ${formatINR(paymentAmt, 0)}.`;
        speakReply(reply);
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage, engine: engineMode, timestamp: new Date().toISOString() },
          ...prev,
        ]);
        return;
      }

      if (isCreateInvoiceCommand(text) && deal?.status === 'JOB') {
        handleCreateInvoice();
        const reply = `Invoice created for ${deal.customer.name}.`;
        speakReply(reply);
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage, engine: engineMode, timestamp: new Date().toISOString() },
          ...prev,
        ]);
        return;
      }

      if (disambiguationMatches.length > 0) {
        const spokenMatch = disambiguationMatches.find((m) =>
          text.toLowerCase().includes(m.area.toLowerCase())
        );
        if (spokenMatch) {
          setSelectedCustomerId(spokenMatch.id);
          setDisambiguationMatches([]);
          const reply = `Selected ${formatCustomerLabel(spokenMatch)}.`;
          speakReply(reply);
          setFeed((prev) => [
            { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage, engine: engineMode, timestamp: new Date().toISOString() },
            ...prev,
          ]);
          return;
        }
      }

      setIsAnalyzing(true);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (sessionApiKey.trim()) headers['x-gemini-api-key'] = sessionApiKey.trim();
        if (sessionSarvamKey.trim()) headers['x-sarvam-api-key'] = sessionSarvamKey.trim();
        if (sessionSarvamKey.trim()) headers['x-sarvam-api-key'] = sessionSarvamKey.trim();

        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            transcript: text,
            context: {
              selectedCustomerId,
              currentLineCount: lines.length,
              awaitingRateCheckSku: staleItems[0]?.sku,
            },
          }),
        });

        const data = (await res.json()) as AnalyzeApiResponse;
        await applyAnalyzeResult(text, data);
      } catch {
        // Silent recovery
      } finally {
        setIsAnalyzing(false);
      }
    },
    [
      deal,
      disambiguationMatches,
      detectedLanguage,
      engineMode,
      selectedCustomerId,
      lines.length,
      staleItems,
      selectedCustomer,
      sessionApiKey,
      sessionSarvamKey,
      speakReply,
      handleRecordAdvance,
      handleCreateInvoice,
      handleGenerateQuote,
      handleConfirmSend,
      isPreview,
      evaluation,
      applyAnalyzeResult,
    ]
  );

  // ─── Direct Audio -> Gemini Multimodal handler ────────────────────────────
  const handleRunAudio = useCallback(
    async (payload: AudioSubmitPayload) => {
      setIsAnalyzing(true);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (sessionApiKey.trim()) headers['x-gemini-api-key'] = sessionApiKey.trim();
        if (sessionSarvamKey.trim()) headers['x-sarvam-api-key'] = sessionSarvamKey.trim();
        if (sessionSarvamKey.trim()) headers['x-sarvam-api-key'] = sessionSarvamKey.trim();

        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            audioBase64: payload.audioBase64,
            mimeType: payload.mimeType,
            transcript: payload.fallbackTranscript,
            context: {
              selectedCustomerId,
              currentLineCount: lines.length,
              awaitingRateCheckSku: staleItems[0]?.sku,
            },
          }),
        });

        const data = (await res.json()) as AnalyzeApiResponse;
        if (data.reason === 'missing_api_key_audio') {
          setEngineMode('fallback');
          setEngineReason('missing_api_key_audio');
          if (payload.fallbackTranscript) {
            await applyAnalyzeResult(payload.fallbackTranscript, data);
          } else {
            const msg = 'No GEMINI_API_KEY set for raw audio. Use Chrome/Edge speech, type, or click "API Key" to test live Gemini audio.';
            setFeed((prev) => [
              { id: `fd-${Date.now()}`, spokenText: '(audio clip)', replyText: msg, detectedLanguage: 'en', engine: 'fallback', timestamp: new Date().toISOString() },
              ...prev,
            ]);
          }
          return;
        }

        const spoken = data.transcript || payload.fallbackTranscript || '(voice audio)';
        if (data.transcript) {
          setSyncedTranscript({ text: data.transcript, id: Date.now() });
        }
        await applyAnalyzeResult(spoken, data);
      } catch {
        if (payload.fallbackTranscript) {
          await handleRunTranscript(payload.fallbackTranscript);
        }
      } finally {
        setIsAnalyzing(false);
      }
    },
    [
      sessionApiKey,
      sessionSarvamKey,
      selectedCustomerId,
      lines.length,
      staleItems,
      applyAnalyzeResult,
      handleRunTranscript,
    ]
  );

  const handleNewChat = useCallback(() => {
    setFeed([]);
    setSyncedTranscript(null);
    setLines([]);
    setExtraExpenses(0);
    setDiscountPct(null);
    setDiscountAmount(null);
    setWhatIfDiscount(null);
    setFinalTotal(null);
    setAdvisoryOffer(null);
    setDisambiguationMatches([]);
    setPendingMissingPrompt(null);
    setAppliedInterpretation(null);
    setPendingMoneyAction(null);
    setDeal(null);
    setIsPreview(false);
    setSentPayload(null);
    setClonedPriceCheck(null);
    setUndoStack([]);
    setWorkflowStep('chat');
  }, []);

  const handleClearData = () => {
    clearAllLocalData();
    setLedgerEntries(getInitialLedgerEntries());
    setSavedQuotes([]);
    setRateOverrides({});
    setLines([]);
    setExtraExpenses(0);
    setTaxInclusive(true);
    setDiscountPct(null);
    setDiscountAmount(null);
    setWhatIfDiscount(null);
    setFinalTotal(null);
    setAdvisoryOffer(null);
    setFeed([]);
    setDisambiguationMatches([]);
    setPendingMissingPrompt(null);
    setAppliedInterpretation(null);
    setDeal(null);
    setAllDeals([]);
    setIsPreview(false);
    setSentPayload(null);
    setB2bMarginOverride20(false);
    setClonedPriceCheck(null);
    setPendingMoneyAction(null);
    setUndoStack([]);
    setChangeHistory([]);
    setWorkflowStep('chat');
    dealsRef.current = [];
  };

  const handleConfirmPendingMoneyAction = () => {
    if (!pendingMoneyAction || !deal) {
      setPendingMoneyAction(null);
      return;
    }
    const action = pendingMoneyAction;
    setPendingMoneyAction(null);
    if (action.kind === 'accept_quote') {
      handleCustomerAccepted();
      setFeed((prev) => [
        { id: `fd-${Date.now()}`, spokenText: action.label, replyText: `Quote ${deal.quoteNumber} accepted and moved to Job.`, detectedLanguage, engine: engineMode, timestamp: new Date().toISOString() },
        ...prev,
      ]);
    } else if (action.kind === 'create_invoice') {
      handleCreateInvoice();
      setFeed((prev) => [
        { id: `fd-${Date.now()}`, spokenText: action.label, replyText: `Invoice created for ${deal.customer.name}.`, detectedLanguage, engine: engineMode, timestamp: new Date().toISOString() },
        ...prev,
      ]);
    } else if (action.kind === 'record_payment' && action.amount) {
      const err = handleRecordAdvance(
        action.amount,
        deal.status === 'INVOICED' ? 'balance' : 'advance'
      );
      const reply = err ?? `Recorded ${formatINR(action.amount, 0)} on ${deal.quoteNumber}.`;
      setFeed((prev) => [
        { id: `fd-${Date.now()}`, spokenText: action.label, replyText: reply, detectedLanguage, engine: engineMode, timestamp: new Date().toISOString() },
        ...prev,
      ]);
    }
  };

  return (
    <div className="min-h-screen text-slate-900">
      <TopNav
        quoteMode={quoteMode}
        onSwitchQuoteMode={handleSwitchQuoteMode}
        sessionApiKey={sessionApiKey}
        sessionSarvamKey={sessionSarvamKey}
        menuOpen={menuOpen}
        onToggleMenu={() => {
          setHistorySidebarOpen(false);
          setMenuOpen((v) => !v);
        }}
        onCloseMenu={() => setMenuOpen(false)}
        onOpenApiKeys={() => setApiKeysModalOpen(true)}
        onUndo={handleUndo}
        undoCount={undoStack.length}
        onClearData={handleClearData}
        menuRef={menuRef}
        historySidebarOpen={historySidebarOpen}
        onToggleHistorySidebar={() => {
          setMenuOpen(false);
          setHistorySidebarOpen((prev) => !prev);
        }}
        historyCount={changeHistory.length}
        historyRecordingEnabled={historyRecordingEnabled}
        onNewChat={handleNewChat}
        theme={theme}
        onToggleTheme={() => {
          setTheme((prev) => {
            const next = prev === 'dark' ? 'light' : 'dark';
            try {
              window.localStorage.setItem('bolquote_theme', next);
            } catch {
              // Ignore storage errors
            }
            return next;
          });
        }}
        onToggleHistoryRecording={() => {
          setHistoryRecordingEnabled((prev) => {
            const next = !prev;
            try {
              window.localStorage.setItem('bolquote_history_recording_enabled', String(next));
            } catch {
              // Ignore storage errors
            }
            return next;
          });
        }}
      />

      {/* Disambiguation / Missing Price / Money Confirmation */}
      {(disambiguationMatches.length > 0 || pendingMissingPrompt || pendingMoneyAction) && (
        <div className="mx-auto max-w-[1600px] px-4 pt-3 sm:px-6 space-y-2">
          {pendingMoneyAction && (
            <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-xl border-amber-300 bg-amber-50/95 px-4 py-2.5 text-xs text-amber-950">
              <span className="font-bold">{pendingMoneyAction.label}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmPendingMoneyAction}
                  className="min-h-[36px] rounded-lg bg-slate-900 px-3 py-1 font-semibold text-white hover:bg-slate-800"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setPendingMoneyAction(null)}
                  className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {disambiguationMatches.length > 0 && (
            <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-xl border-blue-200 px-4 py-2.5 text-xs text-slate-900">
              <span className="font-semibold">
                Which {disambiguationMatches[0].name}? (Tap or say the area)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {disambiguationMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedCustomerId(m.id);
                      setDisambiguationMatches([]);
                    }}
                    className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    {formatCustomerLabel(m)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {pendingMissingPrompt && (
            <div className="glass-panel rounded-xl border-amber-300/80 bg-amber-50/80 px-4 py-2.5 text-xs font-semibold text-amber-900">
              {pendingMissingPrompt}
            </div>
          )}
        </div>
      )}

      <main className="mx-auto max-w-[1600px] px-4 pt-3 pb-6 sm:px-6 space-y-4">
        <WorkflowStepper
          activeStep={workflowStep}
          onSelectStep={setWorkflowStep}
          hasChatMessages={feed.length > 0}
          quoteLineCount={evaluation.lines.length}
          quoteTotalFormatted={
            evaluation.lines.length > 0 ? formatINR(evaluation.grandTotal, 0) : undefined
          }
          dealStatus={deal?.status}
          ledgerCount={ledgerEntries.length}
          totalReceivableFormatted={
            totalReceivable > 0 ? formatINR(totalReceivable, 0) : undefined
          }
        />

        {workflowStep === 'chat' && (
          <CallTranscriptPanel
            language={language}
            onLanguageChange={setLanguage}
            detectedLanguage={detectedLanguage}
            onDetectedLanguageChange={setDetectedLanguage}
            syncedTranscript={syncedTranscript}
            isMuted={isMuted}
            onToggleMute={() => setIsMuted((m) => !m)}
            sarvamApiKey={sessionSarvamKey}
            onReadAloud={(text, lang) => speakReply(text, lang, true)}
            isAnalyzing={isAnalyzing}
            feed={feed}
            onRunTranscript={handleRunTranscript}
            onRunAudio={handleRunAudio}
            quoteLineCount={evaluation.lines.length}
            quoteTotalFormatted={
              evaluation.lines.length > 0 ? formatINR(evaluation.grandTotal, 0) : undefined
            }
            onContinueToQuote={() => setWorkflowStep('quote')}
          />
        )}

        {workflowStep === 'quote' && (
          <div className="space-y-4">
            <GrandTotalBar evaluation={evaluation} />
            <MarginCoachBanner
              evaluation={evaluation}
              staleItems={staleItems}
              appliedInterpretation={appliedInterpretation}
              whatIfEvaluation={whatIfEvaluation}
              whatIfLabel={whatIfDiscount?.label ?? null}
              onClearWhatIf={() => setWhatIfDiscount(null)}
              onApplySafeCounter={(_pct, maxSafeAmt) => {
                pushUndoSnapshot('Applied safe counter-offer');
                setWhatIfDiscount(null);
                setFinalTotal(null);
                setDiscountPct(null);
                setDiscountAmount(maxSafeAmt);
              }}
              onRateDecision={applyRateDecision}
              onUpdateAllStaleRates={handleUpdateAllStaleRates}
              onApplyCounterOffer={(amt) => {
                pushUndoSnapshot('Applied counter-offer total');
                setWhatIfDiscount(null);
                setDiscountPct(null);
                setDiscountAmount(null);
                setFinalTotal(amt);
              }}
            />
            <QuoteWorkspace
              quoteMode={quoteMode}
              b2bFloorPct={b2bFloorPct}
              onChangeB2bFloorPct={setB2bFloorPct}
              b2bMarginOverride20={b2bMarginOverride20}
              onToggleB2bMarginOverride20={setB2bMarginOverride20}
              clonedPriceCheck={clonedPriceCheck}
              onKeepOldClonedPrices={() => setClonedPriceCheck(null)}
              onUseCurrentClonedPrices={() => {
                pushUndoSnapshot('Updated cloned item prices');
                setLines((prev) =>
                  prev.map((l) => {
                    const cur = catalogLookup(l.sku);
                    return cur ? { ...l, sellPrice: cur.sellPrice } : l;
                  })
                );
                setClonedPriceCheck(null);
              }}
              paymentRequest={paymentRequest}
              customer={selectedCustomer}
              customers={modeCustomersList}
              onSelectCustomer={setSelectedCustomerId}
              onOpenNewCustomer={() => setNewCustomerModalOpen(true)}
              pendingUdhaar={pendingUdhaar}
              lines={lines}
              onUpdateLines={setLines}
              extraExpenses={extraExpenses}
              onUpdateExtraExpenses={setExtraExpenses}
              taxInclusive={taxInclusive}
              onToggleTaxInclusive={(inc) => {
                pushUndoSnapshot(
                  inc ? 'Switched to GST inclusive' : 'Switched to GST exclusive'
                );
                setTaxInclusive(inc);
              }}
              discountPct={discountPct}
              discountAmount={discountAmount}
              onUpdateDiscount={({ pct, amount }) => {
                pushUndoSnapshot('Updated quote discount');
                setWhatIfDiscount(null);
                setFinalTotal(null);
                setDiscountPct(pct);
                setDiscountAmount(amount);
              }}
              finalTotal={finalTotal}
              onClearFinalTotal={() => setFinalTotal(null)}
              onSetFinalTotal={(amt) => {
                pushUndoSnapshot('Set custom final total');
                setFinalTotal(amt);
              }}
              evaluation={evaluation}
              quoteNumber={quoteNumber}
              isPreview={isPreview}
              onGenerateQuote={handleGenerateQuote}
              onQrDataUrl={setQrDataUrl}
              onLoadQuickDemo={() => {
                const sample = TRY_SAYING_CHIPS[0];
                setSyncedTranscript({ text: sample.text, id: Date.now() });
                handleRunTranscript(sample.text);
              }}
              onQuoteSaved={() => {
                // Handled internally via onGenerateQuote
              }}
            />

            <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3">
              <Button variant="outline" onClick={() => setWorkflowStep('chat')}>
                <ArrowLeft className="h-4 w-4" />
                Back to User Speaks
              </Button>
              <Button
                variant="primary"
                disabled={evaluation.lines.length === 0}
                onClick={() => {
                  if (deal) {
                    setWorkflowStep('deal');
                  } else {
                    void handleGenerateQuote();
                  }
                }}
              >
                <span>Next: Deal &amp; WhatsApp</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {workflowStep === 'deal' && (
          <div className="space-y-4">
            <GrandTotalBar evaluation={evaluation} />
            <MarginCoachBanner
              evaluation={evaluation}
              staleItems={staleItems}
              appliedInterpretation={appliedInterpretation}
              whatIfEvaluation={whatIfEvaluation}
              whatIfLabel={whatIfDiscount?.label ?? null}
              onClearWhatIf={() => setWhatIfDiscount(null)}
              onApplySafeCounter={(_pct, maxSafeAmt) => {
                pushUndoSnapshot('Applied safe counter-offer');
                setWhatIfDiscount(null);
                setFinalTotal(null);
                setDiscountPct(null);
                setDiscountAmount(maxSafeAmt);
              }}
              onRateDecision={applyRateDecision}
              onUpdateAllStaleRates={handleUpdateAllStaleRates}
              onApplyCounterOffer={(amt) => {
                pushUndoSnapshot('Applied counter-offer total');
                setWhatIfDiscount(null);
                setDiscountPct(null);
                setDiscountAmount(null);
                setFinalTotal(amt);
              }}
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-start">
              <div className="xl:col-span-7">
                <DealLifecyclePanel
                  deal={deal}
                  evaluation={evaluation}
                  customer={selectedCustomer}
                  quoteNumber={quoteNumber}
                  qrDataUrl={qrDataUrl}
                  isPreview={isPreview}
                  onConfirmSend={handleConfirmSend}
                  onRecordAdvance={handleRecordAdvance}
                  onCreateInvoice={handleCreateInvoice}
                  onAddVariation={handleAddVariation}
                  onDownloadPdf={() =>
                    generateQuotationPdf({
                      quoteNumber,
                      customer: selectedCustomer,
                      evaluation,
                      qrDataUrl: paymentRequest?.showQr ? qrDataUrl : undefined,
                      paymentRequest,
                    })
                  }
                  onOpenWhatsApp={handleOpenWhatsApp}
                />
              </div>
              <div className="xl:col-span-5">
                <SimulatedWhatsApp
                  deal={deal}
                  sentPayload={sentPayload}
                  onCustomerAccepted={handleCustomerAccepted}
                  onCustomerRejected={handleCustomerRejected}
                />
              </div>
            </div>

            <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3">
              <Button variant="outline" onClick={() => setWorkflowStep('quote')}>
                <ArrowLeft className="h-4 w-4" />
                Back to Line Items
              </Button>
              <Button variant="primary" onClick={() => setWorkflowStep('pdf')}>
                <FileDown className="h-4 w-4" />
                <span>Next: PDF &amp; Payment</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {workflowStep === 'pdf' && (
          <PdfExportStep
            evaluation={evaluation}
            customer={selectedCustomer}
            quoteNumber={quoteNumber}
            deal={deal}
            isPreview={isPreview}
            qrDataUrl={qrDataUrl}
            paymentRequest={paymentRequest}
            onDownloadPdf={() =>
              generateQuotationPdf({
                quoteNumber,
                customer: selectedCustomer,
                evaluation,
                qrDataUrl: paymentRequest?.showQr ? qrDataUrl : undefined,
                paymentRequest,
              })
            }
            onConfirmSend={handleConfirmSend}
            onCreateInvoice={handleCreateInvoice}
            onBackToDeal={() => setWorkflowStep('deal')}
            onBackToQuote={() => setWorkflowStep('quote')}
            onBackToSpeak={() => setWorkflowStep('chat')}
          />
        )}

        {workflowStep === 'khata' && (
          <div className="space-y-4">
            <KhataLedger
              entries={ledgerEntries}
              deals={allDeals}
              customers={allCustomersList}
              savedQuotes={savedQuotes}
              onAddEntry={(params) => {
                const cust =
                  SEED_CUSTOMERS.find((c) => c.id === params.customerId) ?? SEED_CUSTOMERS[0];
                const newEntry: LedgerEntry = {
                  id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  customerId: cust.id,
                  customerLabel: formatCustomerLabel(cust),
                  type: params.type,
                  amount: params.amount,
                  note: params.note,
                  createdAt: new Date().toISOString(),
                };
                setLedgerEntries((prev) => {
                  const next = [...prev, newEntry];
                  saveLedgerEntries(next);
                  return next;
                });
              }}
            />
            <div className="glass-panel flex justify-start rounded-2xl px-4 py-3">
              <Button variant="outline" onClick={() => setWorkflowStep('chat')}>
                <ArrowLeft className="h-4 w-4" />
                Back to Workflow
              </Button>
            </div>
          </div>
        )}
      </main>

      {/* Left Navbar Slide-Out Change History Drawer (click to show, re-click to hide) */}
      {historySidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setHistorySidebarOpen(false)}
          className="fixed inset-0 z-20 bg-slate-900/10 backdrop-blur-[2px]"
        />
      )}
      <div
        aria-hidden={!historySidebarOpen}
        className={`fixed top-[68px] bottom-3 left-3 sm:left-5 z-30 w-[calc(100vw-1.5rem)] sm:w-[360px] transition-all duration-200 ease-out ${
          historySidebarOpen
            ? 'translate-x-0 opacity-100 visible'
            : '-translate-x-[110%] opacity-0 invisible pointer-events-none'
        }`}
      >
        <ChangeHistoryPanel
          items={changeHistory}
          undoCount={undoStack.length}
          onUndo={handleUndo}
          onRestoreSnapshot={handleRestoreSnapshot}
          currentCustomerLabel={formatCustomerLabel(selectedCustomer)}
          currentLineCount={evaluation.lines.length}
          currentGrandTotal={evaluation.grandTotal}
          historyRecordingEnabled={historyRecordingEnabled}
          onToggleHistoryRecording={() => {
            setHistoryRecordingEnabled((prev) => {
              const next = !prev;
              try {
                window.localStorage.setItem(
                  'bolquote_history_recording_enabled',
                  String(next)
                );
              } catch {
                // Ignore storage errors
              }
              return next;
            });
          }}
          onCollapseSidebar={() => setHistorySidebarOpen(false)}
        />
      </div>

      <ApiKeysModal
        open={apiKeysModalOpen}
        geminiKey={sessionApiKey}
        sarvamKey={sessionSarvamKey}
        onChangeGeminiKey={(val) => {
          setSessionApiKey(val);
          try {
            if (val.trim()) {
              window.sessionStorage.setItem(SESSION_GEMINI_KEY_STORAGE, val);
            } else {
              window.sessionStorage.removeItem(SESSION_GEMINI_KEY_STORAGE);
            }
          } catch {
            // Ignore sessionStorage errors
          }
        }}
        onChangeSarvamKey={(val) => {
          setSessionSarvamKey(val);
          try {
            if (val.trim()) {
              window.sessionStorage.setItem(SESSION_SARVAM_KEY_STORAGE, val);
            } else {
              window.sessionStorage.removeItem(SESSION_SARVAM_KEY_STORAGE);
            }
          } catch {
            // Ignore sessionStorage errors
          }
        }}
        onClearKeys={() => {
          setSessionApiKey('');
          setSessionSarvamKey('');
          try {
            window.sessionStorage.removeItem(SESSION_GEMINI_KEY_STORAGE);
            window.sessionStorage.removeItem(SESSION_SARVAM_KEY_STORAGE);
          } catch {
            // Ignore sessionStorage errors
          }
        }}
        onClose={() => setApiKeysModalOpen(false)}
      />

      <NewCustomerModal
        open={newCustomerModalOpen}
        onClose={() => setNewCustomerModalOpen(false)}
        onSave={handleSaveNewCustomer}
      />
    </div>
  );
}
