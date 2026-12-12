/**
 * scripts/verify.ts
 *
 * Deterministic engine verification for BolQuote AI (6 MVP SKUs, EN/TA/HI, 40%/60% terms).
 * Imports parser + margin engine directly — no server, no browser, no API key.
 *
 * Run with:  npx tsx scripts/verify.ts
 */

import {
  CATALOG,
  DEMO_COMPANY,
  findCatalogItem as findAnyCatalogItem,
  getDropdownCatalogForMode,
} from '../src/data/catalog';
import {
  ALL_CUSTOMERS,
  B2B_CUSTOMERS,
  B2B_PAST_QUOTES,
  matchCustomers,
  SEED_CUSTOMERS,
} from '../src/data/customers';
import { parseCommandsWithFallback } from '../src/lib/fallbackParser';
import {
  computeAllDerivedDues,
  computeDerivedCustomerDue,
  getInitialLedgerEntries,
  getStaleItemsInQuote,
} from '../src/lib/ledger';
import {
  evaluateQuote,
  formatINR,
  QuoteLineInput,
  round2,
} from '../src/lib/marginEngine';
import { computeBalanceDue, makeDeal, recordDealPayment } from '../src/lib/deal';
import { getPaymentRequest } from '../src/lib/paymentState';
import { buildOutboundPayload, buildQuoteSummaryText } from '../src/lib/channel';
import { getUpsellSuggestions } from '../src/lib/upsell';
import { buildGeminiPrompt, sanitizeGeminiResponse } from '../src/lib/analyzeHelpers';
import { toPublicQuote } from '../src/lib/publicQuote';
import { generateInvoicePdf } from '../src/lib/pdfGenerator';

const AS_OF_DATE = '2026-11-30';

function hr(label: string) {
  console.log('\n' + '─'.repeat(64));
  console.log(`  ${label}`);
  console.log('─'.repeat(64));
}

function kv(label: string, value: string | number) {
  const v =
    typeof value === 'number'
      ? Number.isInteger(value)
        ? String(value)
        : value.toFixed(2)
      : value;
  console.log(`  ${label.padEnd(34)} ${v}`);
}

function findItem(sku: string) {
  return CATALOG.find((c) => c.sku === sku)!;
}

