import { ALL_CATALOG_ITEMS } from '@/data/catalog';
import { ALL_CUSTOMERS } from '@/data/customers';
import { ParsedCommand, ParsedSpeechResult } from './marginEngine';

export interface AnalyzeContext {
  selectedCustomerId?: string;
  currentLineCount?: number;
  awaitingRateCheckSku?: string;
}

const TAMIL_HINTS = [
  'venum',
  'kudunga',
  'kodunga',
  'pannungo',
  'pannunga',
  'evlo',
  'evalo',
  'evvalavu',
  'anna',
  'thambi',
  'motham',
  'podunga',
  'sollunga',
  'parunga',
  'irukku',
  'sari',
  'seri',
  'vanakkam',
  'matrum',
  'rendu',
  'moonu',
  'naalu',
  'anju',
];
const HINDI_HINTS = [
  'chahiye',
  'kitna',
  'kitne',
  'bhejo',
  'bhaiya',
  'rupay',
  'rupaye',
  'mila ke',
  'alag',
  'udhaar',
  'banao',
  'batao',
  'karo',
  'dekho',
  'haan',
  'theek',
  'namaste',
  'paisa',
  'paise',
  'lagao',
  'kardo',
];

export function detectSpokenLanguage(text: string): 'en' | 'ta' | 'hi' | 'mixed' {
  const trimmed = text.trim();
  if (!trimmed) return 'en';

  const tamilCount = (trimmed.match(/[\u0B80-\u0BFF]/g) ?? []).length;
  const hindiCount = (trimmed.match(/[\u0900-\u097F]/g) ?? []).length;
  const latinCount = (trimmed.match(/[a-zA-Z]/g) ?? []).length;

  if (tamilCount > 0 && hindiCount > 0) return 'mixed';

  if (tamilCount > 0) {
    const total = tamilCount + latinCount;
    return total > 0 && latinCount / total >= 0.35 ? 'mixed' : 'ta';
  }

  if (hindiCount > 0) {
    const total = hindiCount + latinCount;
    return total > 0 && latinCount / total >= 0.35 ? 'mixed' : 'hi';
  }

  const lower = trimmed.toLowerCase();
  const taMatches = TAMIL_HINTS.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower)).length;
  const hiMatches = HINDI_HINTS.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower)).length;

  if (taMatches > 0 && hiMatches > 0) return 'mixed';
  const wordCount = lower.split(/\s+/).filter(Boolean).length || 1;
  if (taMatches > 0) {
    return taMatches >= 2 || taMatches / wordCount >= 0.35 ? 'ta' : 'mixed';
  }
  if (hiMatches > 0) {
    return hiMatches >= 2 || hiMatches / wordCount >= 0.35 ? 'hi' : 'mixed';
  }
  return 'en';
}

const WORD_NUMS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // Tanglish & Hinglish small numbers
  oru: 1, onnu: 1, ek: 1,
  rendu: 2, do: 2,
  moonu: 3, teen: 3,
  naalu: 4, nalu: 4, chaar: 4, char: 4,
  anju: 5, ainthu: 5, paanch: 5, panch: 5,
  aaru: 6, chhe: 6,
  ezhu: 7, saat: 7,
  ettu: 8, aath: 8,
  ombathu: 9, nau: 9,
  pathu: 10, das: 10,
};

function parseSimpleWordNum(phrase: string): number | null {
  const tokens = phrase.trim().toLowerCase().split(/[\s-]+/).filter(Boolean);
  if (tokens.length === 0 || tokens.length > 2) return null;
  let total = 0;
  for (const t of tokens) {
    if (WORD_NUMS[t] === undefined) return null;
    total += WORD_NUMS[t];
  }
  return total;
}

const WORD_ALT = Object.keys(WORD_NUMS).join('|');
const ONE_OR_TWO_WORDS = `(?:${WORD_ALT})(?:[\\s-]+(?:${WORD_ALT}))?`;
const COMPOUND_LAKH_RE = new RegExp(
  `\\b(${ONE_OR_TWO_WORDS})\\s+(?:lakhs?|lacs?)\\s+(${ONE_OR_TWO_WORDS})\\s+(?:thousands?|ayiram|aayiram)\\b`,
  'gi'
);
const WORD_UNIT_RE = new RegExp(
  `\\b(${ONE_OR_TWO_WORDS})\\s+(lakhs?|lacs?|thousands?|ayiram|aayiram|hundreds?)\\b`,
  'gi'
);

/**
 * Normalizes Indian number expressions ("2.6 lakh", "two lakh sixty thousand",
 * "2.6L", "1.5k", "50 thousand", "5 ayiram", Tamil "ஆயிரம்"/"லட்சம்", Hindi "लाख"/"हज़ार")
 * into plain integers. Preserves "5kW" / "3kW" (does not expand k before W).
 */
