import {
  CATALOG,
  CatalogItem,
  DEMO_COMPANY,
  findCatalogItem,
} from '@/data/catalog';
import { CustomerProfile } from '@/data/customers';

export type CommandType =
  | 'create_quote'
  | 'add_item'
  | 'remove_item'
  | 'change_qty'
  | 'add_template'
  | 'set_cost'
  | 'add_expense'
  | 'set_markup'
  | 'gst_extra'
  | 'gst_included'
  | 'check_margin'
  | 'set_final_price'
  | 'rate_update'
  | 'who_owes'
  | 'undo';

export interface ParsedCommand {
  type: CommandType;
  customerQuery?: string;
  sku?: string;
  itemQuery?: string;
  qty?: number;
  rowIndex?: number; // 1-based row index if user says "row 2 material 1850"
  costField?: 'material' | 'labour' | 'travel' | 'other';
  amount?: number;
  percent?: number;
  templateName?: string;
  rateDirection?: 'same' | 'up' | 'down';
  missingPricePrompt?: string;
}

export interface ParsedSpeechResult {
  commands: ParsedCommand[];
  detectedLanguage: 'en' | 'ta' | 'hi' | 'mixed';
  confidence: number;
}

export type TrafficLight = 'GREEN' | 'YELLOW' | 'RED';

export interface QuoteLineInput {
  id: string;
  sku: string;
  name?: string;
  qty: number;
  unit?: string;
  materialCost: number | null; // null => cost missing
  labourCost: number;
  otherCost: number; // travel/other per line
  sellPrice: number; // pre-GST unit selling price
  isTypicalTemplate?: boolean;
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
}

