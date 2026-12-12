import { ALL_CATALOG_ITEMS } from '@/data/catalog';
import { ALL_CUSTOMERS, B2B_PAST_QUOTES } from '@/data/customers';
import { AnalyzeContext } from './fallbackParser';
import { CommandType, ParsedCommand, ParsedSpeechResult } from './marginEngine';

export const VALID_COMMANDS = new Set<CommandType>([
  'create_quote',
  'clone_quote',
  'update_quote',
  'add_item',
  'remove_item',
  'change_qty',
  'add_template',
  'add_catalog_item',
  'set_cost',
  'add_expense',
  'set_markup',
  'gst_extra',
  'gst_included',
  'tax_mode',
  'quote_mode',
  'check_margin',
  'set_final_price',
  'apply_discount',
  'rate_update',
  'add_customer',
  'record_payment',
  'accept_quote',
  'mark_job',
  'create_invoice',
  'who_owes',
  'undo',
]);

export const VALID_SKUS = new Set(ALL_CATALOG_ITEMS.map((c) => c.sku.toUpperCase()));

export const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    transcript: { type: 'STRING' },
    detectedLanguage: {
      type: 'STRING',
      enum: ['en', 'ta', 'hi', 'mixed'],
    },
    detected_language: {
      type: 'STRING',
      enum: ['ta-IN', 'hi-IN', 'en-IN'],
    },
    confirmation_text: { type: 'STRING' },
    confidence: { type: 'NUMBER' },
    commands: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            enum: Array.from(VALID_COMMANDS),
          },
          customerQuery: { type: 'STRING' },
          customerName: { type: 'STRING' },
          customerArea: { type: 'STRING' },
          customerPhone: { type: 'STRING' },
          customerGstin: { type: 'STRING' },
          customerProject: { type: 'STRING' },
          sku: { type: 'STRING' },
          qty: { type: 'NUMBER' },
          rowIndex: { type: 'NUMBER' },
          costField: {
            type: 'STRING',
            enum: ['material', 'labour', 'travel', 'other'],
          },
          amount: { type: 'NUMBER' },
          percent: { type: 'NUMBER' },
          requested_discount_pct: { type: 'NUMBER' },
          requested_discount_amount: { type: 'NUMBER' },
          what_if: { type: 'BOOLEAN' },
          taxInclusive: { type: 'BOOLEAN' },
          quoteMode: {
            type: 'STRING',
            enum: ['B2C_FAST', 'B2B_PROJECT'],
          },
          rateDirection: {
            type: 'STRING',
            enum: ['same', 'up', 'down'],
          },
          missingPricePrompt: { type: 'STRING' },
        },
        required: ['type'],
      },
    },
  },
  required: ['transcript', 'detectedLanguage', 'detected_language', 'confidence', 'commands'],
};

export function toBcp47Language(
  lang: 'en' | 'ta' | 'hi' | 'mixed' | string | undefined
): 'ta-IN' | 'hi-IN' | 'en-IN' {
  if (lang === 'ta' || lang === 'ta-IN') return 'ta-IN';
  if (lang === 'hi' || lang === 'hi-IN') return 'hi-IN';
  return 'en-IN';
}

/**
 * Builds the Gemini prompt.
 * SECURITY & DETERMINISM: Sends ONLY the transcript + compact catalog
 * (sku, name, unit, aliases — NO costs or prices) + recent client/quote names and ids.
 */
export function buildGeminiPrompt(
  transcript: string | undefined,
  isAudio: boolean,
  context?: AnalyzeContext
): string {
  const compactCatalog = ALL_CATALOG_ITEMS.map((c) => ({
    sku: c.sku,
    name: c.name,
    unit: c.unit,
    aliases: c.aliases.slice(0, 5),
  }));

  const compactCustomers = ALL_CUSTOMERS.map((c) => ({
    id: c.id,
    name: c.name,
    area: c.area,
  }));

  const recentQuotes = B2B_PAST_QUOTES.map((q) => ({
    quoteId: q.quoteId,
    customerId: q.customerId,
    skus: q.lines.map((l) => l.sku),
  }));

  return [
    'You are BolQuote AI command parser for an Indian MSME quoting copilot.',
    isAudio
      ? 'Listen to the attached audio clip. Auto-detect the spoken language (en, ta, hi, or mixed — including Tanglish and Hinglish) and set detected_language (ta-IN|hi-IN|en-IN). Return a clean `transcript`, `commands` array, and a one-sentence `confirmation_text`.'
      : 'Auto-detect the language of the owner text (en, ta, hi, or mixed), return structured `commands`, echo `transcript`, set `detected_language` (ta-IN|hi-IN|en-IN), and a one-sentence `confirmation_text`.',
    'STRICT RULES:',
    '- NEVER calculate prices, GST, discounts, totals, margin, profit or payments.',
    '- NEVER invent SKUs or prices. Map items ONLY to one of the SKU IDs in the catalog below.',
    '- For discount commands, output ONLY requested_discount_pct or requested_discount_amount (+ what_if: true if "what if").',
    `Catalog (sku, name, unit, aliases ONLY): ${JSON.stringify(compactCatalog)}`,
    `Customers: ${JSON.stringify(compactCustomers)}`,
    `Past Quotes: ${JSON.stringify(recentQuotes)}`,
    `Context: ${JSON.stringify(context ?? {})}`,
    ...(transcript ? [`Transcript: ${JSON.stringify(transcript)}`] : []),
  ].join('\n');
}