export function normalizeIndianNumbers(text: string): string {
  let out = text;

  out = out.replace(COMPOUND_LAKH_RE, (full, lPart, tPart) => {
    const lVal = parseSimpleWordNum(lPart);
    const tVal = parseSimpleWordNum(tPart);
    if (lVal !== null && tVal !== null) {
      return String(Math.round(lVal * 100000 + tVal * 1000));
    }
    return full;
  });

  out = out.replace(WORD_UNIT_RE, (full, wPart, unit) => {
    const val = parseSimpleWordNum(wPart);
    if (val === null) return full;
    const u = unit.toLowerCase();
    const mult = u.startsWith('hundred')
      ? 100
      : u.startsWith('thousand') || u.includes('ayiram')
      ? 1000
      : 100000;
    return String(Math.round(val * mult));
  });

  // Digit + Tamil ayiram / ஆயிரம் / हजार
  out = out.replace(
    /(\d+(?:\.\d+)?)\s*(?:ayiram|aayiram|ஆயிரம்)/gi,
    (_, num) => String(Math.round(parseFloat(num) * 1000))
  );

  out = out.replace(
    /(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?|லட்சம்|लाख|L(?![a-zA-Z0-9]))/gi,
    (_, num) => String(Math.round(parseFloat(num) * 100000))
  );

  out = out.replace(
    /(\d+(?:\.\d+)?)\s*(?:thousands?|हज़ार|हजार|k(?![a-zA-Z0-9]))/gi,
    (_, num) => String(Math.round(parseFloat(num) * 1000))
  );

  return out;
}

function extractCustomerQuery(text: string): string | undefined {
  const quoteForMatch = text.match(/quote\s+(?:for|to)\s+([^:,\n]+)/i);
  if (quoteForMatch?.[1]) {
    return quoteForMatch[1].trim();
  }

  const lower = text.toLowerCase();
  for (const c of ALL_CUSTOMERS) {
    for (const alias of c.aliases ?? []) {
      if (lower.includes(alias.toLowerCase())) {
        return alias;
      }
    }
  }
  for (const c of ALL_CUSTOMERS) {
    if (lower.includes(c.name.toLowerCase())) {
      return c.name;
    }
  }
  return undefined;
}

function parseNumber(raw: string): number {
  return Number(raw.replace(/,/g, ''));
}

/**
 * Deterministic multi-command parser for BolQuote AI (6 MVP SKUs, EN/TA/HI).
 * Turns spoken/typed instructions into structured commands without inventing prices.
 */
