import {
  CATALOG,
  CatalogItem,
  DEMO_COMPANY,
  findCatalogItem,
  getSellerForMode,
  QuoteMode,
} from '@/data/catalog';
import { CustomerProfile } from '@/data/customers';

export type CommandType =
  | 'create_quote'
  | 'clone_quote'
  | 'update_quote'
  | 'add_item'
  | 'remove_item'
  | 'change_qty'
  | 'add_template'
  | 'add_catalog_item'
  | 'set_cost'
  | 'add_expense'
  | 'set_markup'
  | 'gst_extra'
  | 'gst_included'
  | 'tax_mode'
  | 'quote_mode'
  | 'check_margin'
  | 'set_final_price'
  | 'apply_discount'
  | 'rate_update'
  | 'add_customer'
  | 'record_payment'
  | 'accept_quote'
  | 'mark_job'
  | 'create_invoice'
  | 'who_owes'
  | 'undo';

export interface ParsedCommand {
  type: CommandType;
  customerQuery?: string;
  customerName?: string;
  customerArea?: string;
  customerPhone?: string;
  customerGstin?: string;
  customerProject?: string;
  sku?: string;
  itemQuery?: string;
  qty?: number;
  rowIndex?: number; // 1-based row index if user says "row 2 material 1850"
  costField?: 'material' | 'labour' | 'travel' | 'other';
  amount?: number;
  percent?: number;
  requested_discount_pct?: number;
  requested_discount_amount?: number;
  what_if?: boolean;
  taxInclusive?: boolean;
  quoteMode?: QuoteMode;
  templateName?: string;
  rateDirection?: 'same' | 'up' | 'down';
  missingPricePrompt?: string;
}

export interface ParsedSpeechResult {
  commands: ParsedCommand[];
  detectedLanguage: 'en' | 'ta' | 'hi' | 'mixed';
  detected_language?: 'ta-IN' | 'hi-IN' | 'en-IN';
  confirmation_text?: string;
  confidence: number;
}

export type TrafficLight = 'GREEN' | 'AMBER' | 'RED';

export interface QuoteLineInput {
  id: string;
  sku: string;
  name?: string;
  qty: number;
  unit?: string;
  materialCost: number | null; // null => cost missing
  labourCost: number;
  otherCost: number; // travel/other per line
  sellPrice: number; // unit selling price (GST-inclusive when taxInclusive=true, pre-GST when taxInclusive=false)
  isTypicalTemplate?: boolean;
  includedItemsText?: string;
  extraChargesNote?: string;
}

export interface SolarTurnkeySplit {
  goodsTaxable: number;
  goodsGst5: number;
  serviceTaxable: number;
  serviceGst18: number;
}

export interface EvaluatedLine {
  id: string;
  rowNumber: number;
  sku: string;
  name: string;
  qty: number;
  unit: string;
  materialCost: number | null;
  labourCost: number;
  otherCost: number;
  sellPrice: number;
  effectiveUnitPrice: number;
  lineCost: number;
  costCounted: boolean;
  lineTaxable: number;
  gstPct: number;
  hsn: string;
  displayDashQty?: boolean;
  solarTurnkey: boolean;
  solarSplit?: SolarTurnkeySplit;
  lineGst: number;
  lineTotal: number;
  lineProfit: number;
  minMarginPct: number;
  isTypicalTemplate?: boolean;
  includedItemsText?: string;
  extraChargesNote?: string;
}

