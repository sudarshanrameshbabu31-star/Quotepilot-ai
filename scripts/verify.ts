/**
 * scripts/verify.ts
 *
 * Deterministic engine verification for BolQuote AI (6 MVP SKUs, EN/TA/HI, 40%/60% terms).
 * Imports parser + margin engine directly — no server, no browser, no API key.
 *
 * Run with:  npx tsx scripts/verify.ts
 */

import { CATALOG, DEMO_COMPANY } from '../src/data/catalog';
import { matchCustomers, SEED_CUSTOMERS } from '../src/data/customers';
import { parseCommandsWithFallback } from '../src/lib/fallbackParser';
import { getStaleItemsInQuote } from '../src/lib/ledger';
import {
  evaluateQuote,
  formatINR,
  QuoteLineInput,
  round2,
} from '../src/lib/marginEngine';
import { computeBalanceDue, makeDeal } from '../src/lib/deal';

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
  upiUri: eval4.upiUri,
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

console.log('\n' + '═'.repeat(64));
console.log('  ✓ All 6 scenarios + A6 assertions passed. Demo values only — verify with CA.');
console.log('═'.repeat(64) + '\n');