export interface QuoteEvaluation {
  lines: EvaluatedLine[];
  countedLines: number;
  totalLines: number;
  hasMissingCosts: boolean;
  totalCost: number; // includes counted line costs + extraExpenses
  extraExpenses: number;
  floor: number; // cost * (1 + weighted minMarginPct)
  greenThreshold: number; // cost * (1 + weighted minMarginPct + 0.05)
  minMarginPct: number;
  taxableTotal: number;
  profit: number;
  profitPctOnCost: number;
  trafficLight: TrafficLight;
  customerStateCode: string;
  isIntraState: boolean;
  gstRuleBadge: string;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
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

export function buildUpiUri(amount: number, note: string): string {
  const params = new URLSearchParams({
    pa: DEMO_COMPANY.upiVpa,
    pn: DEMO_COMPANY.upiName,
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
  minMarginPct: number
): TrafficLight {
  if (cost <= 0) return 'GREEN';
  const floor = cost * (1 + minMarginPct);
  const greenThreshold = cost * (1 + minMarginPct + 0.05);
  if (netTaxable + 0.005 < floor) return 'RED';
  if (netTaxable + 0.005 < greenThreshold) return 'YELLOW';
  return 'GREEN';
}

/**
 * Evaluates all quote lines, costs, markup-on-cost margin guard, smart GST,
 * optional proportional discount from deal.finalTotal + round-off row,
 * and optional non-mutating check_margin advisory.
 */
export function evaluateQuote(params: {
  lines: QuoteLineInput[];
  customer: CustomerProfile;
  extraExpenses?: number;
  finalTotal?: number | null;
  advisoryOffer?: { amount: number; includesGst: boolean } | null;
  catalogLookup?: (sku: string) => CatalogItem | undefined;
}): QuoteEvaluation {
  const lookup = params.catalogLookup ?? findCatalogItem;
  const customerStateCode = resolveCustomerStateCode(params.customer);
  const isIntraState = customerStateCode === DEMO_COMPANY.stateCode;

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
    return {
      lines: [],
      countedLines: 0,
      totalLines: 0,
      hasMissingCosts: false,
      totalCost: extraExpenses,
      extraExpenses,
      floor: extraExpenses,
      greenThreshold: extraExpenses,
      minMarginPct: 0.15,
      taxableTotal: 0,
      profit: -extraExpenses,
      profitPctOnCost: 0,
      trafficLight: 'GREEN',
      customerStateCode,
      isIntraState,
      gstRuleBadge,
      cgst: 0,
      sgst: 0,
      igst: 0,
      totalGst: 0,
      calculatedGrandTotal: 0,
      finalTotal: params.finalTotal ?? null,
      roundOff: 0,
      grandTotal: 0,
      advance40: 0,
      counterOfferPreGst: 0,
      counterOfferWithGst: 0,
      upiUri: buildUpiUri(0, `Quote Advance - ${params.customer.name}`),
    };
  }

  // First pass: pre-discount taxable & cost
  let rawTaxableTotal = 0;
  let rawGrandTotal = 0;
  let countedLines = 0;
  let totalCost = extraExpenses;
  let weightedFloor = extraExpenses;

  const firstPass = validPairs.map(({ input, item }) => {
    const qty = Math.max(1, Math.round(input.qty));
    const unitSell = Math.max(0, input.sellPrice);
    const rawTaxable = round2(unitSell * qty);
    const { gst: rawGst } = computeLineGst(rawTaxable, item);
    rawTaxableTotal += rawTaxable;
    rawGrandTotal += round2(rawTaxable + rawGst);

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
      weightedFloor += round2(lineCost * (1 + item.minMarginPct));
    }

    return {
      input,
      item,
      qty,
      unitSell,
      rawTaxable,
      costCounted,
      lineCost,
    };
  });

  totalCost = round2(totalCost);
  weightedFloor = round2(weightedFloor);

  const minMarginPct =
    totalCost > 0 ? (weightedFloor - totalCost) / totalCost : 0.15;
  const greenThreshold = round2(totalCost * (1 + minMarginPct + 0.05));

  // If deal.finalTotal is explicitly set via set_final_price, spread discount proportionally
  const hasFinalOverride =
    params.finalTotal !== null &&
    params.finalTotal !== undefined &&
    Number.isFinite(params.finalTotal) &&
    params.finalTotal > 0;

  const scaleFactor =
    hasFinalOverride && rawGrandTotal > 0 && params.finalTotal
      ? params.finalTotal / rawGrandTotal
      : 1;

  const evaluatedLines: EvaluatedLine[] = firstPass.map(
    ({ input, item, qty, unitSell, rawTaxable, costCounted, lineCost }, idx) => {
      const lineTaxable = round2(rawTaxable * scaleFactor);
      const effectiveUnitPrice = qty > 0 ? round2(lineTaxable / qty) : unitSell;
      const { gst: lineGst, solarSplit } = computeLineGst(lineTaxable, item);
      const lineTotal = round2(lineTaxable + lineGst);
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
  const trafficLight = classifyMarkupLight(taxableTotal, totalCost, minMarginPct);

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
    let netTaxable = round2(params.advisoryOffer.amount);
    if (params.advisoryOffer.includesGst && rawGrandTotal > 0) {
      const k = params.advisoryOffer.amount / rawGrandTotal;
      netTaxable = round2(
        firstPass.reduce((sum, p) => sum + round2(p.rawTaxable * k), 0)
      );
    } else if (params.advisoryOffer.includesGst) {
      netTaxable = round2(params.advisoryOffer.amount / effectiveTaxFactor);
    }
    const advProfit = round2(netTaxable - totalCost);
    const advMarkup = totalCost > 0 ? advProfit / totalCost : 0;
    const advLight = classifyMarkupLight(netTaxable, totalCost, minMarginPct);
    const advPctStr = `${(advMarkup * 100).toFixed(1)}%`;
    const minStr = `${(minMarginPct * 100).toFixed(1)}%`;
    const message =
      advLight === 'RED'
        ? `At ${formatINR(params.advisoryOffer.amount, 0)} (${
            params.advisoryOffer.includesGst ? 'all-in' : '+GST'
          }), pre-GST value is ${formatINR(netTaxable, 0)} — profit ${formatINR(
            advProfit,
            0
          )} (${advPctStr} on cost, below ${minStr} floor of ${formatINR(
            weightedFloor,
            0
          )}). Counter at ${formatINR(counterOfferPreGst, 0)} + GST (${formatINR(
            counterOfferWithGst,
            0
          )} all-in).`
        : advLight === 'YELLOW'
        ? `At ${formatINR(params.advisoryOffer.amount, 0)} (${
            params.advisoryOffer.includesGst ? 'all-in' : '+GST'
          }), pre-GST value is ${formatINR(netTaxable, 0)} — profit ${formatINR(
            advProfit,
            0
          )} (${advPctStr} on cost). Thin margin (YELLOW, floor ${minStr}).`
        : `At ${formatINR(params.advisoryOffer.amount, 0)} (${
            params.advisoryOffer.includesGst ? 'all-in' : '+GST'
          }), pre-GST value is ${formatINR(netTaxable, 0)} — healthy profit ${formatINR(
            advProfit,
            0
          )} (${advPctStr} on cost, GREEN).`;

    marginCheckAdvisory = {
      targetAmount: params.advisoryOffer.amount,
      includesGst: params.advisoryOffer.includesGst,
      netTaxable,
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
    totalCost,
    extraExpenses,
    floor: weightedFloor,
    greenThreshold,
    minMarginPct,
    taxableTotal,
    profit,
    profitPctOnCost,
    trafficLight,
    customerStateCode,
    isIntraState,
    gstRuleBadge,
    cgst,
    sgst,
    igst,
    totalGst,
    calculatedGrandTotal,
    finalTotal: params.finalTotal ?? null,
    roundOff,
    grandTotal,
    advance40,
    counterOfferPreGst,
    counterOfferWithGst,
    marginCheckAdvisory,
    upiUri: buildUpiUri(
      advance40,
      `40pct advance - ${params.customer.name} (${params.customer.area})`
    ),
  };
}