function buildLinesFromParsed(
  commands: ReturnType<typeof parseCommandsWithFallback>['commands']
): QuoteLineInput[] {
  const lines: QuoteLineInput[] = [];
  for (const cmd of commands) {
    if (cmd.type === 'add_item' && cmd.sku) {
      const item = findItem(cmd.sku);
      if (!item) continue;
      lines.push({
        id: `v-${item.sku}-${lines.length}`,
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
  return lines;
}

console.log(`\n  Company: ${DEMO_COMPANY.name} (Prop: ${DEMO_COMPANY.proprietor})`);
console.log(`  VPA: ${DEMO_COMPANY.upiVpa} | Catalog SKUs: ${CATALOG.length} | Customers: ${SEED_CUSTOMERS.length}`);

// ─── SCENARIO 1: English · Solar 3kW + Installation/Commissioning ────────────
hr('SCENARIO 1 — English · 3kW Solar Turnkey + Installation (Surya · Avadi)');

const speech1 =
  'Quote for Surya Avadi: 1 3kW solar rooftop system and installation commissioning, check margin at 205000 all in';
const parsed1 = parseCommandsWithFallback(speech1);
const cust1 = matchCustomers(parsed1.commands.find((c) => c.customerQuery)?.customerQuery)[0] ?? SEED_CUSTOMERS[0];
const lines1 = buildLinesFromParsed(parsed1.commands);
const checkCmd1 = parsed1.commands.find((c) => c.type === 'check_margin');
const eval1 = evaluateQuote({
  lines: lines1,
  customer: cust1,
  taxInclusive: false,
  advisoryOffer: checkCmd1?.amount
    ? { amount: checkCmd1.amount, includesGst: true }
    : undefined,
});

console.log(`\n  Input: "${speech1}"`);
console.log(`  Detected: ${parsed1.detectedLanguage} | Commands: ${parsed1.commands.map((c) => c.type + (c.sku ? '/' + c.sku : '')).join(', ')}`);
eval1.lines.forEach((l) =>
  console.log(`    ${l.name.padEnd(40)} qty=${l.displayDashQty ? '-' : l.qty} taxable=${l.lineTaxable.toFixed(2)} gst=${l.lineGst.toFixed(2)} total=${l.lineTotal.toFixed(2)}`)
);
console.log('');
kv('GST rule', eval1.gstRuleBadge);
kv('Taxable total', eval1.taxableTotal.toFixed(2));
kv('CGST', eval1.cgst.toFixed(2));
kv('SGST', eval1.sgst.toFixed(2));
kv('Grand Total (catalog)', eval1.grandTotal.toFixed(2));
kv('Total cost', eval1.totalCost.toFixed(2));
kv('Profit (catalog)', formatINR(eval1.profit, 0));
kv('40% Advance', eval1.advance40.toFixed(2));
kv('Counter-offer pre-GST', formatINR(eval1.counterOfferPreGst, 0));
kv('Counter-offer with GST', formatINR(eval1.counterOfferWithGst, 0));
if (eval1.marginCheckAdvisory) {
  kv('Check margin @ 2,05,000 all-in', `${eval1.marginCheckAdvisory.light} (profit ${formatINR(eval1.marginCheckAdvisory.profit, 0)}, ${(eval1.marginCheckAdvisory.markupPct * 100).toFixed(1)}%)`);
}
kv(`Stale rates (asOf ${AS_OF_DATE})`, getStaleItemsInQuote(lines1, {}, AS_OF_DATE).map((s) => s.sku).join(', ') || 'none');

// ─── SCENARIO 2: Tamil · CCTV & Cable ────────────────────────────────────────
hr('SCENARIO 2 — தமிழ் · CCTV & 50m Cable (Karthik · Ambattur)');

const speech2 =
  'கார்த்திக் அம்பத்தூர்: 2 சிசிடிவி கேமரா சுவிட்ச்போர்டு செட்டப் மற்றும் 50 மீட்டர் கேபிள் கொட்டேஷன் போடுங்க';
const parsed2 = parseCommandsWithFallback(speech2);
const cust2 = matchCustomers(parsed2.commands.find((c) => c.customerQuery)?.customerQuery)[0] ?? SEED_CUSTOMERS[1];
const lines2 = buildLinesFromParsed(parsed2.commands);
const eval2 = evaluateQuote({ lines: lines2, customer: cust2, taxInclusive: false });

console.log(`\n  Input: "${speech2}"`);
console.log(`  Detected: ${parsed2.detectedLanguage} | Customer: ${cust2.name} (${cust2.area})`);
eval2.lines.forEach((l) =>
  console.log(`    ${l.name.padEnd(40)} qty=${l.qty} ${l.unit} taxable=${l.lineTaxable.toFixed(2)} gst=${l.lineGst.toFixed(2)} total=${l.lineTotal.toFixed(2)}`)
);
console.log('');
kv('GST rule', eval2.gstRuleBadge);
kv('Taxable total', eval2.taxableTotal.toFixed(2));
kv('CGST + SGST', `${eval2.cgst.toFixed(2)} + ${eval2.sgst.toFixed(2)}`);
kv('Grand Total (incl. GST)', eval2.grandTotal.toFixed(2));
kv('Total cost', eval2.totalCost.toFixed(2));
kv('Profit (₹)', formatINR(eval2.profit, 0));
kv('Profit % on cost', (eval2.profitPctOnCost * 100).toFixed(1) + '%');
kv('Traffic light', eval2.trafficLight);
kv('40% Advance', eval2.advance40.toFixed(2));

// ─── SCENARIO 3: Hindi · B2B Inverter & Battery (Kaveri · IGST) ─────────────
hr('SCENARIO 3 — हिन्दी · B2B Inverter & Battery 95k all-in (Kaveri · IGST)');

const speech3 =
  'कावेरी फैक्ट्री के लिए 1 बी2बी इन्वर्टर और बैटरी पैक का कोटेशन बनाओ, कस्टमर 95000 ऑल इन मांग रहा है, मार्जिन चेक करो';
const parsed3 = parseCommandsWithFallback(speech3);
const cust3 = matchCustomers(parsed3.commands.find((c) => c.customerQuery)?.customerQuery)[0] ?? SEED_CUSTOMERS[3];
const lines3 = buildLinesFromParsed(parsed3.commands);
const checkCmd3 = parsed3.commands.find((c) => c.type === 'check_margin');
const eval3 = evaluateQuote({
  lines: lines3,
  customer: cust3,
  taxInclusive: false,
  advisoryOffer: checkCmd3?.amount
    ? { amount: checkCmd3.amount, includesGst: true }
    : undefined,
});

console.log(`\n  Input: "${speech3}"`);
console.log(`  Detected: ${parsed3.detectedLanguage} | Customer: ${cust3.name} (${cust3.area})`);
console.log('');
kv('GST rule', eval3.gstRuleBadge);
kv('Taxable total (catalog)', eval3.taxableTotal.toFixed(2));
kv('IGST (18%)', eval3.igst.toFixed(2));
kv('Grand Total (catalog)', eval3.grandTotal.toFixed(2));
kv('Total cost', eval3.totalCost.toFixed(2));
kv('Profit (catalog)', formatINR(eval3.profit, 0));
kv('40% Advance (catalog)', eval3.advance40.toFixed(2));
if (eval3.marginCheckAdvisory) {
  kv('Check margin @ 95,000 all-in', `${eval3.marginCheckAdvisory.light} (net taxable ${eval3.marginCheckAdvisory.netTaxable.toFixed(2)}, profit ${formatINR(eval3.marginCheckAdvisory.profit, 0)}, ${(eval3.marginCheckAdvisory.markupPct * 100).toFixed(1)}%)`);
}

// ─── SCENARIO 4: 40% Advance → Variation → Invoice Balance Due ───────────────
hr('SCENARIO 4 — 40% Advance → Variation → Invoice Balance Due (Kaveri)');

const lockedTotal = 100000;
const eval4 = evaluateQuote({ lines: lines3, customer: cust3, taxInclusive: false, finalTotal: lockedTotal });
const deal = makeDeal({
  customer: cust3,
  quoteNumber: 'BQ-101',
  status: 'INVOICED',
  lines: lines3,
  evaluatedLines: eval4.lines,
  grandTotal: eval4.grandTotal,
  advance40: eval4.advance40,
  taxableTotal: eval4.taxableTotal,
  cgst: eval4.cgst,
  sgst: eval4.sgst,
  igst: eval4.igst,
  totalGst: eval4.totalGst,
  isIntraState: eval4.isIntraState,
  upiUri: '',
  finalTotal: lockedTotal,
});

// 40% advance received
deal.advanceReceived = eval4.advance40;
// Mid-job variation: 20 Mtrs Cable (CAB-4SQ) incl. 18% GST
const cable = findItem('CAB-4SQ');
const varAmt = round2(cable.sellPrice * 20 * 1.18);
deal.variations = [
  { id: 'v1', description: 'Add 20 Mtrs Cable (CAB-4SQ) incl. GST', amount: varAmt, createdAt: new Date().toISOString() },
];
deal.variationTotal = varAmt;
const balanceDue = computeBalanceDue(deal);

kv('Locked Grand Total', formatINR(deal.grandTotal, 2));
kv('40% Advance Received', formatINR(deal.advanceReceived, 2));
kv('Variation (20m Cable incl. GST)', formatINR(varAmt, 2));
kv('Balance Due (60% + variation)', formatINR(balanceDue, 2));

// ─── SCENARIO 5 (A6a): Zero Double GST & Inclusive/Exclusive + Bundles ──────
hr('SCENARIO 5 (A6a) — Zero Double GST + Inclusive Default + Bundle Line');

function assert(cond: boolean, msg: string) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

const cctvLine: QuoteLineInput = {
  id: 'bundle-1',
  sku: 'CCTV-SWB',
  name: '4 CCTV Cameras + 5mm Wire Bundle',
  qty: 1,
  unit: 'Set',
  materialCost: 14000,
  labourCost: 0,
  otherCost: 0,
  sellPrice: 20000,
  includedItemsText: '4 CCTV Cameras + 5mm Wire Bundle',
  extraChargesNote: 'excess wire length charged extra',
};

const evalInc20k = evaluateQuote({ lines: [cctvLine], customer: cust1 });
assert(evalInc20k.taxInclusive === true, 'taxInclusive should default to true');
assert(evalInc20k.taxableTotal === 16949.15, `20k inclusive taxable expected 16949.15, got ${evalInc20k.taxableTotal}`);
assert(evalInc20k.totalGst === 3050.85, `20k inclusive GST expected 3050.85, got ${evalInc20k.totalGst}`);
assert(evalInc20k.grandTotal === 20000.0, `20k inclusive grandTotal expected 20000.00, got ${evalInc20k.grandTotal}`);
assert(evalInc20k.lines[0].includedItemsText === '4 CCTV Cameras + 5mm Wire Bundle', 'bundle includedItemsText preserved');

const evalExc20k = evaluateQuote({ lines: [cctvLine], customer: cust1, taxInclusive: false });
assert(evalExc20k.taxableTotal === 20000.0, `20k exclusive taxable expected 20000.00, got ${evalExc20k.taxableTotal}`);
assert(evalExc20k.totalGst === 3600.0, `20k exclusive GST expected 3600.00, got ${evalExc20k.totalGst}`);
assert(evalExc20k.grandTotal === 23600.0, `20k exclusive grandTotal expected 23600.00, got ${evalExc20k.grandTotal}`);

const solarIncLine: QuoteLineInput = {
  id: 'sol-inc-1',
  sku: 'SOL-3KW-TK',
  qty: 1,
  materialCost: 85000,
  labourCost: 0,
  otherCost: 0,
  sellPrice: 108900,
};
const evalSolarInc = evaluateQuote({ lines: [solarIncLine], customer: cust1 });
assert(evalSolarInc.taxableTotal === 100000.0, `108900 solar inclusive taxable expected 100000.00, got ${evalSolarInc.taxableTotal}`);
assert(evalSolarInc.totalGst === 8900.0, `108900 solar inclusive GST expected 8900.00, got ${evalSolarInc.totalGst}`);
assert(evalSolarInc.grandTotal === 108900.0, `108900 solar inclusive total expected 108900.00, got ${evalSolarInc.grandTotal}`);

kv('20k Inclusive @18%', `${evalInc20k.taxableTotal.toFixed(2)} + ${evalInc20k.totalGst.toFixed(2)} = ${evalInc20k.grandTotal.toFixed(2)}`);
kv('20k Exclusive @18%', `${evalExc20k.taxableTotal.toFixed(2)} + ${evalExc20k.totalGst.toFixed(2)} = ${evalExc20k.grandTotal.toFixed(2)}`);
kv('108.9k Solar Turnkey Inc.', `${evalSolarInc.taxableTotal.toFixed(2)} + ${evalSolarInc.totalGst.toFixed(2)} = ${evalSolarInc.grandTotal.toFixed(2)}`);

// ─── SCENARIO 6 (A6b): Margin Shield & Safe Counter Ceiling ──────────────────
hr('SCENARIO 6 (A6b) — Margin Shield & Safe Counter Ceiling (12% Floor)');

const breachedInc = evaluateQuote({
  lines: [cctvLine],
  customer: cust1,
  discountPct: 10, // 20000 -> 18000 incl -> 15254.24 taxable vs 14000 cost = 8.96% (AMBER)
});
assert(breachedInc.trafficLight === 'AMBER', `10% discount expected AMBER, got ${breachedInc.trafficLight}`);
assert(breachedInc.isFloorBreached === true, '10% discount should breach 12% floor');

const snappedIncAmt = evaluateQuote({
  lines: [cctvLine],
  customer: cust1,
  discountAmount: breachedInc.maxSafeDiscountAmount,
});
assert(snappedIncAmt.marginPct >= 12.0, `Snapped inclusive marginPct must be >= 12.0, got ${snappedIncAmt.marginPct}`);
assert(Math.abs(snappedIncAmt.marginPct - 12.0) <= 0.01, `Snapped inclusive marginPct must be within 0.01 of 12.0, got ${snappedIncAmt.marginPct}`);
assert(snappedIncAmt.trafficLight === 'GREEN', `Snapped inclusive must be GREEN, got ${snappedIncAmt.trafficLight}`);

const snappedExcPct = evaluateQuote({
  lines: [cctvLine],
  customer: cust1,
  taxInclusive: false,
  discountPct: evalExc20k.maxSafeDiscountPct,
});
assert(snappedExcPct.marginPct >= 12.0, `Snapped exclusive marginPct must be >= 12.0, got ${snappedExcPct.marginPct}`);
assert(Math.abs(snappedExcPct.marginPct - 12.0) <= 0.01, `Snapped exclusive marginPct must be within 0.01 of 12.0, got ${snappedExcPct.marginPct}`);
assert(snappedExcPct.trafficLight === 'GREEN', `Snapped exclusive must be GREEN, got ${snappedExcPct.trafficLight}`);

const parsedWhatIf = parseCommandsWithFallback('What if I give 4%?');
assert(
  parsedWhatIf.commands.some((c) => c.type === 'apply_discount' && c.requested_discount_pct === 4 && c.what_if === true),
  'What if I give 4%? should produce requested_discount_pct=4 and what_if=true'
);
const parsedFlatDisc = parseCommandsWithFallback('Give Rs 2,000 discount');
assert(
  parsedFlatDisc.commands.some((c) => c.type === 'apply_discount' && c.requested_discount_amount === 2000 && !c.what_if),
  'Give Rs 2,000 discount should produce requested_discount_amount=2000'
);

kv('Breached 10% discount', `${breachedInc.trafficLight} (${breachedInc.marginPct.toFixed(2)}%)`);
kv('Safe Counter (Inclusive)', `${snappedIncAmt.trafficLight} (${snappedIncAmt.marginPct.toFixed(2)}%, max ${breachedInc.maxSafeDiscountPct.toFixed(2)}%)`);
kv('Safe Counter (Exclusive)', `${snappedExcPct.trafficLight} (${snappedExcPct.marginPct.toFixed(2)}%, max ${evalExc20k.maxSafeDiscountPct.toFixed(2)}%)`);

// ─── SCENARIO 7 (Round 3b): Dynamic QR, Zero Dues, Clone ABC + 4%, B2B 20% ───
hr('SCENARIO 7 — Dynamic QR Matrix, Zero Dues, Clone ABC + 4%, B2B 20%');

// (a) Status x Payments table for getPaymentRequest
const b2cEval = evaluateQuote({ lines: [cctvLine], customer: cust1, quoteMode: 'B2C_FAST' });
const baseB2cDeal = makeDeal({
  customer: cust1,
  quoteNumber: 'BQ-701',
  quoteMode: 'B2C_FAST',
  status: 'DRAFT',
  lines: [cctvLine],
  evaluatedLines: b2cEval.lines,
  grandTotal: b2cEval.grandTotal, // 20,000
  advance40: b2cEval.advance40,   // 8,000
  taxableTotal: b2cEval.taxableTotal,
  cgst: b2cEval.cgst,
  sgst: b2cEval.sgst,
  igst: b2cEval.igst,
  totalGst: b2cEval.totalGst,
  isIntraState: b2cEval.isIntraState,
  balanceDue: b2cEval.grandTotal,
});

// 1. DRAFT -> showQr false
const qrDraft = getPaymentRequest(baseB2cDeal);
assert(qrDraft.showQr === false && qrDraft.qrAmount === 0, 'DRAFT must have showQr=false');

// 2. QUOTED 0 paid -> showQr true, 8000
const quotedDeal = { ...baseB2cDeal, status: 'QUOTED' as const };
const qrQuoted = getPaymentRequest(quotedDeal);
assert(qrQuoted.showQr === true && qrQuoted.qrAmount === 8000, `QUOTED 0 paid expected 8000, got ${qrQuoted.qrAmount}`);

// 3. ACCEPTED partial advance (3000) -> showQr true, 5000
const partialAdvRes = recordDealPayment({ ...quotedDeal, status: 'ACCEPTED' }, 3000, 'advance');
assert(partialAdvRes.ok, 'Partial advance should succeed');
if (!partialAdvRes.ok) throw new Error(partialAdvRes.error);
const qrAccPartial = getPaymentRequest(partialAdvRes.deal);
assert(qrAccPartial.showQr === true && qrAccPartial.qrAmount === 5000, `ACCEPTED partial expected 5000, got ${qrAccPartial.qrAmount}`);

// 4. JOB full advance (5000 more = 8000) -> showQr false
const fullAdvRes = recordDealPayment({ ...partialAdvRes.deal, status: 'JOB' }, 5000, 'advance');
assert(fullAdvRes.ok, 'Remaining advance should succeed');
if (!fullAdvRes.ok) throw new Error(fullAdvRes.error);
const qrJobFullAdv = getPaymentRequest(fullAdvRes.deal);
assert(qrJobFullAdv.showQr === false && qrJobFullAdv.qrAmount === 0, 'JOB with full advance must have showQr=false');

// 5. INVOICED -> showQr true, balanceDue = 12000
const invoicedDeal = { ...fullAdvRes.deal, status: 'INVOICED' as const, invoiceNumber: 'INV-2612-701' };
const qrInvoiced = getPaymentRequest(invoicedDeal);
assert(qrInvoiced.showQr === true && qrInvoiced.qrAmount === 12000, `INVOICED expected 12000, got ${qrInvoiced.qrAmount}`);

// Reject overpayment > balanceDue
const overpay = recordDealPayment(invoicedDeal, 12001, 'balance');
assert(!overpay.ok, 'Overpayment > balanceDue must be rejected');

// 6. Partial payment on INVOICED (5000) -> balanceDue 7000, then remaining 7000 -> auto PAID & showQr false
const partialBalRes = recordDealPayment(invoicedDeal, 5000, 'balance');
assert(partialBalRes.ok && partialBalRes.deal.status === 'INVOICED' && partialBalRes.deal.balanceDue === 7000, 'Partial balance should leave 7000 due');
if (!partialBalRes.ok) throw new Error(partialBalRes.error);
const fullBalRes = recordDealPayment(partialBalRes.deal, 7000, 'balance');
assert(fullBalRes.ok && fullBalRes.deal.status === 'PAID' && fullBalRes.deal.balanceDue === 0, 'Full balance must auto-set status=PAID');
if (!fullBalRes.ok) throw new Error(fullBalRes.error);
const qrPaid = getPaymentRequest(fullBalRes.deal);
assert(qrPaid.showQr === false && qrPaid.qrAmount === 0, 'PAID must have showQr=false');
const paidWaText = buildQuoteSummaryText(fullBalRes.deal);
const paidOutbound = buildOutboundPayload(fullBalRes.deal);
assert(!paidWaText.includes('upi://') && !paidWaText.includes('solartech@okicici'), 'PAID WhatsApp text must have no UPI');
assert(paidOutbound.showQr === false && paidOutbound.upiUri === '', 'PAID outbound payload must have showQr=false');

// 7. B2B -> showQr always false, no UPI in WhatsApp/outbound
const abcCust = B2B_CUSTOMERS[0];
const dg250 = findAnyCatalogItem('DG-250')!;
const b2bLine: QuoteLineInput = {
  id: 'b2b-1',
  sku: dg250.sku,
  qty: 1,
  materialCost: dg250.materialCost,
  labourCost: 0,
  otherCost: 0,
  sellPrice: dg250.sellPrice,
};
const b2bEval = evaluateQuote({ lines: [b2bLine], customer: abcCust, quoteMode: 'B2B_PROJECT', taxInclusive: false });
const b2bDeal = makeDeal({
  customer: abcCust,
  quoteNumber: 'BQ-B2B-1',
  quoteMode: 'B2B_PROJECT',
  status: 'INVOICED',
  taxInclusive: false,
  lines: [b2bLine],
  evaluatedLines: b2bEval.lines,
  grandTotal: b2bEval.grandTotal,
  advance40: b2bEval.advance40,
  taxableTotal: b2bEval.taxableTotal,
  balanceDue: b2bEval.grandTotal,
});
const qrB2b = getPaymentRequest(b2bDeal);
const b2bWaText = buildQuoteSummaryText(b2bDeal);
const b2bOutbound = buildOutboundPayload(b2bDeal);
assert(qrB2b.showQr === false && qrB2b.qrAmount === 0, 'B2B must always have showQr=false');
assert(!b2bWaText.includes('upi://') && !b2bWaText.includes('solartech@okicici') && b2bOutbound.upiUri === '', 'B2B WhatsApp/outbound must have no UPI');

// (b) Zero dues on seed, derived dues on INVOICED partial payment
assert(getInitialLedgerEntries().length === 0, 'Initial ledger entries must be empty');
assert(ALL_CUSTOMERS.every((c) => c.udhaar === 0), 'All seeded customers must start at 0 udhaar');
const zeroDues = computeAllDerivedDues([], ALL_CUSTOMERS);
assert(zeroDues.every((d) => d.balance === 0), 'Derived dues with no deals must be 0');
const derivedAfterPartial = computeDerivedCustomerDue(cust1.id, [partialBalRes.deal, fullBalRes.deal]);
assert(derivedAfterPartial === 7000, `Derived due after partial invoice expected 7000, got ${derivedAfterPartial}`);

// (c) Clone ABC + 4% -> AMBER, Safe Counter -> 12.00% GREEN + Upsell
const cloneParsed = parseCommandsWithFallback('Clone ABC Textiles 250 kVA quote with 4% discount');
assert(cloneParsed.commands.some((c) => c.type === 'clone_quote'), 'clone_quote command parsed');
const cloneDiscCmd = cloneParsed.commands.find((c) => c.type === 'apply_discount');
assert(cloneDiscCmd?.requested_discount_pct === 4 && cloneDiscCmd?.what_if === true, 'clone_quote + 4% must emit what_if=true');

const qAbc101 = B2B_PAST_QUOTES[0];
const qAbcLines: QuoteLineInput[] = qAbc101.lines.map((l, i) => ({ id: `cl-${i}`, ...l }));
const upsellsAbc = getUpsellSuggestions(qAbcLines);
assert(upsellsAbc.some((u) => u.missingSku === 'AMF-01'), 'DG-250 without AMF-01 must suggest AMF-01 upsell');

const cloneBaseEval = evaluateQuote({ lines: qAbcLines, customer: abcCust, quoteMode: 'B2B_PROJECT', taxInclusive: false, minMarginFloorPct: 15 });
assert(Math.abs(cloneBaseEval.marginPct - 30.0) <= 0.01, `Q-ABC-101 base margin expected 30.00%, got ${cloneBaseEval.marginPct}`);

// Floor 15 + 4% => 24.80% GREEN
const clone4Floor15 = evaluateQuote({ lines: qAbcLines, customer: abcCust, quoteMode: 'B2B_PROJECT', taxInclusive: false, minMarginFloorPct: 15, discountPct: 4 });
assert(clone4Floor15.trafficLight === 'GREEN' && Math.abs(clone4Floor15.marginPct - 24.8) <= 0.01, `Floor 15 + 4% expected 24.80% GREEN, got ${clone4Floor15.marginPct} ${clone4Floor15.trafficLight}`);

// Floor 25 + 4% => 24.80% AMBER, Safe Counter => 25.00% (+/-0.01) GREEN
const clone4Eval = evaluateQuote({ lines: qAbcLines, customer: abcCust, quoteMode: 'B2B_PROJECT', taxInclusive: false, minMarginFloorPct: 25, discountPct: 4 });
assert(clone4Eval.trafficLight === 'AMBER' && clone4Eval.isFloorBreached, `Floor 25 + Clone ABC + 4% expected AMBER, got ${clone4Eval.trafficLight}`);

const cloneSafeEval = evaluateQuote({ lines: qAbcLines, customer: abcCust, quoteMode: 'B2B_PROJECT', taxInclusive: false, minMarginFloorPct: 25, discountAmount: clone4Eval.maxSafeDiscountAmount });
assert(cloneSafeEval.trafficLight === 'GREEN' && Math.abs(cloneSafeEval.marginPct - 25.0) <= 0.01, `Clone Safe Counter expected 25.00% GREEN, got ${cloneSafeEval.marginPct}`);

// Floor above base markup (floor 25 on 15% markup item) => maxSafeDiscount 0
const belowFloorEval = evaluateQuote({
  lines: [{ id: 'bf-1', sku: 'AMF-01', qty: 1, materialCost: 24347.83, labourCost: 0, otherCost: 0, sellPrice: 28000 }],
  customer: abcCust,
  quoteMode: 'B2B_PROJECT',
  taxInclusive: false,
  minMarginFloorPct: 25,
});
assert(belowFloorEval.isFloorBreached && belowFloorEval.maxSafeDiscountPct === 0 && belowFloorEval.maxSafeDiscountAmount === 0, 'Floor above base markup must yield maxSafeDiscount 0');

// (d) B2B 20% margin override math
const b2bOverride20Eval = evaluateQuote({ lines: [b2bLine], customer: abcCust, quoteMode: 'B2B_PROJECT', taxInclusive: false, minMarginFloorPct: 15, b2bMarginOverride20: true });
assert(b2bOverride20Eval.taxableTotal === round2(b2bOverride20Eval.totalCost * 1.2), 'B2B 20% override taxable must equal cost * 1.20');
assert(Math.abs(b2bOverride20Eval.marginPct - 20.0) <= 0.01, `B2B 20% override marginPct expected 20.00%, got ${b2bOverride20Eval.marginPct}`);

kv('QR Matrix (DRAFT/QUOTED/ACC/JOB/INV/PAID/B2B)', 'ALL 7 PASSED');
kv('Zero Dues -> Partial Invoice Due', `${zeroDues[0].balance} -> ${derivedAfterPartial}`);
kv('Clone ABC + 4% (Floor 25) -> Safe Counter', `${clone4Eval.trafficLight} (${clone4Eval.marginPct}%) -> ${cloneSafeEval.trafficLight} (${cloneSafeEval.marginPct}%)`);
kv('B2B 20% Margin Override', `${formatINR(b2bOverride20Eval.taxableTotal, 0)} (${b2bOverride20Eval.marginPct.toFixed(2)}%)`);

// ─── SCENARIO 9: Portal PublicQuote, Paise Split Payments, Upsell & Guards ───
hr('SCENARIO 9 — PublicQuote Safety, Paise Split Payments, Dropdowns & Invoice Guard');

const FORBIDDEN_PUBLIC_KEYS = new Set([
  'materialCost', 'labourCost', 'otherCost', 'lineCost', 'lineProfit',
  'profit', 'netProfit', 'marginPct', 'profitPctOnCost', 'minMarginPct',
  'minMarginFloorPct', 'floor', 'b2bMarginOverride20', 'totalCost',
  'maxSafeDiscountAmount', 'maxSafeDiscountPct',
]);

function scanNoForbiddenKeys(obj: unknown, path = 'root') {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => scanNoForbiddenKeys(item, `${path}[${idx}]`));
    return;
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    assert(!FORBIDDEN_PUBLIC_KEYS.has(k), `Forbidden key "${k}" found at ${path}.${k}`);
    scanNoForbiddenKeys(v, `${path}.${k}`);
  }
}

const pubB2b = toPublicQuote(b2bDeal, '2026-12-13T00:00:00.000Z');
scanNoForbiddenKeys(pubB2b);
assert(pubB2b.payment.showQr === false, 'PublicQuote B2B must have showQr=false');

const pubPaid = toPublicQuote(fullBalRes.deal, '2026-12-13T00:00:00.000Z');
scanNoForbiddenKeys(pubPaid);
assert(pubPaid.payment.showQr === false, 'PublicQuote PAID must have showQr=false');

// 3 split payments in paise summing exactly to 20,000.00
const invForSplit = { ...quotedDeal, status: 'INVOICED' as const, invoiceNumber: 'INV-SPLIT-1' };
const sp1 = recordDealPayment(invForSplit, 3333.33, 'advance');
assert(sp1.ok, 'Split 1 ok');
if (!sp1.ok) throw new Error(sp1.error);
const sp2 = recordDealPayment(sp1.deal, 3333.33, 'balance');
assert(sp2.ok, 'Split 2 ok');
if (!sp2.ok) throw new Error(sp2.error);
const sp3 = recordDealPayment(sp2.deal, 13333.34, 'balance');
assert(sp3.ok && sp3.deal.balanceDue === 0 && sp3.deal.status === 'PAID', '3 split payments must sum to 20,000.00 with 0 residue and PAID status');

// Upsell checks line-item SKUs only (includedItemsText mentioning AMF-01 does not count)
const dgWithMention: QuoteLineInput = { ...b2bLine, includedItemsText: 'Wiring ready for AMF-01' };
assert(getUpsellSuggestions([dgWithMention]).some((u) => u.missingSku === 'AMF-01'), 'Upsell must check line SKUs only, not includedItemsText');
const amfItem = findAnyCatalogItem('AMF-01')!;
const amfLine: QuoteLineInput = { id: 'amf-1', sku: 'AMF-01', qty: 1, materialCost: amfItem.materialCost, labourCost: 0, otherCost: 0, sellPrice: amfItem.sellPrice };
assert(getUpsellSuggestions([dgWithMention, amfLine]).length === 0, 'Upsell must disappear once AMF-01 line is added');

// Dropdown catalog counts
assert(getDropdownCatalogForMode('B2C_FAST').length === 5, 'B2C dropdown must have top 5 items');
assert(getDropdownCatalogForMode('B2B_PROJECT').map((c) => c.sku).join(',') === 'DG-125,DG-250,AMF-01,DG-RENT-125', 'B2B dropdown must have exact 4 items');

// Invoice PDF guard below INVOICED
let invoiceGuardThrew = false;
try {
  generateInvoicePdf({
    invoiceNumber: 'INV-BAD',
    status: 'JOB',
    customer: cust1,
    evaluation: b2cEval,
    advanceReceived: 0,
    variationTotal: 0,
    balanceDue: b2cEval.grandTotal,
  });
} catch {
  invoiceGuardThrew = true;
}
assert(invoiceGuardThrew, 'generateInvoicePdf must refuse status below INVOICED');

kv('PublicQuote deep scan + B2B/PAID', 'PASSED (0 forbidden keys)');
kv('3-split paise payments', '20,000.00 -> 0.00 PAID');
kv('Dropdowns (B2C 5 / B2B 4) & Invoice Guard', 'PASSED');

// ─── SCENARIO 8: Sanitizer SKU Whitelist & Zero Cost/Price in Gemini Prompt ───
hr('SCENARIO 8 — Sanitizer Rejects Unknown SKUs & Prompt Has No Costs/Prices');

const promptStr = buildGeminiPrompt('Quote 1 3kW solar', false);
assert(!promptStr.includes('materialCost') && !promptStr.includes('sellPrice'), 'Gemini prompt must not include cost/price keys');
assert(!promptStr.includes('178000') && !promptStr.includes('210000') && !promptStr.includes('1155000') && !promptStr.includes('1000000'), 'Gemini prompt must not leak catalog costs or sell prices');

const sanitizerTest = sanitizeGeminiResponse(
  {
    transcript: 'add fake item and 1 solar',
    detectedLanguage: 'en',
    detected_language: 'en-IN',
    confidence: 0.9,
    commands: [
      { type: 'add_item', sku: 'FAKE-SKU-999', qty: 1 },
      { type: 'add_item', sku: 'SOL-3KW-TK', qty: 1 },
    ],
  },
  { commands: [], detectedLanguage: 'en', confidence: 0.5 },
  'add fake item and 1 solar'
);
assert(sanitizerTest !== null, 'Sanitizer should return valid result for valid + invalid mix');
assert(sanitizerTest!.parsed.commands.length === 1 && sanitizerTest!.parsed.commands[0].sku === 'SOL-3KW-TK', 'Sanitizer must reject unknown SKU FAKE-SKU-999');
kv('Gemini prompt cost/price leak', 'NONE (verified)');
kv('Sanitizer unknown SKU rejection', 'PASSED (FAKE-SKU-999 dropped)');

console.log('\n' + '═'.repeat(64));
console.log('  ✓ All 8 scenarios + assertions passed. Demo values only — verify with CA.');
console.log('═'.repeat(64) + '\n');
