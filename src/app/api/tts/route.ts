import { NextRequest, NextResponse } from 'next/server';
import { checkEnvKeyRateLimit } from '@/lib/analyzeHelpers';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';
const TTS_TIMEOUT_MS = 12000;
const FALLBACK_SPEAKER = 'shubh';
const ALLOWED_LANGS = new Set(['ta-IN', 'hi-IN', 'en-IN']);

interface TtsRequestBody {
  text?: string;
  language_code?: string;
}

async function callSarvamTts(params: {
  apiKey: string;
  text: string;
  languageCode: string;
  model: string;
  speaker: string;
}): Promise<{ ok: boolean; status: number; audioBase64?: string }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);

  try {
    const res = await fetch(SARVAM_TTS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': params.apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        text: params.text,
        language_code: params.languageCode,
        model: params.model,
        speaker: params.speaker,
      }),
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      return { ok: false, status: res.status };
    }

    const data = (await res.json()) as { audios?: string[] };
    const audioBase64 = Array.isArray(data.audios) ? data.audios[0] : undefined;
    if (!audioBase64) {
      return { ok: false, status: 500 };
    }
    return { ok: true, status: 200, audioBase64 };
  } catch {
    clearTimeout(timeoutId);
    return { ok: false, status: 504 };
  }
}

export async function POST(req: NextRequest) {
  const headerKey = req.headers.get('x-sarvam-api-key')?.trim() || '';
  const envKey = process.env.SARVAM_API_KEY?.trim() || '';
  const apiKey = headerKey || envKey;

  if (!apiKey) {
    return NextResponse.json(
      { ok: false, fallback: true, reason: 'missing_sarvam_key' },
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
        { ok: false, fallback: true, reason: 'rate_limited_fallback' },
        { status: 200 }
      );
    }
  }

  let body: TtsRequestBody = {};
  try {
    body = (await req.json()) as TtsRequestBody;
  } catch {
    return NextResponse.json(
      { ok: false, fallback: true, reason: 'invalid_json_body' },
      { status: 200 }
    );
  }

  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  if (!rawText) {
    return NextResponse.json(
      { ok: false, fallback: true, reason: 'empty_text' },
      { status: 200 }
    );
  }

  const text = rawText.slice(0, 2500);
  const languageCode =
    typeof body.language_code === 'string' && ALLOWED_LANGS.has(body.language_code)
      ? body.language_code
      : 'en-IN';
  const model = process.env.SARVAM_TTS_MODEL?.trim() || 'bulbul:v3';
  const primarySpeaker = process.env.SARVAM_TTS_SPEAKER?.trim() || 'ishita';

  let result = await callSarvamTts({
    apiKey,
    text,
    languageCode,
    model,
    speaker: primarySpeaker,
  });

  if (!result.ok && result.status === 400 && primarySpeaker !== FALLBACK_SPEAKER) {
    result = await callSarvamTts({
      apiKey,
      text,
      languageCode,
      model,
      speaker: FALLBACK_SPEAKER,
    });
  }

  if (!result.ok || !result.audioBase64) {
    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        reason: `sarvam_tts_http_${result.status}`,
      },
      { status: 200 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      fallback: false,
      audioBase64: result.audioBase64,
      mimeType: 'audio/wav',
    },
    { status: 200 }
  );
}
