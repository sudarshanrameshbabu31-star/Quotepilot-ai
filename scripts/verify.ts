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
const eval2 = evaluateQuote({ lines: lines2, customer: cust2 });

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
const eval4 = evaluateQuote({ lines: lines3, customer: cust3, finalTotal: lockedTotal });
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

console.log('\n' + '═'.repeat(64));
console.log('  ✓ All 4 scenarios completed. Demo values only — verify with CA.');
console.log('═'.repeat(64) + '\n');
