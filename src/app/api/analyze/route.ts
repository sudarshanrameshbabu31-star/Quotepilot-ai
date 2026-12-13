import { NextRequest, NextResponse } from 'next/server';
import {
  buildGeminiPrompt,
  checkEnvKeyRateLimit,
  GEMINI_RESPONSE_SCHEMA,
  sanitizeGeminiResponse,
} from '@/lib/analyzeHelpers';
import {
  AnalyzeContext,
  detectSpokenLanguage,
  parseCommandsWithFallback,
} from '@/lib/fallbackParser';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_TIMEOUT_MS = 12000;

interface AnalyzeRequestBody {
  transcript?: string;
  audioBase64?: string;
  mimeType?: string;
  context?: AnalyzeContext;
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
