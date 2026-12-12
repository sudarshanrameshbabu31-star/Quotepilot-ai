import { NextRequest, NextResponse } from 'next/server';
import { ALL_CATALOG_ITEMS, CATALOG } from '@/data/catalog';
import { SEED_CUSTOMERS } from '@/data/customers';
import {
  AnalyzeContext,
  detectSpokenLanguage,
  parseCommandsWithFallback,
} from '@/lib/fallbackParser';
import {
  CommandType,
  ParsedCommand,
  ParsedSpeechResult,
} from '@/lib/marginEngine';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_TIMEOUT_MS = 12000;

// Best-effort per-IP rate limiting when using server env key (no session key provided)
const ENV_KEY_RATE_LIMIT_WINDOW_MS = 60_000;
const ENV_KEY_RATE_LIMIT_MAX = 20;
const ipRateMap = new Map<string, { count: number; resetAt: number }>();

function checkEnvKeyRateLimit(ip: string): boolean {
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

interface AnalyzeRequestBody {
  transcript?: string;
  audioBase64?: string;
  mimeType?: string;
  context?: AnalyzeContext;
}

const VALID_COMMANDS = new Set<CommandType>([
  'create_quote',
  'clone_quote',
  'add_item',
  'remove_item',
  'change_qty',
  'add_template',
  'set_cost',
  'add_expense',
  'set_markup',
  'gst_extra',
  'gst_included',
  'check_margin',
  'set_final_price',
  'apply_discount',
  'rate_update',
  'who_owes',
  'undo',
]);

const VALID_SKUS = new Set(ALL_CATALOG_ITEMS.map((c) => c.sku));

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    transcript: { type: 'STRING' },
    detectedLanguage: {
      type: 'STRING',
      enum: ['en', 'ta', 'hi', 'mixed'],
    },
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
  required: ['transcript', 'detectedLanguage', 'confidence', 'commands'],
};

