import { NextRequest, NextResponse } from 'next/server';
import {
  buildSarvamPrompt,
  checkEnvKeyRateLimit,
  SARVAM_COMMAND_JSON_SCHEMA,
  sanitizeLlmResponse,
} from '@/lib/analyzeHelpers';
import {
  AnalyzeContext,
  detectSpokenLanguage,
  parseCommandsWithFallback,
} from '@/lib/fallbackParser';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const SARVAM_CHAT_URL = 'https://api.sarvam.ai/v2/chat/completions';
const DEFAULT_SARVAM_LLM_MODEL = 'sarvam-105b';
const LLM_TIMEOUT_MS = 20000;
const MAX_TRANSCRIPT_CHARS = 2500;

interface AnalyzeRequestBody {
  transcript?: string;
  context?: AnalyzeContext;
}

async function callSarvamChat(params: {
  apiKey: string;
  model: string;
  prompt: string;
  useJsonSchema: boolean;
}): Promise<{ ok: boolean; status: number; content?: string; reason?: string }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);

  try {
    const response = await fetch(SARVAM_CHAT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': params.apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: params.model,
        temperature: 0.1,
        messages: [
          {
            role: 'system',
            content:
              'You are BolQuote AI intent and entity extractor. Output ONLY valid JSON matching the requested schema. Never compute prices, GST, discounts, or totals.',
          },
          {
            role: 'user',
            content: params.prompt,
          },
        ],
        response_format: params.useJsonSchema
          ? {
              type: 'json_schema',
              json_schema: {
                name: 'bolquote_command_parse',
                schema: SARVAM_COMMAND_JSON_SCHEMA,
              },
            }
          : { type: 'json_object' },
      }),
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return { ok: false, status: response.status, reason: `sarvam_llm_http_${response.status}` };
    }

    const data = (await response.json()) as {
      choices?: Array<{
        message?: { content?: string };
      }>;
    };
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return { ok: false, status: 500, reason: 'sarvam_llm_empty_response' };
    }
    return { ok: true, status: 200, content };
  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      reason: isTimeout ? 'sarvam_llm_timeout' : 'sarvam_llm_request_failed',
    };
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const model = process.env.SARVAM_LLM_MODEL?.trim() || DEFAULT_SARVAM_LLM_MODEL;

  let body: AnalyzeRequestBody = {};
  try {
    body = (await req.json()) as AnalyzeRequestBody;
  } catch {
    return NextResponse.json(
      {
        parsed: { commands: [], detectedLanguage: 'en', detected_language: 'en-IN', confidence: 0.4 },
        transcript: '',
        engine: 'fallback',
        model: 'deterministic-fallback',
        reason: 'invalid_json_body',
      },
      { status: 200 }
    );
  }

  const rawTranscript = typeof body.transcript === 'string' ? body.transcript.trim() : '';
  if (!rawTranscript) {
    return NextResponse.json(
      {
        parsed: { commands: [], detectedLanguage: 'en', detected_language: 'en-IN', confidence: 0.4 },
        transcript: '',
        engine: 'fallback',
        model: 'deterministic-fallback',
        reason: 'empty_transcript',
      },
      { status: 200 }
    );
  }

  const transcript = rawTranscript.slice(0, MAX_TRANSCRIPT_CHARS);
  const fallbackParsed = parseCommandsWithFallback(transcript, body.context);
  fallbackParsed.detectedLanguage = detectSpokenLanguage(transcript);

  const headerKey = req.headers.get('x-sarvam-api-key')?.trim() || '';
  const envKey = process.env.SARVAM_API_KEY?.trim() || '';
  const apiKey = headerKey || envKey;

  if (!apiKey) {
    console.info('[api/analyze]', {
      model: 'deterministic-fallback',
      engine: 'fallback',
      latencyMs: Date.now() - startedAt,
      reason: 'missing_sarvam_key',
    });
    return NextResponse.json(
      {
        parsed: fallbackParsed,
        transcript,
        engine: 'fallback',
        model: 'deterministic-fallback',
        reason: 'missing_sarvam_key',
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
      console.info('[api/analyze]', {
        model: 'deterministic-fallback',
        engine: 'fallback',
        latencyMs: Date.now() - startedAt,
        reason: 'rate_limited_fallback',
      });
      return NextResponse.json(
        {
          parsed: fallbackParsed,
          transcript,
          engine: 'fallback',
          model: 'deterministic-fallback',
          reason: 'rate_limited_fallback',
        },
        { status: 200 }
      );
    }
  }

  const prompt = buildSarvamPrompt(transcript, body.context);
  let llmResult = await callSarvamChat({
    apiKey,
    model,
    prompt,
    useJsonSchema: true,
  });

  if (!llmResult.ok && llmResult.status === 400) {
    llmResult = await callSarvamChat({
      apiKey,
      model,
      prompt,
      useJsonSchema: false,
    });
  }

  if (!llmResult.ok || !llmResult.content) {
    console.info('[api/analyze]', {
      model,
      engine: 'fallback',
      latencyMs: Date.now() - startedAt,
      reason: llmResult.reason ?? 'sarvam_llm_failed',
    });
    return NextResponse.json(
      {
        parsed: fallbackParsed,
        transcript,
        engine: 'fallback',
        model: 'deterministic-fallback',
        reason: llmResult.reason ?? 'sarvam_llm_failed',
      },
      { status: 200 }
    );
  }

  try {
    const cleaned = llmResult.content
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const sanitized = sanitizeLlmResponse(
      JSON.parse(cleaned),
      fallbackParsed,
      transcript
    );

    if (!sanitized) {
      console.info('[api/analyze]', {
        model,
        engine: 'fallback',
        latencyMs: Date.now() - startedAt,
        reason: 'sarvam_llm_invalid_schema',
      });
      return NextResponse.json(
        {
          parsed: fallbackParsed,
          transcript,
          engine: 'fallback',
          model: 'deterministic-fallback',
          reason: 'sarvam_llm_invalid_schema',
        },
        { status: 200 }
      );
    }

    if (sanitized.parsed.commands.length === 0 && sanitized.transcript) {
      const reParsed = parseCommandsWithFallback(sanitized.transcript, body.context);
      if (reParsed.commands.length > 0) {
        console.info('[api/analyze]', {
          model,
          engine: 'sarvam',
          latencyMs: Date.now() - startedAt,
          reason: 'merged_fallback_commands',
        });
        return NextResponse.json(
          {
            parsed: {
              ...reParsed,
              detected_language:
                sanitized.parsed.detected_language ?? reParsed.detected_language,
              confirmation_text: sanitized.parsed.confirmation_text,
            },
            transcript: sanitized.transcript,
            engine: 'sarvam',
            model,
          },
          { status: 200 }
        );
      }
    }

    console.info('[api/analyze]', {
      model,
      engine: 'sarvam',
      latencyMs: Date.now() - startedAt,
      commandCount: sanitized.parsed.commands.length,
    });

    return NextResponse.json(
      {
        parsed: sanitized.parsed,
        transcript: sanitized.transcript,
        engine: 'sarvam',
        model,
      },
      { status: 200 }
    );
  } catch {
    console.info('[api/analyze]', {
      model,
      engine: 'fallback',
      latencyMs: Date.now() - startedAt,
      reason: 'sarvam_llm_json_parse_error',
    });
    return NextResponse.json(
      {
        parsed: fallbackParsed,
        transcript,
        engine: 'fallback',
        model: 'deterministic-fallback',
        reason: 'sarvam_llm_json_parse_error',
      },
      { status: 200 }
    );
  }
}
