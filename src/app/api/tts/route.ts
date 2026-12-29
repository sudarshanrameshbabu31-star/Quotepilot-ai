import { NextRequest, NextResponse } from 'next/server';
import { ALLOWED_SARVAM_LANGS, checkEnvKeyRateLimit } from '@/lib/analyzeHelpers';
import { SarvamLanguageCode } from '@/lib/marginEngine';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';
const DEFAULT_TTS_MODEL = 'bulbul:v4-flash';
const TTS_TIMEOUT_MS = 12000;
const FALLBACK_V4_SPEAKER = 'simran_en_customer';

// Verified female speaker identifiers from Sarvam bulbul:v4-flash catalog
const V4_FEMALE_SPEAKERS: Record<SarvamLanguageCode, string> = {
  'en-IN': 'simran_en_customer',
  'ta-IN': 'thenmozhi_ta_customer',
  'hi-IN': 'simran_hi_assistant',
  'te-IN': 'kavitha_te_conversation',
  'kn-IN': 'sahana_kn_customer',
  'ml-IN': 'nimisha_ml_companion',
  'bn-IN': 'roopa_bn_conversational',
  'mr-IN': 'ishita_mr_conversational',
  'gu-IN': 'pooja_gu_customer',
  'pa-IN': 'harpreet_pa_narration',
  'od-IN': 'ipsita_or_customer',
};

interface TtsRequestBody {
  text?: string;
  language_code?: string;
}

async function callSarvamTts(params: {
  apiKey: string;
  text: string;
  languageCode: SarvamLanguageCode;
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
        enable_preprocessing: true,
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
  const startedAt = Date.now();
  const model = process.env.SARVAM_TTS_MODEL?.trim() || DEFAULT_TTS_MODEL;
  const headerKey = req.headers.get('x-sarvam-api-key')?.trim() || '';
  const envKey = process.env.SARVAM_API_KEY?.trim() || '';
  const apiKey = headerKey || envKey;

  if (!apiKey) {
    return NextResponse.json(
      { ok: false, fallback: true, model, reason: 'missing_sarvam_key' },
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
        { ok: false, fallback: true, model, reason: 'rate_limited_fallback' },
        { status: 200 }
      );
    }
  }

  let body: TtsRequestBody = {};
  try {
    body = (await req.json()) as TtsRequestBody;
  } catch {
    return NextResponse.json(
      { ok: false, fallback: true, model, reason: 'invalid_json_body' },
      { status: 200 }
    );
  }

  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  if (!rawText) {
    return NextResponse.json(
      { ok: false, fallback: true, model, reason: 'empty_text' },
      { status: 200 }
    );
  }

  const text = rawText.slice(0, 2500);
  const languageCode: SarvamLanguageCode =
    typeof body.language_code === 'string' &&
    ALLOWED_SARVAM_LANGS.has(body.language_code as SarvamLanguageCode)
      ? (body.language_code as SarvamLanguageCode)
      : 'en-IN';

  const envSpeaker = process.env.SARVAM_TTS_SPEAKER?.trim();
  const primarySpeaker = envSpeaker || V4_FEMALE_SPEAKERS[languageCode];

  let activeSpeaker = primarySpeaker;
  let result = await callSarvamTts({
    apiKey,
    text,
    languageCode,
    model,
    speaker: activeSpeaker,
  });

  if (!result.ok && result.status === 400 && activeSpeaker !== FALLBACK_V4_SPEAKER) {
    activeSpeaker = FALLBACK_V4_SPEAKER;
    result = await callSarvamTts({
      apiKey,
      text,
      languageCode,
      model,
      speaker: activeSpeaker,
    });
  }

  if (!result.ok || !result.audioBase64) {
    console.info('[api/tts]', {
      model,
      speaker: activeSpeaker,
      languageCode,
      ok: false,
      latencyMs: Date.now() - startedAt,
      reason: `sarvam_tts_http_${result.status}`,
    });
    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        model,
        reason: `sarvam_tts_http_${result.status}`,
      },
      { status: 200 }
    );
  }

  console.info('[api/tts]', {
    model,
    speaker: activeSpeaker,
    languageCode,
    ok: true,
    latencyMs: Date.now() - startedAt,
  });

  return NextResponse.json(
    {
      ok: true,
      fallback: false,
      audioBase64: result.audioBase64,
      mimeType: 'audio/wav',
      model,
      speaker: activeSpeaker,
    },
    { status: 200 }
  );
}
