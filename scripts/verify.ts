/**
 * scripts/verify.ts
 *
 * Deterministic engine verification for BolQuote AI Step 2.
 * Imports parser + margin engine directly — no server, no browser, no API key.
 *
 * Run with:  npx tsx scripts/verify.ts
 *
 * Every number printed here is computed by the engine — none are invented.
 */

// ─── Path alias shim (tsx resolves @/ as src/) ───────────────────────────────
// tsx with tsconfig paths handles @/ automatically.

import { CATALOG } from '../src/data/catalog';
import { SEED_CUSTOMERS } from '../src/data/customers';
import { parseCommandsWithFallback } from '../src/lib/fallbackParser';
import {
  evaluateQuote,
  formatINR,
  QuoteLineInput,
  round2,
} from '../src/lib/marginEngine';
import {
  computeBalanceDue,
  makeDeal,
} from '../src/lib/deal';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function hr(label: string) {
  console.log('\n' + '─'.repeat(60));
  console.log(`  ${label}`);
  console.log('─'.repeat(60));
}

function kv(label: string, value: string | number) {
  const v = typeof value === 'number' ? (Number.isInteger(value) ? String(value) : value.toFixed(2)) : value;
  console.log(`  ${label.padEnd(32)} ${v}`);
}

function findItem(sku: string) {
  return CATALOG.find((c) => c.sku === sku)!;
}

function findCustomer(id: string) {
  return SEED_CUSTOMERS.find((c) => c.id === id)!;
}

// ─── SCENARIO 1: Electrical 3BHK ─────────────────────────────────────────────
hr('SCENARIO 1 — Electrical 3BHK Wiring (Surya · Avadi)');

const speech1 =
  'Quote for Surya Avadi: 3BHK wiring full, 2.5 mm for lights, 4 mm for AC, labour 180 per point, add 15% margin, GST extra';

const parsed1 = parseCommandsWithFallback(speech1);
console.log(`\n  Input: "${speech1}"`);
console.log(`  Detected language: ${parsed1.detectedLanguage}`);
console.log(`  Commands parsed: ${parsed1.commands.length}`);
parsed1.commands.forEach((c, i) =>
  console.log(`    [${i + 1}] ${c.type}${c.sku ? ' ' + c.sku : ''}${c.qty ? ' qty=' + c.qty : ''}${c.percent !== undefined ? ' pct=' + c.percent : ''}${c.costField ? ' field=' + c.costField + ' amt=' + c.amount : ''}`)
);

// Build 3BHK template lines
const THREE_BHK: { sku: string; qty: number }[] = [
  { sku: 'EL-WIRE-25', qty: 18 },
  { sku: 'EL-WIRE-40', qty: 4 },
  { sku: 'EL-DB-BOX', qty: 1 },
  { sku: 'EL-MCB-1P', qty: 8 },
  { sku: 'EL-SW-MOD', qty: 22 },
];

const MARKUP_15 = 0.15;

const lines1: QuoteLineInput[] = THREE_BHK.map((t) => {
  const item = findItem(t.sku);
  const labourCost = item.unit === 'point' ? 180 : item.labourCost; // override labour to 180/point
  const unitCost = item.materialCost + labourCost;
  return {
    id: `s1-${item.sku}`,
    sku: item.sku,
    name: item.name,
    qty: t.qty,
    unit: item.unit,
    materialCost: item.materialCost,
    labourCost,
    otherCost: 0,
    sellPrice: round2(unitCost * (1 + MARKUP_15)),
    isTypicalTemplate: true,
  };
});

const cust1 = findCustomer('cust-surya-avadi');
const eval1 = evaluateQuote({ lines: lines1, customer: cust1 });

console.log('\n  Quote lines (after 15% markup, labour ₹180/point):');
eval1.lines.forEach((l) =>
  console.log(`    ${l.name.padEnd(36)} ×${l.qty} ${l.unit.padEnd(6)} sell=${l.sellPrice.toFixed(0).padStart(5)} taxable=${l.lineTaxable.toFixed(2).padStart(10)} gst=${l.lineGst.toFixed(2).padStart(8)} total=${l.lineTotal.toFixed(2).padStart(10)}`)
);

console.log('');
kv('GST rule', eval1.gstRuleBadge);
kv('Taxable total', eval1.taxableTotal.toFixed(2));
kv('CGST', eval1.cgst.toFixed(2));
kv('SGST', eval1.sgst.toFixed(2));
kv('Grand Total (incl. GST)', eval1.grandTotal.toFixed(2));
kv('Total cost', eval1.totalCost.toFixed(2));
kv('Profit (₹)', eval1.profit.toFixed(2));
kv('Profit % on cost', (eval1.profitPctOnCost * 100).toFixed(1) + '%');
kv('Margin floor', eval1.floor.toFixed(2));
kv('Traffic light', eval1.trafficLight);
kv('30% Advance', eval1.advance30.toFixed(2));
kv('Counter-offer pre-GST', formatINR(eval1.counterOfferPreGst, 0));
kv('Counter-offer with GST', formatINR(eval1.counterOfferWithGst, 0));

