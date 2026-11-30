import { CATALOG } from '@/data/catalog';
import { SEED_CUSTOMERS } from '@/data/customers';
import { ParsedCommand, ParsedSpeechResult } from './marginEngine';

export interface AnalyzeContext {
  selectedCustomerId?: string;
  currentLineCount?: number;
  awaitingRateCheckSku?: string;
}

const TAMIL_HINTS = ['venum', 'kudunga', 'pannungo', 'evlo', 'evalo', 'anna', 'thambi', 'motham'];
const HINDI_HINTS = ['chahiye', 'kitna', 'bhejo', 'bhaiya', 'rupay', 'mila ke', 'alag', 'udhaar'];

export function detectSpokenLanguage(text: string): 'en' | 'ta' | 'hi' | 'mixed' {
  const hasTamil = /[\u0B80-\u0BFF]/.test(text);
  const hasHindi = /[\u0900-\u097F]/.test(text);
  if (hasTamil && hasHindi) return 'mixed';
  if (hasTamil) return /[a-zA-Z]/.test(text) ? 'mixed' : 'ta';
  if (hasHindi) return /[a-zA-Z]/.test(text) ? 'mixed' : 'hi';

  const lower = text.toLowerCase();
  const hasTaHint = TAMIL_HINTS.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower));
  const hasHiHint = HINDI_HINTS.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower));
  if (hasTaHint || hasHiHint) return 'mixed';
  return 'en';
}

function extractCustomerQuery(text: string): string | undefined {
  // Check explicit "Quote for <Name...>" up to colon/comma
  const quoteForMatch = text.match(/quote\s+(?:for|to)\s+([^:,\n]+)/i);
  if (quoteForMatch?.[1]) {
    return quoteForMatch[1].trim();
  }

  // Check if any known area or customer name appears directly
  const lower = text.toLowerCase();
  for (const c of SEED_CUSTOMERS) {
    if (lower.includes(`${c.name.toLowerCase()} ${c.area.toLowerCase()}`)) {
      return `${c.name} ${c.area}`;
    }
  }
  for (const c of SEED_CUSTOMERS) {
    if (lower.includes(c.area.toLowerCase().split('/')[0])) {
      return c.area.split('/')[0];
    }
  }
  for (const c of SEED_CUSTOMERS) {
    const firstWord = c.name.toLowerCase().split(' ')[0];
    if (new RegExp(`\\b${firstWord}\\b`, 'i').test(lower)) {
      return c.name;
    }
  }
  return undefined;
}

function parseNumber(raw: string): number {
  return Number(raw.replace(/,/g, ''));
}

/**
 * Deterministic multi-command parser for BolQuote AI.
 * Turns spoken/typed instructions into structured commands without inventing prices.
 */
