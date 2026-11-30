import { NextRequest, NextResponse } from 'next/server';
import { CATALOG } from '@/data/catalog';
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

export const dynamic = 'force-dynamic';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_TIMEOUT_MS = 8000;

interface AnalyzeRequestBody {
  transcript?: string;
  context?: AnalyzeContext;
}

const VALID_COMMANDS = new Set<CommandType>([
  'create_quote',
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
  'rate_update',
  'who_owes',
  'undo',
]);

const VALID_SKUS = new Set(CATALOG.map((c) => c.sku));

function sanitizeGeminiCommands(
  raw: unknown,
  fallback: ParsedSpeechResult
): ParsedSpeechResult | null {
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
    if (
      typeof c.rowIndex === 'number' &&
      Number.isFinite(c.rowIndex) &&
      c.rowIndex > 0
    ) {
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
    if (typeof c.templateName === 'string' && c.templateName.trim()) {
      cmd.templateName = c.templateName.trim();
    }
    if (
      c.rateDirection === 'same' ||
      c.rateDirection === 'up' ||
      c.rateDirection === 'down'
    ) {
      cmd.rateDirection = c.rateDirection;
    }
    if (typeof c.missingPricePrompt === 'string' && c.missingPricePrompt.trim()) {
      cmd.missingPricePrompt = c.missingPricePrompt.trim();
    }
    commands.push(cmd);
  }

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
    commands,
    detectedLanguage,
    confidence:
      typeof obj.confidence === 'number' ? obj.confidence : fallback.confidence,
  };
}

function buildGeminiPrompt(transcript: string, context?: AnalyzeContext): string {
  const catalogList = CATALOG.map(
    (c) => `- ${c.sku} (${c.trade}): ${c.name}, unit=${c.unit}`
  ).join('\n');
  const customerList = SEED_CUSTOMERS.map(
    (c) => `${c.name} · ${c.area} · ${c.project}`
  ).join('; ');

  return [
    'You are BolQuote AI command parser for an Indian multi-trade service & B2B supplier.',
    'Turn the owner speech into structured commands ONLY. NEVER calculate totals, GST, or invent missing prices.',
    'Return ONLY valid JSON matching:',
    '{"commands":[{"type":"create_quote|add_item|remove_item|change_qty|add_template|set_cost|add_expense|set_markup|gst_extra|gst_included|check_margin|set_final_price|rate_update|who_owes|undo","customerQuery":"opt","sku":"opt","qty":0,"rowIndex":1,"costField":"material|labour|travel|other","amount":0,"percent":0,"templateName":"3bhk_wiring_full","rateDirection":"same|up|down","missingPricePrompt":"opt"}],"detectedLanguage":"en|ta|hi|mixed","confidence":0.9}',
    'Catalog SKUs:',
    catalogList,
    `Customers: ${customerList}`,
    `Context: ${JSON.stringify(context ?? {})}`,
    `Transcript: ${JSON.stringify(transcript)}`,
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
        engine: 'fallback',
        reason: 'invalid_json_body',
      },
      { status: 200 }
    );
  }

  const transcript = typeof body.transcript === 'string' ? body.transcript : '';
  const fallbackParsed = parseCommandsWithFallback(transcript, body.context);
  fallbackParsed.detectedLanguage = detectSpokenLanguage(transcript);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        parsed: fallbackParsed,
        engine: 'fallback',
        reason: 'missing_api_key',
      },
      { status: 200 }
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: buildGeminiPrompt(transcript, body.context) }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return NextResponse.json(
        {
          parsed: fallbackParsed,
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

    const sanitized = sanitizeGeminiCommands(JSON.parse(cleaned), fallbackParsed);
    if (!sanitized) {
      return NextResponse.json(
        {
          parsed: fallbackParsed,
          engine: 'fallback',
          reason: 'gemini_invalid_schema',
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      { parsed: sanitized, engine: 'gemini' },
      { status: 200 }
    );
  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return NextResponse.json(
      {
        parsed: fallbackParsed,
        engine: 'fallback',
        reason: isTimeout ? 'timeout_8s' : 'gemini_request_failed',
      },
      { status: 200 }
    );
  }
}