export interface QuoteEvaluation {
  lines: EvaluatedLine[];
  countedLines: number;
  totalLines: number;
  hasMissingCosts: boolean;
  taxInclusive: boolean;
  quoteMode: QuoteMode;
  b2bMarginOverride20: boolean;
  totalCost: number; // includes counted line costs + extraExpenses
  extraExpenses: number;
  floor: number; // cost * (1 + minMarginFloorPct / 100)
  greenThreshold: number; // same as floor (GREEN >= floor)
  minMarginPct: number; // ratio e.g. 0.12
  minMarginFloorPct: number; // percentage e.g. 12
  taxableTotal: number;
  netTaxable: number;
  profit: number;
  netProfit: number;
  profitPctOnCost: number;
  marginPct: number; // percentage e.g. 12.0
  trafficLight: TrafficLight;
  isFloorBreached: boolean;
  discountPctApplied: number;
  discountAmountApplied: number;
  preDiscountBasis: number;
  maxSafeDiscountAmount: number;
  maxSafeDiscountPct: number;
  customerStateCode: string;
  isIntraState: boolean;
  gstRuleBadge: string;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  gst: number;
  calculatedGrandTotal: number;
  finalTotal: number | null;
  roundOff: number;
  grandTotal: number;
  advance40: number;
  counterOfferPreGst: number;
  counterOfferWithGst: number;
  marginCheckAdvisory?: {
    targetAmount: number;
    includesGst: boolean;
    netTaxable: number;
    profit: number;
    markupPct: number;
    light: TrafficLight;
    message: string;
  };
  upiUri: string;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function floor2(value: number): number {
  return Math.floor((value + 1e-9) * 100) / 100;
}

export function formatINR(amount: number, decimals = 0): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

export function resolveCustomerStateCode(customer: CustomerProfile): string {
  if (customer.gstin && /^\d{2}/.test(customer.gstin.trim())) {
    return customer.gstin.trim().slice(0, 2);
  }
  const s = customer.state.trim().toLowerCase();
  if (s === 'tamil nadu' || s === 'tn') return '33';
  if (s === 'karnataka' || s === 'ka') return '29';
  if (s === 'kerala' || s === 'kl') return '32';
  if (s === 'andhra pradesh' || s === 'ap') return '37';
  if (s === 'telangana' || s === 'ts') return '36';
  if (s === 'maharashtra' || s === 'mh') return '27';
  return '99';
}

export function buildUpiUri(
  amount: number,
  note: string,
  vpa: string = DEMO_COMPANY.upiVpa,
  payeeName: string = DEMO_COMPANY.upiName
): string {
  if (!vpa) return '';
  const params = new URLSearchParams({
    pa: vpa,
    pn: payeeName,
    am: Math.max(0, amount).toFixed(2),
    cu: 'INR',
    tn: note,
  });
  return `upi://pay?${params.toString()}`;
}

function computeLineGst(
  taxable: number,
  item: CatalogItem
): { gst: number; solarSplit?: SolarTurnkeySplit } {
  if (item.solarTurnkey) {
    const goodsTaxable = round2(taxable * 0.7);
    const serviceTaxable = round2(taxable - goodsTaxable);
    const goodsGst5 = round2(goodsTaxable * 0.05);
    const serviceGst18 = round2(serviceTaxable * 0.18);
    return {
      gst: round2(goodsGst5 + serviceGst18),
      solarSplit: {
        goodsTaxable,
        goodsGst5,
        serviceTaxable,
        serviceGst18,
      },
    };
  }
  return {
    gst: round2(taxable * (item.gstPct / 100)),
  };
}

function classifyMarkupLight(
  netTaxable: number,
  cost: number,
  minMarginFloorPct: number
): TrafficLight {
  if (cost <= 0) return 'GREEN';
  const marginPct = ((netTaxable - cost) / cost) * 100;
  if (marginPct < 0) return 'RED';
  if (marginPct + 1e-6 < minMarginFloorPct) return 'AMBER';
  return 'GREEN';
}

/**
 * Evaluates all quote lines, costs, markup-on-cost margin guard, smart GST,
 * inclusive/exclusive pricing, profit-safe discount, optional proportional
 * discount from deal.finalTotal + round-off row, and optional non-mutating check_margin advisory.
 */
export function evaluateQuote(params: {
  lines: QuoteLineInput[];
  customer: CustomerProfile;
  extraExpenses?: number;
  taxInclusive?: boolean;
  quoteMode?: QuoteMode;
  b2bMarginOverride20?: boolean;
  minMarginFloorPct?: number;
  discountPct?: number | null;
  discountAmount?: number | null;
  finalTotal?: number | null;
  advisoryOffer?: { amount: number; includesGst: boolean } | null;
  catalogLookup?: (sku: string) => CatalogItem | undefined;
}): QuoteEvaluation {
  const lookup = params.catalogLookup ?? findCatalogItem;
  const quoteMode: QuoteMode = params.quoteMode ?? 'B2C_FAST';
  const seller = getSellerForMode(quoteMode);
  const b2bMarginOverride20 = quoteMode === 'B2B_PROJECT' && Boolean(params.b2bMarginOverride20);
  const taxInclusive = params.taxInclusive ?? (quoteMode === 'B2C_FAST');
  const minMarginFloorPct =
    params.minMarginFloorPct !== undefined && Number.isFinite(params.minMarginFloorPct)
      ? Math.max(0, params.minMarginFloorPct)
      : seller.minMarginFloorPct;
  const minMarginPct = minMarginFloorPct / 100;

  const customerStateCode = resolveCustomerStateCode(params.customer);
  const isIntraState = customerStateCode === seller.stateCode;

  const gstRuleBadge = params.customer.gstin
    ? `Customer GSTIN ${customerStateCode}... -> ${
        isIntraState ? 'CGST + SGST' : 'IGST'
      }`
    : `Customer state ${customerStateCode} (${params.customer.state}) -> ${
        isIntraState ? 'CGST + SGST' : 'IGST'
      }`;

  const extraExpenses = round2(Math.max(0, params.extraExpenses ?? 0));

  const validPairs = params.lines
    .map((input) => {
      const item = lookup(input.sku);
      if (!item || !Number.isFinite(input.qty) || input.qty <= 0) return null;
      return { input, item };
    })
    .filter((x): x is { input: QuoteLineInput; item: CatalogItem } => x !== null);

  if (validPairs.length === 0) {
    const emptyFloor = round2(extraExpenses * (1 + minMarginPct));
    return {
      lines: [],
      countedLines: 0,
      totalLines: 0,
      hasMissingCosts: false,
      taxInclusive,
      quoteMode,
      b2bMarginOverride20,
      totalCost: extraExpenses,
      extraExpenses,
      floor: emptyFloor,
      greenThreshold: emptyFloor,
      minMarginPct,
      minMarginFloorPct,
      taxableTotal: 0,
      netTaxable: 0,
      profit: -extraExpenses,
      netProfit: -extraExpenses,
      profitPctOnCost: 0,
      marginPct: 0,
      trafficLight: 'GREEN',
      isFloorBreached: false,
      discountPctApplied: 0,
      discountAmountApplied: 0,
      preDiscountBasis: 0,
      maxSafeDiscountAmount: 0,
      maxSafeDiscountPct: 0,
      customerStateCode,
      isIntraState,
      gstRuleBadge,
      cgst: 0,
      sgst: 0,
      igst: 0,
      totalGst: 0,
      gst: 0,
      calculatedGrandTotal: 0,
      finalTotal: params.finalTotal ?? null,
      roundOff: 0,
      grandTotal: 0,
      advance40: 0,
      counterOfferPreGst: 0,
      counterOfferWithGst: 0,
      upiUri:
        quoteMode === 'B2B_PROJECT'
          ? ''
          : buildUpiUri(
              0,
              `Quote Advance - ${params.customer.name}`,
              seller.upiVpa,
              seller.upiName
            ),
    };
  }

  // First pass: pre-discount taxable, GST & cost
  let rawTaxableTotal = 0;
  let rawTotalGst = 0;
  let rawGrandTotal = 0;
  let countedLines = 0;
  let totalCost = extraExpenses;

  const firstPass = validPairs.map(({ input, item }) => {
    const qty = Math.max(1, Math.round(input.qty));
    const unitSell = Math.max(0, input.sellPrice);

    const costCounted =
      input.materialCost !== null && Number.isFinite(input.materialCost);
    if (costCounted) countedLines += 1;

    const lineCost = costCounted
      ? round2(
          (input.materialCost ?? 0) * qty +
            Math.max(0, input.labourCost) * qty +
            Math.max(0, input.otherCost)
        )
      : 0;

    if (costCounted) {
      totalCost += lineCost;
    }

    const rawLineInputTotal = round2(unitSell * qty);
    const blendedRate = item.solarTurnkey ? 0.089 : item.gstPct / 100;

    let rawTaxable = 0;
    let rawGst = 0;
    let rawTotal = 0;

    if (b2bMarginOverride20 && costCounted) {
      rawTaxable = round2(lineCost * 1.2);
      rawGst = computeLineGst(rawTaxable, item).gst;
      rawTotal = round2(rawTaxable + rawGst);
    } else if (taxInclusive) {
      rawTotal = rawLineInputTotal;
      rawTaxable = round2(rawTotal / (1 + blendedRate));
      rawGst = round2(rawTotal - rawTaxable);
    } else {
      rawTaxable = rawLineInputTotal;
      rawGst = computeLineGst(rawTaxable, item).gst;
      rawTotal = round2(rawTaxable + rawGst);
    }

    rawTaxableTotal += rawTaxable;
    rawTotalGst += rawGst;
    rawGrandTotal += rawTotal;

    return {
      input,
      item,
      qty,
      unitSell,
      blendedRate,
      rawTaxable,
      rawTotal,
      costCounted,
      lineCost,
    };
  });

  rawTaxableTotal = round2(rawTaxableTotal);
  rawTotalGst = round2(rawTotalGst);
  rawGrandTotal = round2(rawGrandTotal);
  totalCost = round2(totalCost);

  const netTaxableMin = round2(totalCost * (1 + minMarginFloorPct / 100));
  const weightedFloor = netTaxableMin;
  const greenThreshold = netTaxableMin;

  const blendedGstRate =
    rawTaxableTotal > 0 ? rawTotalGst / rawTaxableTotal : 0.18;
  const currentBasis = taxInclusive ? rawGrandTotal : rawTaxableTotal;
  const minBasis = taxInclusive
    ? netTaxableMin * (1 + blendedGstRate)
    : netTaxableMin;

  const maxSafeDiscountAmount =
    currentBasis > minBasis ? floor2(currentBasis - minBasis) : 0;
  const maxSafeDiscountPct =
    currentBasis > 0 ? floor2((maxSafeDiscountAmount / currentBasis) * 100) : 0;

  // Discount or finalTotal override
  const hasFinalOverride =
    params.finalTotal !== null &&
    params.finalTotal !== undefined &&
    Number.isFinite(params.finalTotal) &&
    params.finalTotal > 0;

  let discountAmountApplied = 0;
  let discountPctApplied = 0;
  let scaleFactor = 1;

  if (hasFinalOverride && rawGrandTotal > 0 && params.finalTotal) {
    scaleFactor = params.finalTotal / rawGrandTotal;
  } else if (
    params.discountAmount !== null &&
    params.discountAmount !== undefined &&
    Number.isFinite(params.discountAmount) &&
    params.discountAmount > 0 &&
    currentBasis > 0
  ) {
    discountAmountApplied = round2(Math.min(currentBasis, params.discountAmount));
    discountPctApplied = round2((discountAmountApplied / currentBasis) * 100);
    const targetBasis = round2(Math.max(0, currentBasis - discountAmountApplied));
    scaleFactor = targetBasis / currentBasis;
  } else if (
    params.discountPct !== null &&
    params.discountPct !== undefined &&
    Number.isFinite(params.discountPct) &&
    params.discountPct > 0 &&
    currentBasis > 0
  ) {
    const clampedPct = Math.min(100, Math.max(0, params.discountPct));
    discountAmountApplied = round2(currentBasis * (clampedPct / 100));
    discountPctApplied = round2(clampedPct);
    const targetBasis = round2(Math.max(0, currentBasis - discountAmountApplied));
    scaleFactor = targetBasis / currentBasis;
  }

  const evaluatedLines: EvaluatedLine[] = firstPass.map(
    (
      { input, item, qty, unitSell, blendedRate, rawTaxable, rawTotal, costCounted, lineCost },
      idx
    ) => {
      let lineTaxable = 0;
      let lineGst = 0;
      let lineTotal = 0;
      let solarSplit: SolarTurnkeySplit | undefined;

      if (taxInclusive && !hasFinalOverride && !b2bMarginOverride20) {
        lineTotal = round2(rawTotal * scaleFactor);
        lineTaxable = round2(lineTotal / (1 + blendedRate));
        lineGst = round2(lineTotal - lineTaxable);
        if (item.solarTurnkey) {
          const goodsTaxable = round2(lineTaxable * 0.7);
          const serviceTaxable = round2(lineTaxable - goodsTaxable);
          const goodsGst5 = round2(goodsTaxable * 0.05);
          const serviceGst18 = round2(lineGst - goodsGst5);
          solarSplit = {
            goodsTaxable,
            goodsGst5,
            serviceTaxable,
            serviceGst18,
          };
        }
      } else {
        lineTaxable = round2(rawTaxable * scaleFactor);
        const gstResult = computeLineGst(lineTaxable, item);
        lineGst = gstResult.gst;
        solarSplit = gstResult.solarSplit;
        lineTotal = round2(lineTaxable + lineGst);
      }

      const effectiveUnitPrice = qty > 0 ? round2(lineTaxable / qty) : unitSell;
      const lineProfit = costCounted ? round2(lineTaxable - lineCost) : 0;

      return {
        id: input.id,
        rowNumber: idx + 1,
        sku: item.sku,
        name: input.name ?? item.name,
        qty,
        unit: input.unit ?? item.unit,
        materialCost: input.materialCost,
        labourCost: input.labourCost,
        otherCost: input.otherCost,
        sellPrice: unitSell,
        effectiveUnitPrice,
        lineCost,
        costCounted,
        lineTaxable,
        gstPct: item.gstPct,
        hsn: item.hsn,
        displayDashQty: Boolean(item.displayDashQty),
        solarTurnkey: Boolean(item.solarTurnkey),
        solarSplit,
        lineGst,
        lineTotal,
        lineProfit,
        minMarginPct: item.minMarginPct,
        isTypicalTemplate: input.isTypicalTemplate,
        includedItemsText: input.includedItemsText,
        extraChargesNote: input.extraChargesNote,
      };
    }
  );

  const taxableTotal = round2(
    evaluatedLines.reduce((sum, l) => sum + l.lineTaxable, 0)
  );
  const totalGst = round2(evaluatedLines.reduce((sum, l) => sum + l.lineGst, 0));
  const calculatedGrandTotal = round2(taxableTotal + totalGst);

  const cgst = isIntraState ? round2(totalGst / 2) : 0;
  const sgst = isIntraState ? round2(totalGst - cgst) : 0;
  const igst = isIntraState ? 0 : totalGst;

  const roundOff =
    hasFinalOverride && params.finalTotal
      ? round2(params.finalTotal - calculatedGrandTotal)
      : 0;
  const grandTotal =
    hasFinalOverride && params.finalTotal
      ? round2(params.finalTotal)
      : calculatedGrandTotal;

  const profit = round2(taxableTotal - totalCost);
  const profitPctOnCost = totalCost > 0 ? profit / totalCost : 0;
  const marginPct = totalCost > 0 ? round2((profit / totalCost) * 100) : 100;
  const trafficLight = classifyMarkupLight(taxableTotal, totalCost, minMarginFloorPct);
  const isFloorBreached = totalCost > 0 && marginPct + 1e-6 < minMarginFloorPct;

  const effectiveTaxFactor =
    taxableTotal > 0 ? calculatedGrandTotal / taxableTotal : 1.18;
  const counterOfferPreGst = Math.ceil(weightedFloor / 10) * 10;
  const counterOfferWithGst = round2(counterOfferPreGst * effectiveTaxFactor);

  // Optional non-mutating check_margin advisory
  // For all-in offers across mixed GST rates (5%, 8.9% turnkey, 18%),
  // scale each line's taxable value by uniform k = targetAllIn / rawGrandTotal
  // and recompute each line's GST from its own rate.
  let marginCheckAdvisory: QuoteEvaluation['marginCheckAdvisory'];
  if (params.advisoryOffer && params.advisoryOffer.amount > 0) {
    let netTaxableAdv = round2(params.advisoryOffer.amount);
    if (params.advisoryOffer.includesGst && rawGrandTotal > 0) {
      const k = params.advisoryOffer.amount / rawGrandTotal;
      netTaxableAdv = round2(
        firstPass.reduce((sum, p) => sum + round2(p.rawTaxable * k), 0)
      );
    } else if (params.advisoryOffer.includesGst) {
      netTaxableAdv = round2(params.advisoryOffer.amount / effectiveTaxFactor);
    }
    const advProfit = round2(netTaxableAdv - totalCost);
    const advMarkup = totalCost > 0 ? advProfit / totalCost : 0;
    const advLight = classifyMarkupLight(netTaxableAdv, totalCost, minMarginFloorPct);
    const advPctStr = `${(advMarkup * 100).toFixed(1)}%`;
    const minStr = `${minMarginFloorPct.toFixed(1)}%`;
    const message =
      advLight === 'RED'
        ? `At ${formatINR(params.advisoryOffer.amount, 0)} (${
            params.advisoryOffer.includesGst ? 'all-in' : '+GST'
          }), pre-GST value is ${formatINR(netTaxableAdv, 0)} — profit ${formatINR(
            advProfit,
            0
          )} (${advPctStr} on cost, below ${minStr} floor of ${formatINR(
            weightedFloor,
            0
          )}). Counter at ${formatINR(counterOfferPreGst, 0)} + GST (${formatINR(
            counterOfferWithGst,
            0
          )} all-in).`
        : advLight === 'AMBER'
        ? `At ${formatINR(params.advisoryOffer.amount, 0)} (${
            params.advisoryOffer.includesGst ? 'all-in' : '+GST'
          }), pre-GST value is ${formatINR(netTaxableAdv, 0)} — profit ${formatINR(
            advProfit,
            0
          )} (${advPctStr} on cost). Thin margin (AMBER, floor ${minStr}).`
        : `At ${formatINR(params.advisoryOffer.amount, 0)} (${
            params.advisoryOffer.includesGst ? 'all-in' : '+GST'
          }), pre-GST value is ${formatINR(netTaxableAdv, 0)} — healthy profit ${formatINR(
            advProfit,
            0
          )} (${advPctStr} on cost, GREEN).`;

    marginCheckAdvisory = {
      targetAmount: params.advisoryOffer.amount,
      includesGst: params.advisoryOffer.includesGst,
      netTaxable: netTaxableAdv,
      profit: advProfit,
      markupPct: advMarkup,
      light: advLight,
      message,
    };
  }

  const advance40 = Math.round(grandTotal * 0.4);

  return {
    lines: evaluatedLines,
    countedLines,
    totalLines: evaluatedLines.length,
    hasMissingCosts: countedLines < evaluatedLines.length,
    taxInclusive,
    quoteMode,
    b2bMarginOverride20,
    totalCost,
    extraExpenses,
    floor: weightedFloor,
    greenThreshold,
    minMarginPct,
    minMarginFloorPct,
    taxableTotal,
    netTaxable: taxableTotal,
    profit,
    netProfit: profit,
    profitPctOnCost,
    marginPct,
    trafficLight,
    isFloorBreached,
    discountPctApplied,
    discountAmountApplied,
    preDiscountBasis: currentBasis,
    maxSafeDiscountAmount,
    maxSafeDiscountPct,
    customerStateCode,
    isIntraState,
    gstRuleBadge,
    cgst,
    sgst,
    igst,
    totalGst,
    gst: totalGst,
    calculatedGrandTotal,
    finalTotal: params.finalTotal ?? null,
    roundOff,
    grandTotal,
    advance40,
    counterOfferPreGst,
    counterOfferWithGst,
    marginCheckAdvisory,
    upiUri:
      quoteMode === 'B2B_PROJECT'
        ? ''
        : buildUpiUri(
            advance40,
            `40pct advance - ${params.customer.name} (${params.customer.area})`,
            seller.upiVpa,
            seller.upiName
          ),
  };
}