export function sanitizeGeminiResponse(
  raw: unknown,
  fallback: ParsedSpeechResult,
  fallbackTranscript: string
): { parsed: ParsedSpeechResult; transcript: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.commands)) return null;

  const commands: ParsedCommand[] = [];
  for (const entry of obj.commands) {
    if (!entry || typeof entry !== 'object') continue;
    const c = entry as Record<string, unknown>;
    if (typeof c.type !== 'string' || !VALID_COMMANDS.has(c.type as CommandType)) {
      continue;
    }

    const cmd: ParsedCommand = { type: c.type as CommandType };

    // Reject unknown SKUs: if sku is provided on an item command and isn't in VALID_SKUS, skip the command
    if (typeof c.sku === 'string' && c.sku.trim()) {
      const normalizedSku = c.sku.trim().toUpperCase();
      if (!VALID_SKUS.has(normalizedSku)) {
        if (
          cmd.type === 'add_item' ||
          cmd.type === 'add_catalog_item' ||
          cmd.type === 'rate_update'
        ) {
          continue;
        }
      } else {
        cmd.sku = normalizedSku;
      }
    } else if (cmd.type === 'add_item' || cmd.type === 'add_catalog_item') {
      continue;
    }

    if (typeof c.customerQuery === 'string' && c.customerQuery.trim()) {
      cmd.customerQuery = c.customerQuery.trim();
    }
    if (typeof c.customerName === 'string' && c.customerName.trim()) {
      cmd.customerName = c.customerName.trim();
    }
    if (typeof c.customerArea === 'string' && c.customerArea.trim()) {
      cmd.customerArea = c.customerArea.trim();
    }
    if (typeof c.customerPhone === 'string' && c.customerPhone.trim()) {
      cmd.customerPhone = c.customerPhone.trim();
    }
    if (typeof c.customerGstin === 'string' && c.customerGstin.trim()) {
      cmd.customerGstin = c.customerGstin.trim().toUpperCase();
    }
    if (typeof c.customerProject === 'string' && c.customerProject.trim()) {
      cmd.customerProject = c.customerProject.trim();
    }
    if (typeof c.qty === 'number' && Number.isFinite(c.qty) && c.qty > 0) {
      cmd.qty = Math.round(c.qty);
    }
    if (typeof c.rowIndex === 'number' && Number.isFinite(c.rowIndex) && c.rowIndex > 0) {
      cmd.rowIndex = Math.round(c.rowIndex);
    }
    if (
      c.costField === 'material' ||
      c.costField === 'labour' ||
      c.costField === 'travel' ||
      c.costField === 'other'
    ) {
      cmd.costField = c.costField;
    }
    if (typeof c.amount === 'number' && Number.isFinite(c.amount) && c.amount >= 0) {
      cmd.amount = c.amount;
    }
    if (typeof c.percent === 'number' && Number.isFinite(c.percent)) {
      cmd.percent = c.percent;
    }
    if (
      typeof c.requested_discount_pct === 'number' &&
      Number.isFinite(c.requested_discount_pct) &&
      c.requested_discount_pct >= 0
    ) {
      cmd.requested_discount_pct = c.requested_discount_pct;
    }
    if (
      typeof c.requested_discount_amount === 'number' &&
      Number.isFinite(c.requested_discount_amount) &&
      c.requested_discount_amount >= 0
    ) {
      cmd.requested_discount_amount = c.requested_discount_amount;
    }
    if (typeof c.what_if === 'boolean') {
      cmd.what_if = c.what_if;
    }
    if (typeof c.taxInclusive === 'boolean') {
      cmd.taxInclusive = c.taxInclusive;
    }
    if (c.quoteMode === 'B2C_FAST' || c.quoteMode === 'B2B_PROJECT') {
      cmd.quoteMode = c.quoteMode;
    }
    if (c.rateDirection === 'same' || c.rateDirection === 'up' || c.rateDirection === 'down') {
      cmd.rateDirection = c.rateDirection;
    }
    if (typeof c.missingPricePrompt === 'string' && c.missingPricePrompt.trim()) {
      cmd.missingPricePrompt = c.missingPricePrompt.trim();
    }
    commands.push(cmd);
  }

  const transcript =
    typeof obj.transcript === 'string' && obj.transcript.trim()
      ? obj.transcript.trim()
      : fallbackTranscript;

  if (commands.length === 0 && fallback.commands.length > 0) {
    return null;
  }

  const detectedLanguage =
    obj.detectedLanguage === 'en' ||
    obj.detectedLanguage === 'ta' ||
    obj.detectedLanguage === 'hi' ||
    obj.detectedLanguage === 'mixed'
      ? obj.detectedLanguage
      : fallback.detectedLanguage;

  const detected_language =
    obj.detected_language === 'ta-IN' ||
    obj.detected_language === 'hi-IN' ||
    obj.detected_language === 'en-IN'
      ? obj.detected_language
      : toBcp47Language(detectedLanguage);

  const confirmation_text =
    typeof obj.confirmation_text === 'string' && obj.confirmation_text.trim()
      ? obj.confirmation_text.trim()
      : undefined;

  return {
    transcript,
    parsed: {
      commands,
      detectedLanguage,
      detected_language,
      confirmation_text,
      confidence: typeof obj.confidence === 'number' ? obj.confidence : fallback.confidence,
    },
  };
}

// Best-effort per-IP rate limiting when using server env keys
const ENV_KEY_RATE_LIMIT_WINDOW_MS = 60_000;
const ENV_KEY_RATE_LIMIT_MAX = 20;
const ipRateMap = new Map<string, { count: number; resetAt: number }>();

export function checkEnvKeyRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipRateMap.get(ip);
  if (!entry || now >= entry.resetAt) {
    ipRateMap.set(ip, { count: 1, resetAt: now + ENV_KEY_RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= ENV_KEY_RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}