// ─── SCENARIO 2: 5kW Turnkey Solar + check_margin 260000 all-in ──────────────
hr('SCENARIO 2 — Solar 5kW EPC + margin check ₹2,60,000 all-in (Surya · Tambaram)');

const speech2 =
  'Quote for Surya Tambaram: 1 5kW turnkey solar system, check margin at 260000 all in';
const parsed2 = parseCommandsWithFallback(speech2);
console.log(`\n  Input: "${speech2}"`);
console.log(`  Commands: ${parsed2.commands.map((c) => c.type + (c.sku ? '/' + c.sku : '') + (c.amount !== undefined ? ' amt=' + c.amount : '')).join(', ')}`);

const sol5kw = findItem('SOL-5KW-EPC');
const cust2 = findCustomer('cust-surya-tambaram');
const lines2: QuoteLineInput[] = [
  {
    id: 's2-sol5kw',
    sku: sol5kw.sku,
    name: sol5kw.name,
    qty: 1,
    unit: sol5kw.unit,
    materialCost: sol5kw.materialCost,
    labourCost: sol5kw.labourCost,
    otherCost: 0,
    sellPrice: sol5kw.sellPrice,
  },
];

const eval2 = evaluateQuote({
  lines: lines2,
  customer: cust2,
  advisoryOffer: { amount: 260000, includesGst: true },
});

console.log('');
kv('SKU', sol5kw.sku);
kv('solarTurnkey', 'true (70% @5% + 30% @18% = 8.9% eff.)');
kv('Material cost', formatINR(sol5kw.materialCost, 0));
kv('Labour cost', formatINR(sol5kw.labourCost, 0));
kv('Catalog sell price', formatINR(sol5kw.sellPrice, 0));
kv('GST rule', eval2.gstRuleBadge);

if (eval2.lines[0]?.solarSplit) {
  const sp = eval2.lines[0].solarSplit!;
  kv('  Goods 70% taxable', sp.goodsTaxable.toFixed(2));
  kv('  Goods GST @5%', sp.goodsGst5.toFixed(2));
  kv('  Service 30% taxable', sp.serviceTaxable.toFixed(2));
  kv('  Service GST @18%', sp.serviceGst18.toFixed(2));
}

kv('Taxable total (catalog price)', eval2.taxableTotal.toFixed(2));
kv('Total GST', eval2.totalGst.toFixed(2));
kv('Grand total (catalog price)', eval2.grandTotal.toFixed(2));
kv('30% advance', eval2.advance30.toFixed(2));
kv('Total cost', eval2.totalCost.toFixed(2));
kv('Profit (catalog)', formatINR(eval2.profit, 0));
kv('Traffic light (catalog)', eval2.trafficLight);

console.log('\n  Margin check at ₹2,60,000 all-in:');
if (eval2.marginCheckAdvisory) {
  kv('  Net taxable at 2,60,000', eval2.marginCheckAdvisory.netTaxable.toFixed(2));
  kv('  Profit at 2,60,000', formatINR(eval2.marginCheckAdvisory.profit, 0));
  kv('  Markup% at 2,60,000', (eval2.marginCheckAdvisory.markupPct * 100).toFixed(1) + '%');
  kv('  Advisory light', eval2.marginCheckAdvisory.light);
  console.log(`\n  Advisory message:\n  → ${eval2.marginCheckAdvisory.message}`);
}

// ─── SCENARIO 3: B2B Battery + IGST + check_margin 420000 all-in ─────────────
hr('SCENARIO 3 — B2B Factory Battery (Kaveri Auto Parts · Karnataka → IGST)');

const speech3 =
  'Quote for Kaveri Auto Parts: 10 industrial lithium battery packs and 1 battery rack installation, customer wants 420000 all in, check my margin';
const parsed3 = parseCommandsWithFallback(speech3);
console.log(`\n  Input: "${speech3}"`);
console.log(`  Commands: ${parsed3.commands.map((c) => c.type + (c.sku ? '/' + c.sku : '') + (c.qty !== undefined ? ' qty=' + c.qty : '') + (c.amount !== undefined ? ' amt=' + c.amount : '')).join(', ')}`);

const bat48 = findItem('B2B-BAT-48');
const rackCm = findItem('B2B-RACK-CM');
const cust3 = findCustomer('cust-kaveri');
const lines3: QuoteLineInput[] = [
  {
    id: 's3-bat',
    sku: bat48.sku,
    name: bat48.name,
    qty: 10,
    unit: bat48.unit,
    materialCost: bat48.materialCost,
    labourCost: bat48.labourCost,
    otherCost: 0,
    sellPrice: bat48.sellPrice,
  },
  {
    id: 's3-rack',
    sku: rackCm.sku,
    name: rackCm.name,
    qty: 1,
    unit: rackCm.unit,
    materialCost: rackCm.materialCost,
    labourCost: rackCm.labourCost,
    otherCost: 0,
    sellPrice: rackCm.sellPrice,
  },
];