function sanitizeGeminiResponse(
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
    if (typeof c.customerQuery === 'string' && c.customerQuery.trim()) {
      cmd.customerQuery = c.customerQuery.trim();
    }
    if (typeof c.sku === 'string' && VALID_SKUS.has(c.sku.trim().toUpperCase())) {
      cmd.sku = c.sku.trim().toUpperCase();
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

  return {
    transcript,
    parsed: {
      commands,
      detectedLanguage,
      confidence: typeof obj.confidence === 'number' ? obj.confidence : fallback.confidence,
    },
  };
}

function buildGeminiPrompt(transcript: string | undefined, isAudio: boolean, context?: AnalyzeContext): string {
  const catalogList = CATALOG.map(
    (c) => `- ${c.sku} (${c.trade}): ${c.name}, unit=${c.unit}, aliases=${c.aliases.slice(0, 5).join('/')}`
  ).join('\n');
  const customerList = SEED_CUSTOMERS.map(
    (c) => `${c.name} · ${c.area} · ${c.project}`
  ).join('; ');

  return [
    'You are BolQuote AI command parser for "Solar Tech, Avadi, Chennai" (Proprietor: Ramesh).',
    isAudio
      ? 'Listen to the attached audio clip. Automatically detect the spoken language (en, ta, hi, or mixed — including Tanglish and Hinglish) with zero manual language switching. Return a clean `transcript` in the spoken language/script AND the structured `commands` array.'
      : 'Auto-detect the language of the owner text (en, ta, hi, or mixed — including Tanglish and Hinglish), turn it into structured `commands`, AND echo the `transcript`.',
    'STRICT RULES:',
    '- NEVER calculate totals, GST, or invent prices or outside SKUs.',
    '- Strictly map fuzzy spoken phrases (e.g. "solar installation 3 kW", "camera and switch board", "90k inverter battery", "plumber") ONLY to one of the 6 SKU IDs below.',
    '6 MVP Catalog SKUs:',
    catalogList,
    `4 Customers: ${customerList}`,
    `Context: ${JSON.stringify(context ?? {})}`,
    ...(transcript ? [`Transcript: ${JSON.stringify(transcript)}`] : []),
  ].join('\n');
}

export async function POST(req: NextRequest) {
  let body: AnalyzeRequestBody = {};
  try {
    body = (await req.json()) as AnalyzeRequestBody;
  } catch {
    return NextResponse.json(
      {
        parsed: { commands: [], detectedLanguage: 'en', confidence: 0.4 },
        transcript: '',
        engine: 'fallback',
        reason: 'invalid_json_body',
      },
      { status: 200 }
    );
  }

  const transcript = typeof body.transcript === 'string' ? body.transcript : '';
  const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
  const mimeType = typeof body.mimeType === 'string' && body.mimeType.trim() ? body.mimeType.trim() : 'audio/webm';
  const hasAudio = audioBase64.length > 0;

  const fallbackParsed = parseCommandsWithFallback(transcript, body.context);
  fallbackParsed.detectedLanguage = detectSpokenLanguage(transcript);

  const headerKey = req.headers.get('x-gemini-api-key')?.trim() || '';
  const envKey = process.env.GEMINI_API_KEY?.trim() || '';
  const apiKey = headerKey || envKey;

  if (!apiKey) {
    return NextResponse.json(
      {
        parsed: fallbackParsed,
        transcript,
        engine: 'fallback',
        reason: hasAudio ? 'missing_api_key_audio' : 'missing_api_key',
      },
      { status: 200 }
    );
  }

  if (!headerKey && envKey) {
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      'unknown';
    if (!checkEnvKeyRateLimit(clientIp)) {
      return NextResponse.json(
        {
          parsed: fallbackParsed,
          transcript,
          engine: 'fallback',
          reason: 'rate_limited_fallback',
        },
        { status: 200 }
      );
    }
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  const parts: Array<Record<string, unknown>> = [
    { text: buildGeminiPrompt(transcript || undefined, hasAudio, body.context) },
  ];
  if (hasAudio) {
    parts.push({
      inlineData: {
        mimeType,
        data: audioBase64,
      },
    });
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: GEMINI_RESPONSE_SCHEMA,
        },
      }),
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return NextResponse.json(
        {
          parsed: fallbackParsed,
          transcript,
          engine: 'fallback',
          reason: `gemini_http_${response.status}`,
        },
        { status: 200 }
      );
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json(
        {
          parsed: fallbackParsed,
          transcript,
          engine: 'fallback',
          reason: 'gemini_empty_response',
        },
        { status: 200 }
      );
    }

    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const sanitized = sanitizeGeminiResponse(
      JSON.parse(cleaned),
      fallbackParsed,
      transcript
    );
    if (!sanitized) {
      return NextResponse.json(
        {
          parsed: fallbackParsed,
          transcript,
          engine: 'fallback',
          reason: 'gemini_invalid_schema',
        },
        { status: 200 }
      );
    }

    // If audio returned a transcript and Gemini missed some rules, also merge fallback if commands empty
    if (sanitized.parsed.commands.length === 0 && sanitized.transcript) {
      const reParsed = parseCommandsWithFallback(sanitized.transcript, body.context);
      if (reParsed.commands.length > 0) {
        return NextResponse.json(
          {
            parsed: {
              ...reParsed,
              detectedLanguage: sanitized.parsed.detectedLanguage || reParsed.detectedLanguage,
            },
            transcript: sanitized.transcript,
            engine: 'gemini',
          },
          { status: 200 }
        );
      }
    }

    return NextResponse.json(
      {
        parsed: sanitized.parsed,
        transcript: sanitized.transcript,
        engine: 'gemini',
      },
      { status: 200 }
    );
  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return NextResponse.json(
      {
        parsed: fallbackParsed,
        transcript,
        engine: 'fallback',
        reason: isTimeout ? 'timeout' : 'gemini_request_failed',
      },
      { status: 200 }
    );
  }
}
