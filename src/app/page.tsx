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
} from 'lucide-react';
import { DEMO_COMPANY } from '@/data/catalog';
import {
  CustomerProfile,
  formatCustomerLabel,
  matchCustomers,
  SEED_CUSTOMERS,
} from '@/data/customers';
import {
  clearAllLocalData,
  computeAllBalances,
  computeCustomerBalance,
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
  computeBalanceDue,
  InvoiceVariation,
  makeDeal,
  makeInvoiceNumber,
} from '@/lib/deal';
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
} from '@/components/CallTranscriptPanel';
import MarginCoachBanner from '@/components/MarginCoachBanner';
import QuoteWorkspace from '@/components/QuoteWorkspace';
import KhataLedger from '@/components/KhataLedger';
import SimulatedWhatsApp from '@/components/SimulatedWhatsApp';
import DealLifecyclePanel from '@/components/DealLifecyclePanel';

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
  const [language, setLanguage] = useState<'en-IN' | 'ta-IN' | 'hi-IN'>('en-IN');
  const [detectedLanguage, setDetectedLanguage] = useState<'en' | 'ta' | 'hi' | 'mixed'>('en');
  const [isMuted, setIsMuted] = useState(false);
  const [activeTab, setActiveTab] = useState<'quote' | 'khata' | 'channel'>('quote');

  const [selectedCustomerId, setSelectedCustomerId] = useState(SEED_CUSTOMERS[0].id);
  const [lines, setLines] = useState<QuoteLineInput[]>([]);
  const [extraExpenses, setExtraExpenses] = useState(0);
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
  const [showKeyPopover, setShowKeyPopover] = useState(false);

  // Deal lifecycle
  const [deal, setDeal] = useState<Deal | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const [sentPayload, setSentPayload] = useState<OutboundQuotePayload | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const dealsRef = useRef<Deal[]>([]);

  useEffect(() => {
    setLedgerEntries(loadLedgerEntries());
    setSavedQuotes(loadSavedQuotes());
    setRateOverrides(loadRateOverrides());
    const loaded = loadDeals();
    dealsRef.current = loaded;
    // Resume the most recent non-PAID deal if it exists
    const active = loaded.find(
      (d) => d.status !== 'PAID' && d.status !== 'DRAFT'
    );
    if (active) {
      setDeal(active);
      setSelectedCustomerId(active.customer.id);
      setLines(active.lines);
      setExtraExpenses(active.extraExpenses);
      setFinalTotal(active.finalTotal);
    }
  }, []);

  const selectedCustomer = useMemo(
    () =>
      SEED_CUSTOMERS.find((c) => c.id === selectedCustomerId) ?? SEED_CUSTOMERS[0],
    [selectedCustomerId]
  );

  const pendingUdhaar = useMemo(
    () => computeCustomerBalance(selectedCustomer, ledgerEntries),
    [selectedCustomer, ledgerEntries]
  );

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
        finalTotal,
        advisoryOffer,
        catalogLookup,
      }),
    [lines, selectedCustomer, extraExpenses, finalTotal, advisoryOffer, catalogLookup]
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
    dealsRef.current = [...all, updated];
    saveDeals(dealsRef.current);
  }, []);

  // ─── Speech ───────────────────────────────────────────────────────────────
  const speakReply = useCallback(
    (text: string) => {
      if (isMuted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-IN';
        u.rate = 1.04;
        window.speechSynthesis.speak(u);
      } catch {
        // Ignore speech synthesis failures
      }
    },
    [isMuted]
  );

  // ─── Undo ─────────────────────────────────────────────────────────────────
  const pushUndoSnapshot = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-14),
      {
        customerId: selectedCustomerId,
        lines,
        extraExpenses,
        finalTotal,
        advisoryOffer,
      },
    ]);
  }, [selectedCustomerId, lines, extraExpenses, finalTotal, advisoryOffer]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return false;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setSelectedCustomerId(prev.customerId);
    setLines(prev.lines);
    setExtraExpenses(prev.extraExpenses);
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
    });

    // Save PDF data URL to deal record
    try {
      const pdfDataUrl = generateQuotationPdfDataUrl({
        quoteNumber,
        customer: selectedCustomer,
        evaluation,
        qrDataUrl,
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

    // Add ledger debit for new quote
    const debitEntry: LedgerEntry = {
      id: `led-qt-${Date.now()}`,
      customerId: selectedCustomer.id,
      customerLabel: formatCustomerLabel(selectedCustomer),
      type: 'debit',
      amount: updated.grandTotal,
      note: `Quote ${quoteNumber} issued`,
      createdAt: new Date().toISOString(),
    };
    setLedgerEntries((prev) => {
      const next = [...prev, debitEntry];
      saveLedgerEntries(next);
      return next;
    });

    speakReply(`Quote ${quoteNumber} sent. Total ${formatINR(updated.grandTotal, 0)}. 40% Advance ${formatINR(updated.advance40, 0)}.`);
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
    (amount: number) => {
      if (!deal) return;
      const nextAdvance = round2(deal.advanceReceived + amount);
      const nextBalance = computeBalanceDue({ ...deal, advanceReceived: nextAdvance });
      const nextStatus = nextBalance <= 0 ? ('PAID' as const) : deal.status;
      const updated: Deal = {
        ...deal,
        advanceReceived: nextAdvance,
        balanceDue: nextBalance,
        status: nextStatus,
        paidAt: nextStatus === 'PAID' ? new Date().toISOString() : deal.paidAt,
      };
      persistDeal(updated);

      // Add payment entry to Khata
      const payEntry: LedgerEntry = {
        id: `led-pay-${Date.now()}`,
        customerId: deal.customer.id,
        customerLabel: formatCustomerLabel(deal.customer),
        type: 'payment',
        amount,
        note: `Payment recorded${deal.invoiceNumber ? ` for ${deal.invoiceNumber}` : ''}`,
        createdAt: new Date().toISOString(),
      };
      setLedgerEntries((prev) => {
        const next = [...prev, payEntry];
        saveLedgerEntries(next);
        return next;
      });

      speakReply(
        nextStatus === 'PAID'
          ? `Fully paid. Balance is zero.`
          : `Recorded ${formatINR(amount, 0)}. Balance due ${formatINR(nextBalance, 0)}.`
      );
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
        const reply = 'No command matched. Try naming items, quantities, or a customer.';
        speakReply(reply);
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
        const balances = computeAllBalances(ledgerEntries).filter((b) => b.balance > 0);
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
      let nextLines = [...lines];
      let nextExtra = extraExpenses;
      let nextFinal = finalTotal;
      let nextAdvisory = advisoryOffer;
      let missingPrompt: string | null = null;
      let hasCheckMargin = false;
      let checkMarginAmount: number | undefined;
      let gstIncludedPref = true;
      const interpParts: string[] = [];

      const hasCreateQuote = cmds.some((c) => c.type === 'create_quote');
      if (hasCreateQuote) {
        nextLines = [];
        nextExtra = 0;
        nextFinal = null;
        nextAdvisory = null;
        setIsPreview(false);
        setAppliedInterpretation(null);
      }

      for (const cmd of cmds) {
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

        if (cmd.type === 'add_item' && cmd.sku) {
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
          interpParts.push('GST extra');
        }
        if (cmd.type === 'gst_included') gstIncludedPref = true;
        if (cmd.type === 'check_margin') {
          hasCheckMargin = true;
          if (cmd.amount !== undefined) checkMarginAmount = cmd.amount;
        }
        if (cmd.type === 'set_final_price' && cmd.amount !== undefined) {
          nextFinal = cmd.amount;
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
      setFinalTotal(nextFinal);
      setAdvisoryOffer(nextAdvisory);

      const freshEval = evaluateQuote({
        lines: nextLines,
        customer: nextCustomer,
        extraExpenses: nextExtra,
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

      speakReply(replyText);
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
    setFinalTotal(null);
    setAdvisoryOffer(null);
    setFeed([]);
    setDisambiguationMatches([]);
    setPendingMissingPrompt(null);
    setAppliedInterpretation(null);
    setDeal(null);
    setIsPreview(false);
    setSentPayload(null);
    dealsRef.current = [];
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Minimalist inline SVG Bill-Book Logo */}
              <svg
                width="28"
                height="28"
                viewBox="0 0 28 28"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect x="2" y="3" width="20" height="22" rx="3" fill="#4F46E5" />
                <rect x="6" y="3" width="16" height="22" rx="2" fill="#6366F1" />
                <line x1="9" y1="9" x2="18" y2="9" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="9" y1="13.5" x2="18" y2="13.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="9" y1="18" x2="14.5" y2="18" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="22" cy="21" r="5" fill="#10B981" />
                <path d="M20 21l1.4 1.4 2.6-2.8" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                BolQuote AI: speak the quote
              </h1>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {DEMO_COMPANY.name} · Prop: {DEMO_COMPANY.proprietor}
              </span>
              {engineMode === 'fallback' ? (
                <span
                  title={`Built-in engine active (${engineReason})`}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                >
                  <Cpu className="h-3 w-3 text-slate-600" />
                  Built-in Engine
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                  <Cpu className="h-3 w-3 text-emerald-600" />
                  Gemini Multimodal Active
                </span>
              )}
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              No audio stored. Rates, quotes &amp; Customer Dues in browser localStorage.
            </p>
          </div>

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowKeyPopover((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                sessionApiKey
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              {sessionApiKey ? 'API Key Set' : 'API Key'}
            </button>
            {showKeyPopover && (
              <div className="absolute right-0 top-10 z-30 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                <p className="text-[11px] font-semibold text-slate-800 mb-1">
                  Session-only Gemini API Key
                </p>
                <p className="text-[10px] text-slate-500 mb-2">
                  Kept only in memory for this tab; never saved to disk or repo.
                </p>
                <input
                  type="password"
                  value={sessionApiKey}
                  onChange={(e) => setSessionApiKey(e.target.value)}
                  placeholder="AIza..."
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
                <div className="mt-2 flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSessionApiKey('');
                      setShowKeyPopover(false);
                    }}
                    className="rounded px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowKeyPopover(false)}
                    className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => handleUndo()}
              disabled={undoStack.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={handleClearData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear data
            </button>
          </div>
        </div>
        {engineMode === 'fallback' && !sessionApiKey && (
          <div className="border-t border-slate-100 bg-slate-50 px-4 py-1.5 text-center text-[11px] text-slate-600">
            Running Built-in Engine (add <code className="font-mono">GEMINI_API_KEY</code> or click{' '}
            <button
              type="button"
              onClick={() => setShowKeyPopover(true)}
              className="font-semibold text-indigo-700 underline"
            >
              API Key
            </button>{' '}
            for live multilingual Gemini audio)
          </div>
        )}
      </header>

      {/* Disambiguation / Missing Price Prompt */}
      {(disambiguationMatches.length > 0 || pendingMissingPrompt) && (
        <div className="mx-auto max-w-7xl px-4 pt-3 space-y-2">
          {disambiguationMatches.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2.5 text-xs text-indigo-950">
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
                    className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    {formatCustomerLabel(m)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {pendingMissingPrompt && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-950">
              {pendingMissingPrompt}
            </div>
          )}
        </div>
      )}

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 py-4 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <CallTranscriptPanel
            language={language}
            onLanguageChange={setLanguage}
            detectedLanguage={detectedLanguage}
            isMuted={isMuted}
            onToggleMute={() => setIsMuted((m) => !m)}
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
            onRateDecision={applyRateDecision}
            onUpdateAllStaleRates={handleUpdateAllStaleRates}
          />

          {/* Tab bar */}
          <div className="flex items-center gap-2 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('quote')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'quote'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Quote &amp; Job Costing
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('channel')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'channel'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Deal &amp; WhatsApp
              {deal && deal.status !== 'DRAFT' && (
                <span className="ml-1 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                  {deal.status}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('khata')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'khata'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Customer Dues ({ledgerEntries.length})
            </button>
          </div>

          {activeTab === 'quote' && (
            <QuoteWorkspace
              customer={selectedCustomer}
              onSelectCustomer={setSelectedCustomerId}
              pendingUdhaar={pendingUdhaar}
              lines={lines}
              onUpdateLines={setLines}
              extraExpenses={extraExpenses}
              onUpdateExtraExpenses={setExtraExpenses}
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
              onQuoteSaved={() => {
                // Handled internally via onGenerateQuote
              }}
            />
          )}

          {activeTab === 'channel' && (
            <div className="space-y-4">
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
                    qrDataUrl,
                  })
                }
                onOpenWhatsApp={handleOpenWhatsApp}
              />
              <SimulatedWhatsApp
                deal={deal}
                sentPayload={sentPayload}
                onCustomerAccepted={handleCustomerAccepted}
                onCustomerRejected={handleCustomerRejected}
              />
            </div>
          )}

          {activeTab === 'khata' && (
            <KhataLedger
              entries={ledgerEntries}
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
    </div>
  );
}