export function parseCommandsWithFallback(
  transcript: string,
  context?: AnalyzeContext
): ParsedSpeechResult {
  const clean = transcript.trim();
  const detectedLanguage = detectSpokenLanguage(clean);

  if (!clean) {
    return { commands: [], detectedLanguage, confidence: 0.4 };
  }

  const lower = clean.toLowerCase();
  const commands: ParsedCommand[] = [];

  // 1. Undo
  if (/^\s*(?:undo|revert|cancel last)\s*$/i.test(clean) || /\bundo\b/i.test(lower)) {
    commands.push({ type: 'undo' });
    return { commands, detectedLanguage, confidence: 0.95 };
  }

  // 2. Who owes
  if (/\b(?:who\s+owes|udhaar\s+list|pending\s+udhaar|receivables|baaki)\b/i.test(lower)) {
    commands.push({ type: 'who_owes' });
    return { commands, detectedLanguage, confidence: 0.92 };
  }

  // 3. Rate update ("same", "increased to 1900", "up 5%", "reduced by 50")
  if (
    /^\s*same\s*$/i.test(clean) ||
    /\b(?:rate\s+same|same\s+rate|increased\s+to|up\s+\d|reduced\s+by|decreased\s+by|down\s+\d)\b/i.test(
      lower
    )
  ) {
    if (/\bsame\b/i.test(lower)) {
      commands.push({
        type: 'rate_update',
        sku: context?.awaitingRateCheckSku,
        rateDirection: 'same',
      });
    } else if (/\b(?:up|increased)\b/i.test(lower)) {
      const pctMatch = clean.match(/(\d+(?:\.\d+)?)\s*%/);
      const amtMatch = clean.match(/(?:to|by)?\s*(?:rs\.?|₹)?\s*([0-9][0-9,]{1,7})/i);
      commands.push({
        type: 'rate_update',
        sku: context?.awaitingRateCheckSku,
        rateDirection: 'up',
        percent: pctMatch ? parseFloat(pctMatch[1]) : undefined,
        amount: !pctMatch && amtMatch ? parseNumber(amtMatch[1]) : undefined,
      });
    } else if (/\b(?:reduced|decreased|down)\b/i.test(lower)) {
      const pctMatch = clean.match(/(\d+(?:\.\d+)?)\s*%/);
      const amtMatch = clean.match(/(?:by|to)?\s*(?:rs\.?|₹)?\s*([0-9][0-9,]{1,7})/i);
      commands.push({
        type: 'rate_update',
        sku: context?.awaitingRateCheckSku,
        rateDirection: 'down',
        percent: pctMatch ? parseFloat(pctMatch[1]) : undefined,
        amount: !pctMatch && amtMatch ? parseNumber(amtMatch[1]) : undefined,
      });
    }
    if (commands.length > 0) {
      return { commands, detectedLanguage, confidence: 0.9 };
    }
  }

  // 4. Customer / create_quote
  const customerQuery = extractCustomerQuery(clean);
  if (/\bquote\s+(?:for|to)\b/i.test(lower) || /\bnew\s+quote\b/i.test(lower)) {
    commands.push({
      type: 'create_quote',
      customerQuery,
    });
  }

  // 5. Missing price guard ("as per market", "market rate", "tbd")
  if (/\b(?:as\s+per\s+market|market\s+rate|material\s+tbd)\b/i.test(lower)) {
    commands.push({
      type: 'set_cost',
      costField: 'material',
      missingPricePrompt: 'Tell me the material rate per point',
    });
  }

  // 6. Template ("3BHK wiring full")
  const has3bhkTemplate = /\b3\s*bhk\s+wiring(?:\s+full)?\b/i.test(lower);
  if (has3bhkTemplate) {
    commands.push({
      type: 'add_template',
      templateName: '3bhk_wiring_full',
    });
  }

  // 7. Remove item / Change qty
  const removeRowMatch = clean.match(/\b(?:remove|delete)\s+row\s+(\d+)\b/i);
  if (removeRowMatch) {
    commands.push({ type: 'remove_item', rowIndex: parseInt(removeRowMatch[1], 10) });
  }
  const changeQtyMatch = clean.match(
    /\b(?:change|set)\s+(?:row\s+(\d+)\s+)?qty\s+(?:to\s+)?(\d+)\b/i
  );
  if (changeQtyMatch) {
    commands.push({
      type: 'change_qty',
      rowIndex: changeQtyMatch[1] ? parseInt(changeQtyMatch[1], 10) : 1,
      qty: parseInt(changeQtyMatch[2], 10),
    });
  }

  // 8. Extract catalog items (longest alias first)
  const aliasPairs: { alias: string; sku: string }[] = [];
  for (const item of CATALOG) {
    for (const alias of item.aliases) {
      aliasPairs.push({ alias: alias.toLowerCase(), sku: item.sku });
    }
    aliasPairs.push({ alias: item.sku.toLowerCase(), sku: item.sku });
  }
  aliasPairs.sort((a, b) => b.alias.length - a.alias.length);

  const matchedSkus = new Set<string>();
  const usedSpans: { start: number; end: number }[] = [];

  for (const { alias, sku } of aliasPairs) {
    if (matchedSkus.has(sku)) continue;
    // If 3BHK template already adds EL-WIRE-25 & EL-WIRE-40, don't double-add them
    if (has3bhkTemplate && (sku === 'EL-WIRE-25' || sku === 'EL-WIRE-40')) continue;

    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'gi');
    const m = re.exec(lower);
    if (!m) continue;

    const start = m.index;
    const end = start + m[0].length;
    if (usedSpans.some((s) => !(end <= s.start || start >= s.end))) continue;
    usedSpans.push({ start, end });
    matchedSkus.add(sku);

    const prefix = clean.slice(Math.max(0, start - 18), start + 1);
    const qtyMatch = prefix.match(/(?:^|[^\d.])(\d{1,4})\s*$/);
    const qty = qtyMatch ? Math.max(1, parseInt(qtyMatch[1], 10)) : 1;

    commands.push({
      type: 'add_item',
      sku,
      qty,
    });
  }

  // 9. Explicit row cost edit: "row 2 material 1850" or "row 1 labour 200"
  const rowCostMatch = clean.match(
    /\brow\s+(\d+)\s+(material|labour|labor|travel|other)(?:\s+cost)?\s+(?:to\s+)?(?:rs\.?|₹)?\s*([0-9][0-9,]*)/i
  );
  if (rowCostMatch) {
    const fieldRaw = rowCostMatch[2].toLowerCase();
    const costField =
      fieldRaw === 'labor' ? 'labour' : (fieldRaw as 'material' | 'labour' | 'travel' | 'other');
    commands.push({
      type: 'set_cost',
      rowIndex: parseInt(rowCostMatch[1], 10),
      costField,
      amount: parseNumber(rowCostMatch[3]),
    });
  }

  // 10. Per-point / general labour cost: "labour 180 per point"
  const labourRateMatch = clean.match(
    /\b(?:labour|labor)\s+(?:at\s+)?(?:rs\.?|₹)?\s*([0-9][0-9,]*)(?:\s*per\s*point)?/i
  );
  if (labourRateMatch && !rowCostMatch) {
    commands.push({
      type: 'set_cost',
      costField: 'labour',
      amount: parseNumber(labourRateMatch[1]),
    });
  }

  // 11. Add expense / travel: "add travel 600"
  const travelMatch = clean.match(
    /\b(?:add\s+)?(?:travel|expense|transport|site\s+expense)\s+(?:rs\.?|₹)?\s*([0-9][0-9,]*)/i
  );
  if (travelMatch) {
    commands.push({
      type: 'add_expense',
      costField: 'travel',
      amount: parseNumber(travelMatch[1]),
    });
  }

  // 12. Markup: "add 15% margin" / "15% markup"
  const markupMatch = clean.match(
    /(?:add\s+)?(\d+(?:\.\d+)?)\s*%\s*(?:margin|markup|profit)\b/i
  );
  if (markupMatch) {
    commands.push({
      type: 'set_markup',
      percent: parseFloat(markupMatch[1]),
    });
  }

  // 13. GST extra / GST included
  if (/\b(?:gst\s+extra|plus\s+gst|\+\s*gst|excluding\s+gst)\b/i.test(lower)) {
    commands.push({ type: 'gst_extra' });
  } else if (/\b(?:all[\s-]*in|gst\s+included|including\s+gst|inclusive)\b/i.test(lower)) {
    commands.push({ type: 'gst_included' });
  }

  // 14. set_final_price vs check_margin
  const finalPriceMatch = clean.match(
    /\b(?:set\s+final\s+price|final\s+price|close\s+deal\s+at)\s+(?:to\s+|at\s+)?(?:rs\.?|₹)?\s*([0-9][0-9,]{2,9})/i
  );
  if (finalPriceMatch) {
    commands.push({
      type: 'set_final_price',
      amount: parseNumber(finalPriceMatch[1]),
    });
  } else {
    const checkMarginMatch = clean.match(
      /(?:check\s+(?:my\s+)?margin\s+(?:at\s+)?|customer\s+wants\s+|offer\s+(?:is\s+)?)(?:rs\.?|₹)?\s*([0-9][0-9,]{2,9})/i
    );
    if (checkMarginMatch) {
      commands.push({
        type: 'check_margin',
        amount: parseNumber(checkMarginMatch[1]),
      });
    } else if (/\bcheck\s+(?:my\s+)?margin\b/i.test(lower)) {
      commands.push({ type: 'check_margin' });
    }
  }

  return {
    commands,
    detectedLanguage,
    confidence: commands.length > 0 ? 0.88 : 0.45,
  };
}