const eval3 = evaluateQuote({
  lines: lines3,
  customer: cust3,
  advisoryOffer: { amount: 420000, includesGst: true },
});

console.log('');
kv('GST rule', eval3.gstRuleBadge);
kv('Customer GSTIN', cust3.gstin ?? '—');
kv('10× B2B-BAT-48 sell', formatINR(bat48.sellPrice * 10, 0));
kv('1× B2B-RACK-CM sell', formatINR(rackCm.sellPrice, 0));
kv('Taxable total', eval3.taxableTotal.toFixed(2));
kv('IGST (18%)', eval3.igst.toFixed(2));
kv('Grand total (catalog)', eval3.grandTotal.toFixed(2));
kv('Total cost', eval3.totalCost.toFixed(2));
kv('Profit (catalog)', formatINR(eval3.profit, 0));
kv('Profit % on cost', (eval3.profitPctOnCost * 100).toFixed(1) + '%');
kv('Traffic light (catalog)', eval3.trafficLight);
kv('30% advance', eval3.advance30.toFixed(2));

console.log('\n  Margin check at ₹4,20,000 all-in:');
if (eval3.marginCheckAdvisory) {
  kv('  Net taxable at 4,20,000', eval3.marginCheckAdvisory.netTaxable.toFixed(2));
  kv('  Profit at 4,20,000', formatINR(eval3.marginCheckAdvisory.profit, 0));
  kv('  Markup% at 4,20,000', (eval3.marginCheckAdvisory.markupPct * 100).toFixed(1) + '%');
  kv('  Advisory light', eval3.marginCheckAdvisory.light);
  console.log(`\n  Advisory message:\n  → ${eval3.marginCheckAdvisory.message}`);
}

// ─── SCENARIO 4: set_final_price → 30% advance → variation → invoice balance ─
hr('SCENARIO 4 — set_final_price → advance → variation → invoice balance (Kaveri)');

// Owner sets final deal price 4,00,000 all-in
const FINAL_PRICE = 400000;
const eval4 = evaluateQuote({
  lines: lines3,
  customer: cust3,
  finalTotal: FINAL_PRICE,
});

console.log('\n  set_final_price = ₹4,00,000 (proportional discount applied):');
kv('  Scaled taxable total', eval4.taxableTotal.toFixed(2));
kv('  IGST on scaled', eval4.igst.toFixed(2));
kv('  Grand total (locked)', eval4.grandTotal.toFixed(2));
kv('  Round-off', eval4.roundOff.toFixed(2));
kv('  Profit at 4,00,000', formatINR(eval4.profit, 0));
kv('  Margin traffic light', eval4.trafficLight);

const advance30_s4 = eval4.advance30;
kv('  30% advance', advance30_s4.toFixed(2));

// Build a deal record
const dealKaveri = makeDeal({
  customer: cust3,
  quoteNumber: 'BQ-201',
  status: 'INVOICED',
  lines: lines3,
  evaluatedLines: eval4.lines,
  grandTotal: eval4.grandTotal,
  advance30: advance30_s4,
  taxableTotal: eval4.taxableTotal,
  cgst: eval4.cgst,
  sgst: eval4.sgst,
  igst: eval4.igst,
  totalGst: eval4.totalGst,
  isIntraState: eval4.isIntraState,
  upiUri: eval4.upiUri,
  finalTotal: FINAL_PRICE,
});

// Record advance payment of ₹1,20,000
const recordedAdvance = 120000;
dealKaveri.advanceReceived = recordedAdvance;

// Add variation: 1 extra MCB (EL-MCB-1P at catalog sell price)
const mcb = findItem('EL-MCB-1P');
const varAmount = round2(mcb.sellPrice * 1.18); // incl. GST
dealKaveri.variations = [
  {
    id: 'var-1',
    description: `Add 1× MCB (${mcb.sku}) incl. GST`,
    amount: varAmount,
    createdAt: new Date().toISOString(),
  },
];
dealKaveri.variationTotal = varAmount;

const balanceDue = computeBalanceDue(dealKaveri);

console.log('\n  Invoice balance calculation:');
kv('  Grand total (locked)', formatINR(dealKaveri.grandTotal, 0));
kv('  Variation (1× MCB incl. GST)', formatINR(varAmount, 2));
kv('  Advance received', formatINR(recordedAdvance, 0));
kv('  Balance due', formatINR(balanceDue, 2));
kv('  Deal status after payment', balanceDue <= 0 ? 'PAID' : 'INVOICED');

console.log('\n' + '═'.repeat(60));
console.log('  ✓ All 4 scenarios completed. Numbers above are engine-computed.');
console.log('  Demo values only — verify GST/HSN with your CA.');
console.log('═'.repeat(60) + '\n');