export function parseCommandsWithFallback(
  transcript: string,
  context?: AnalyzeContext
): ParsedSpeechResult {
  const clean = normalizeIndianNumbers(transcript.trim());
  const detectedLanguage = detectSpokenLanguage(clean);
  const detected_language =
    detectedLanguage === 'ta'
      ? 'ta-IN'
      : detectedLanguage === 'hi'
      ? 'hi-IN'
      : 'en-IN';

  if (!clean) {
    return { commands: [], detectedLanguage, detected_language, confidence: 0.4 };
  }

  const lower = clean.toLowerCase();
  const commands: ParsedCommand[] = [];

  // 1. Undo
  if (/^\s*(?:undo|revert|cancel last)\s*$/i.test(clean) || /\bundo\b/i.test(lower)) {
    commands.push({ type: 'undo' });
    return { commands, detectedLanguage, detected_language, confidence: 0.95 };
  }

  // 1b. Switch Quote Mode (B2C / B2B)
  if (/\b(?:switch\s+to\s+b2b|b2b\s+mode|b2b\s+project|heavy\s+mode)\b/i.test(lower)) {
    commands.push({ type: 'quote_mode', quoteMode: 'B2B_PROJECT' });
    return { commands, detectedLanguage, detected_language, confidence: 0.94 };
  }
  if (/\b(?:switch\s+to\s+b2c|b2c\s+mode|retail\s+mode|fast\s+mode)\b/i.test(lower)) {
    commands.push({ type: 'quote_mode', quoteMode: 'B2C_FAST' });
    return { commands, detectedLanguage, detected_language, confidence: 0.94 };
  }

  // 1c. Deal lifecycle voice commands: accept, mark job, create invoice, record payment
  if (/\b(?:accept\s+quote|customer\s+accepted|mark\s+accepted)\b/i.test(lower)) {
    commands.push({ type: 'accept_quote' });
    return { commands, detectedLanguage, detected_language, confidence: 0.92 };
  }
  if (/\b(?:mark\s+(?:as\s+)?job|move\s+to\s+job|start\s+job)\b/i.test(lower)) {
    commands.push({ type: 'mark_job' });
    return { commands, detectedLanguage, detected_language, confidence: 0.92 };
  }
  if (/\b(?:create|generate|make)\s+invoice\b/i.test(lower)) {
    commands.push({ type: 'create_invoice' });
    return { commands, detectedLanguage, detected_language, confidence: 0.94 };
  }
  const recPayMatch = clean.match(
    /(?:record\s+payment|advance\s+received|payment\s+received|record|received|paid)\s+(?:rs\.?|₹)?\s*([0-9][0-9,]{1,9})(?:\s+(?:from|for)\s+([a-zA-Z\s]{2,30}))?/i
  );
  if (
    recPayMatch &&
    (/\brecord\b/i.test(lower) || /\badvance\b/i.test(lower) || /\bpayment\b/i.test(lower) || /\bpaid\b/i.test(lower)) &&
    !/\bdiscount\b/i.test(lower)
  ) {
    const amt = parseNumber(recPayMatch[1]);
    if (Number.isFinite(amt) && amt > 0) {
      commands.push({
        type: 'record_payment',
        amount: amt,
        customerQuery: recPayMatch[2]?.trim(),
      });
      return { commands, detectedLanguage, detected_language, confidence: 0.92 };
    }
  }

  // 1d. Add customer voice command: "add customer Meena Avadi 9876543210"
  const addCustMatch = clean.match(
    /\b(?:add|new|create)\s+customer\s+(.+)/i
  );
  if (addCustMatch?.[1]) {
    const rest = addCustMatch[1].trim();
    const phoneMatch = rest.match(/\b(\d{10})\b/);
    const gstinMatch = rest.match(/\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z])\b/i);
    const cleanedWords = rest
      .replace(phoneMatch?.[0] ?? '', '')
      .replace(gstinMatch?.[0] ?? '', '')
      .replace(/\bfrom\b/i, ' ')
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean);
    const customerName = cleanedWords[0];
    const customerArea = cleanedWords.slice(1).join(' ') || 'Chennai';
    if (customerName) {
      commands.push({
        type: 'add_customer',
        customerName,
        customerArea,
        customerPhone: phoneMatch?.[1],
        customerGstin: gstinMatch?.[1]?.toUpperCase(),
      });
      return { commands, detectedLanguage, detected_language, confidence: 0.9 };
    }
  }

  // 2. Who owes / Customer dues
  if (
    /\b(?:who\s+owes|customer\s+dues|pending\s+dues|udhaar\s+list|pending\s+udhaar|receivables|baaki)\b/i.test(
      lower
    )
  ) {
    commands.push({ type: 'who_owes' });
    return { commands, detectedLanguage, detected_language, confidence: 0.92 };
  }

  // 3. Rate update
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

  // 4. Clone quote vs Customer / create_quote (EN + Tamil கொட்டேஷன் + Hindi कोटेशन)
  const customerQuery = extractCustomerQuery(clean);
  const isCloneQuote = /\bclone\b/i.test(lower);

  if (isCloneQuote) {
    commands.push({
      type: 'clone_quote',
      customerQuery: customerQuery ?? clean,
    });
    const cloneDiscPct = clean.match(/(\d+(?:\.\d+)?)\s*%\s*(?:discount|off)?/i);
    if (cloneDiscPct) {
      commands.push({
        type: 'apply_discount',
        requested_discount_pct: parseFloat(cloneDiscPct[1]),
        what_if: true,
      });
    }
    return { commands, detectedLanguage, confidence: 0.92 };
  }

  const hasQuoteTrigger =
    /\bquote\s+(?:for|to)\b/i.test(lower) ||
    /\bnew\s+quote\b/i.test(lower) ||
    /கொட்டேஷன்|कोटेशन/.test(clean) ||
    Boolean(customerQuery);

  if (hasQuoteTrigger) {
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
      missingPricePrompt: 'Tell me the material rate',
    });
  }

  // 6. Remove item / Change qty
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

  // 6b. Explicit extra wire: "20 metres extra wire" / "extra wire 15m" (never guess without explicit length)
  const extraWireMatch =
    clean.match(/(\d{1,4})\s*(?:m|mtrs?|meters?|metres?)\s+extra\s+wire\b/i) ??
    clean.match(/\bextra\s+wire\s+(?:of\s+)?(\d{1,4})\s*(?:m|mtrs?|meters?|metres?)\b/i);
  if (extraWireMatch) {
    const qty = Math.max(1, parseInt(extraWireMatch[1], 10));
    commands.push({
      type: 'add_item',
      sku: 'CAB-4SQ',
      qty,
      itemQuery: 'Additional Wire Charges (Modified Layout)',
    });
    return { commands, detectedLanguage, detected_language, confidence: 0.92 };
  }

  // 7. Extract catalog items (longest alias first; supports ASCII & Tamil/Hindi)
  const aliasPairs: { alias: string; sku: string }[] = [];
  for (const item of ALL_CATALOG_ITEMS) {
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

    const isAscii = /^[\x00-\x7F]+$/.test(alias);
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = isAscii
      ? new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'gi')
      : new RegExp(escaped, 'gi');

    const m = re.exec(lower);
    if (!m) continue;

    const start = m.index;
    const end = start + m[0].length;
    if (usedSpans.some((s) => !(end <= s.start || start >= s.end))) continue;
    usedSpans.push({ start, end });
    matchedSkus.add(sku);

    // Look back up to 26 chars before the matched alias for quantity
    const prefix = clean.slice(Math.max(0, start - 26), start);
    const qtyMatch = prefix.match(
      /(?:^|[^\d.])(\d{1,4})\s*(?:mtrs?|meters?|nos?|sets?|மீட்டர்|मीटर)?\s*$/i
    );
    const qty = qtyMatch ? Math.max(1, parseInt(qtyMatch[1], 10)) : 1;

    commands.push({
      type: 'add_item',
      sku,
      qty,
    });
  }

  // 8. Explicit row cost edit: "row 2 material 1850"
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

  // 9. Add expense / travel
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

  // 10. Markup: "add 15% margin" / "15% markup"
  const markupMatch = clean.match(
    /(?:add\s+)?(\d+(?:\.\d+)?)\s*%\s*(?:margin|markup|profit)\b/i
  );
  if (markupMatch) {
    commands.push({
      type: 'set_markup',
      percent: parseFloat(markupMatch[1]),
    });
  }

  // 10b. Discount & What-if discount: "Give 5% discount", "Give Rs 2,000 discount", "What if I give 4%?"
  const isWhatIf = /\bwhat\s+if\b/i.test(lower);
  const discPctMatch =
    clean.match(/(?:give|apply|offer|with)?\s*(\d+(?:\.\d+)?)\s*%(?:\s*(?:discount|off)\b)?/i) ??
    clean.match(/\bdiscount\s+(?:of\s+)?(\d+(?:\.\d+)?)\s*%/i);
  const discAmtMatch =
    clean.match(
      /(?:give|apply|offer)?\s*(?:rs\.?|₹)\s*([0-9][0-9,]{1,8})\s*(?:discount|off)\b/i
    ) ??
    clean.match(
      /\bdiscount\s+(?:of\s+)?(?:rs\.?|₹)?\s*([0-9][0-9,]{1,8})\b/i
    );

  if (
    discAmtMatch &&
    (/\bdiscount\b/i.test(lower) || isWhatIf || /\boff\b/i.test(lower))
  ) {
    commands.push({
      type: 'apply_discount',
      requested_discount_amount: parseNumber(discAmtMatch[1]),
      ...(isWhatIf ? { what_if: true } : {}),
    });
  } else if (
    discPctMatch &&
    (/\bdiscount\b/i.test(lower) || isWhatIf || /\boff\b/i.test(lower)) &&
    !/\b(?:margin|markup|profit)\b/i.test(lower)
  ) {
    commands.push({
      type: 'apply_discount',
      requested_discount_pct: parseFloat(discPctMatch[1]),
      ...(isWhatIf ? { what_if: true } : {}),
    });
  }

  // 11. GST extra / GST included (EN + TA + HI)
  if (/\b(?:gst\s+extra|plus\s+gst|\+\s*gst|excluding\s+gst)\b/i.test(lower)) {
    commands.push({ type: 'gst_extra' });
  } else if (
    /\b(?:all[\s-]*in|gst\s+included|including\s+gst|inclusive)\b/i.test(lower) ||
    /ऑल\s*इन|ஆல்\s*இன்/.test(clean)
  ) {
    commands.push({ type: 'gst_included' });
  }

  // 12. set_final_price vs check_margin (EN + TA + HI)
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
      /(?:check\s+(?:my\s+)?margin\s+(?:at\s+)?|customer\s+wants\s+|offer\s+(?:is\s+)?|कस्टमर\s+|மார்ஜின்\s+)(?:rs\.?|₹)?\s*([0-9][0-9,]{2,9})/i
    );
    if (checkMarginMatch) {
      commands.push({
        type: 'check_margin',
        amount: parseNumber(checkMarginMatch[1]),
      });
    } else if (
      /\bcheck\s+(?:my\s+)?margin\b/i.test(lower) ||
      /मार्जिन\s*चेक|மார்ஜின்/.test(clean)
    ) {
      commands.push({ type: 'check_margin' });
    }
  }

  return {
    commands,
    detectedLanguage,
    detected_language,
    confidence: commands.length > 0 ? 0.88 : 0.45,
  };
}
