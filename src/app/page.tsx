'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
  FileText,
  BookOpen,
  Trash2,
  Undo2,
  ShieldCheck,
  Smartphone,
  KeyRound,
  Menu,
  ChevronDown,
} from 'lucide-react';
import { getSellerForMode, QuoteMode } from '@/data/catalog';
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
import QuoteWorkspace from '@/components/QuoteWorkspace';
import KhataLedger from '@/components/KhataLedger';
import SimulatedWhatsApp from '@/components/SimulatedWhatsApp';
import DealLifecyclePanel from '@/components/DealLifecyclePanel';
import GlassTabBar from '@/components/GlassTabBar';
import ApiKeysModal, {
  SESSION_GEMINI_KEY_STORAGE,
  SESSION_SARVAM_KEY_STORAGE,
} from '@/components/ApiKeysModal';
import NewCustomerModal, { inferStateFromGstin } from '@/components/NewCustomerModal';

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
  const [activeTab, setActiveTab] = useState<'quote' | 'khata' | 'channel'>('quote');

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
  const [b2bMarginOverride20, setB2bMarginOverride20] = useState(false);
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

  const [disambiguationMatches, setDisambiguationMatches] = useState<CustomerProfile[]>([]);
  const [pendingMissingPrompt, setPendingMissingPrompt] = useState<string | null>(null);
  const [appliedInterpretation, setAppliedInterpretation] = useState<string | null>(null);

  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>(getInitialLedgerEntries());
  const [savedQuotes, setSavedQuotes] = useState<SavedQuote[]>([]);
  const [rateOverrides, setRateOverrides] = useState<Record<string, RateOverride>>({});

  const [feed, setFeed] = useState<CopilotFeedItem[]>([]);
  const [engineMode, setEngineMode] = useState<'gemini' | 'fallback'>('fallback');
  const [engineReason, setEngineReason] = useState<string>('missing_api_key');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [quoteSeq, setQuoteSeq] = useState(101);
  const [sessionApiKey, setSessionApiKey] = useState('');
  const [sessionSarvamKey, setSessionSarvamKey] = useState('');
  const [apiKeysModalOpen, setApiKeysModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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

  const activeSeller = useMemo(() => getSellerForMode(quoteMode), [quoteMode]);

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

  // ─── Undo ─────────────────────────────────────────────────────────────────
  const pushUndoSnapshot = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-14),
      {
        customerId: selectedCustomerId,
        lines,
        extraExpenses,
        taxInclusive,
        discountPct,
        discountAmount,
        finalTotal,
        advisoryOffer,
      },
    ]);
  }, [
    selectedCustomerId,
    lines,
    extraExpenses,
    taxInclusive,
    discountPct,
    discountAmount,
    finalTotal,
    advisoryOffer,
  ]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return false;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setSelectedCustomerId(prev.customerId);
    setLines(prev.lines);
    setExtraExpenses(prev.extraExpenses);
    setTaxInclusive(prev.taxInclusive);
    setDiscountPct(prev.discountPct);
    setDiscountAmount(prev.discountAmount);
    setWhatIfDiscount(null);
    setFinalTotal(prev.finalTotal);
    setAdvisoryOffer(prev.advisoryOffer);
    return true;
  }, [undoStack]);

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
      upiUri: evaluation.upiUri,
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
    setActiveTab('channel');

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
    setActiveTab('channel');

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
            ? 'Switched to B2B / Project mode (Shakti Power Systems).'
            : 'Switched to B2C / Retail mode (Solar Tech).';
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
        handleCustomerAccepted();
        const reply = `Quote ${deal.quoteNumber} accepted and moved to Job.`;
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
          ...prev,
        ]);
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
        handleCreateInvoice();
        const reply = `Invoice created for ${deal.customer.name}.`;
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
          ...prev,
        ]);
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
        const err = handleRecordAdvance(cmds[0].amount, deal.status === 'INVOICED' ? 'balance' : 'advance');
        const reply = err ?? `Recorded ${formatINR(cmds[0].amount, 0)} on ${deal.quoteNumber}.`;
        setFeed((prev) => [
          { id: `fd-${Date.now()}`, spokenText: text, replyText: reply, detectedLanguage: data.parsed.detectedLanguage, engine: data.engine, timestamp: new Date().toISOString() },
          ...prev,
        ]);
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
        setActiveTab('khata');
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

      pushUndoSnapshot();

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
              };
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
              name: item.name,
              qty: item.displayDashQty ? 1 : (cmd.qty ?? 1),
              unit: item.unit,
              materialCost: item.materialCost,
              labourCost: item.labourCost,
              otherCost: 0,
              sellPrice: item.sellPrice,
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
    dealsRef.current = [];
  };

  return (
    <div className="min-h-screen text-slate-900">
      <header className="sticky top-0 z-30 border-b border-white/80 bg-white/60 text-slate-900 backdrop-blur-2xl shadow-[0_4px_24px_rgba(15,23,42,0.06)]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            {/* Inline Bill-Book Brand Mark */}
            <svg
              width="34"
              height="34"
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
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                  BolQuote AI
                </h1>
                <span className="text-xs font-medium text-slate-500">
                  Speak the quote
                </span>
                <span className="hidden sm:inline-block rounded-lg border border-white/85 bg-white/65 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm">
                  {activeSeller.name} · Prop: {activeSeller.proprietor}
                </span>
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                No audio stored. Rates, quotes &amp; Customer Dues stay in browser localStorage.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setApiKeysModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/85 bg-white/60 px-3 py-2 text-xs font-semibold text-slate-800 shadow-[0_4px_16px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl transition hover:bg-white/85"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  sessionApiKey || sessionSarvamKey ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              <KeyRound className="h-3.5 w-3.5 text-blue-600" />
              <span>API Keys</span>
            </button>

            <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold backdrop-blur-xl transition-all duration-200 active:scale-[0.98] ${
                menuOpen
                  ? 'border-white bg-white/85 text-blue-700 shadow-[0_8px_24px_-4px_rgba(37,99,235,0.2),inset_0_1px_0_rgba(255,255,255,1)] ring-1 ring-blue-500/20'
                  : 'border-white/85 bg-white/55 text-slate-800 shadow-[0_4px_16px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.9)] hover:bg-white/80'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  engineMode === 'gemini' || sessionApiKey ? 'bg-blue-600' : 'bg-slate-400'
                }`}
              />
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
                className="absolute right-0 top-12 z-40 w-80 rounded-2xl border border-white/85 bg-white/60 p-4 text-slate-900 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.24),inset_0_1px_0_rgba(255,255,255,0.95)] ring-1 ring-slate-900/5"
              >
                {/* Engine Status */}
                <div className="glass-sub rounded-xl p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Cpu className="h-3.5 w-3.5 text-blue-600" />
                      {engineMode === 'gemini'
                        ? 'Gemini Multimodal Active'
                        : 'Built-in Engine'}
                    </span>
                    <span className="rounded-full border border-blue-200/80 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-700 backdrop-blur-md">
                      {engineMode === 'gemini' ? 'Cloud Audio' : 'Offline Ready'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-700">
                    {engineMode === 'gemini'
                      ? 'Live Gemini multimodal audio transcription and parsing active.'
                      : `Zero-key deterministic parser active (${engineReason}).`}
                  </p>
                </div>

                {/* Session API Keys (opens centered accessible modal) */}
                <div className="glass-sub mt-3 rounded-xl p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <KeyRound className="h-3.5 w-3.5 text-blue-600" />
                      Session API Keys
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        sessionApiKey || sessionSarvamKey
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-300/80 bg-amber-500/15 text-amber-900'
                      }`}
                    >
                      {sessionApiKey || sessionSarvamKey ? 'Set' : 'Not set'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-700 leading-snug">
                    Stored only in sessionStorage for this tab.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setApiKeysModalOpen(true);
                    }}
                    className="mt-2 w-full rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                  >
                    Manage API Keys
                  </button>
                </div>

                {/* Workspace Actions */}
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/70 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      handleUndo();
                      setMenuOpen(false);
                    }}
                    disabled={undoStack.length === 0}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/85 bg-white/60 px-3 py-2 text-xs font-semibold text-slate-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md transition hover:bg-white/85 disabled:opacity-40"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Undo{undoStack.length > 0 ? ` (${undoStack.length})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleClearData();
                      setMenuOpen(false);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-300/80 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-700 shadow-[0_4px_12px_rgba(220,38,38,0.12),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-md transition hover:bg-red-500/25"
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

      {/* Disambiguation / Missing Price Prompt */}
      {(disambiguationMatches.length > 0 || pendingMissingPrompt) && (
        <div className="mx-auto max-w-[1440px] px-4 pt-3 sm:px-6 space-y-2">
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

      <main className="mx-auto grid max-w-[1440px] grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-4 lg:sticky lg:top-[76px] lg:self-start">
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
          />
        </div>

        <div className="space-y-4 lg:col-span-8">
          <MarginCoachBanner
            evaluation={evaluation}
            staleItems={staleItems}
            appliedInterpretation={appliedInterpretation}
            whatIfEvaluation={whatIfEvaluation}
            whatIfLabel={whatIfDiscount?.label ?? null}
            onClearWhatIf={() => setWhatIfDiscount(null)}
            onApplySafeCounter={(_pct, maxSafeAmt) => {
              pushUndoSnapshot();
              setWhatIfDiscount(null);
              setFinalTotal(null);
              setDiscountPct(null);
              setDiscountAmount(maxSafeAmt);
            }}
            onRateDecision={applyRateDecision}
            onUpdateAllStaleRates={handleUpdateAllStaleRates}
            onApplyCounterOffer={(amt) => {
              pushUndoSnapshot();
              setWhatIfDiscount(null);
              setDiscountPct(null);
              setDiscountAmount(null);
              setFinalTotal(amt);
            }}
          />

          {/* Segmented Glass Workspace Tabs */}
          <GlassTabBar
            activeId={activeTab}
            onChange={setActiveTab}
            tabs={[
              {
                id: 'quote',
                label: 'Quote & Job Costing',
                icon: <FileText className="h-3.5 w-3.5" />,
                badge:
                  evaluation.lines.length > 0
                    ? { text: String(evaluation.lines.length), tone: 'blue' }
                    : undefined,
              },
              {
                id: 'channel',
                label: 'Deal & WhatsApp',
                icon: <Smartphone className="h-3.5 w-3.5" />,
                badge:
                  deal && deal.status !== 'DRAFT'
                    ? { text: deal.status, tone: 'blue' }
                    : undefined,
              },
              {
                id: 'khata',
                label: `Customer Dues (${ledgerEntries.length})`,
                icon: <BookOpen className="h-3.5 w-3.5" />,
                badge:
                  totalReceivable > 0
                    ? { text: formatINR(totalReceivable, 0), tone: 'rose' }
                    : undefined,
              },
            ]}
          />

          {activeTab === 'quote' && (
            <QuoteWorkspace
              quoteMode={quoteMode}
              onSwitchQuoteMode={handleSwitchQuoteMode}
              b2bMarginOverride20={b2bMarginOverride20}
              onToggleB2bMarginOverride20={setB2bMarginOverride20}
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
                pushUndoSnapshot();
                setTaxInclusive(inc);
              }}
              discountPct={discountPct}
              discountAmount={discountAmount}
              onUpdateDiscount={({ pct, amount }) => {
                pushUndoSnapshot();
                setWhatIfDiscount(null);
                setFinalTotal(null);
                setDiscountPct(pct);
                setDiscountAmount(amount);
              }}
              finalTotal={finalTotal}
              onClearFinalTotal={() => setFinalTotal(null)}
              onSetFinalTotal={(amt) => {
                pushUndoSnapshot();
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
          )}

          {activeTab === 'channel' && (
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
          )}

          {activeTab === 'khata' && (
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
          )}
        </div>
      </main>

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
