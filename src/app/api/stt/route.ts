import { NextRequest, NextResponse } from 'next/server';
import { ALL_CATALOG_ITEMS } from '@/data/catalog';
import { ALL_CUSTOMERS } from '@/data/customers';
import { checkEnvKeyRateLimit } from '@/lib/analyzeHelpers';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text';
const DEFAULT_STT_MODEL = 'saaras:v4';
const STT_TIMEOUT_MS = 12000;
const MAX_AUDIO_BYTES = 4_500_000;

function buildKeyterms(): string[] {
  const raw = [
    ...ALL_CATALOG_ITEMS.map((c) => c.name),
    ...ALL_CATALOG_ITEMS.map((c) => c.sku),
    ...ALL_CUSTOMERS.map((c) => c.name),
    ...ALL_CUSTOMERS.map((c) => c.area),
  ];
  const unique = Array.from(
    new Set(
      raw
        .map((s) => s.trim().slice(0, 64))
        .filter((s) => s.length > 0)
    )
  );
  return unique.slice(0, 50);
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const model = process.env.SARVAM_STT_MODEL?.trim() || DEFAULT_STT_MODEL;
  const headerKey = req.headers.get('x-sarvam-api-key')?.trim() || '';
  const envKey = process.env.SARVAM_API_KEY?.trim() || '';
  const apiKey = headerKey || envKey;

  if (!apiKey) {
    return NextResponse.json(
      { ok: false, fallback: true, transcript: '', model, reason: 'missing_sarvam_key' },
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
        { ok: false, fallback: true, transcript: '', model, reason: 'rate_limited_fallback' },
        { status: 200 }
      );
    }
  }

  let incomingForm: FormData;
  try {
    incomingForm = await req.formData();
  } catch {
    return NextResponse.json(
      { ok: false, fallback: true, transcript: '', model, reason: 'invalid_multipart_body' },
      { status: 200 }
    );
  }

  const audioFile = incomingForm.get('file');
  if (!audioFile || !(audioFile instanceof Blob) || audioFile.size === 0) {
    return NextResponse.json(
      { ok: false, fallback: true, transcript: '', model, reason: 'missing_audio_file' },
      { status: 200 }
    );
  }

  if (audioFile.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { ok: false, fallback: true, transcript: '', model, reason: 'audio_too_large' },
      { status: 200 }
    );
  }

  const languageCodeRaw = incomingForm.get('language_code');
  const languageCode =
    typeof languageCodeRaw === 'string' && languageCodeRaw.trim()
      ? languageCodeRaw.trim()
      : 'unknown';

  const outgoingForm = new FormData();
  const ext = audioFile.type.includes('mp4') ? 'mp4' : audioFile.type.includes('ogg') ? 'ogg' : 'webm';
  outgoingForm.append('file', audioFile, `recording.${ext}`);
  outgoingForm.append('model', model);
  outgoingForm.append('mode', 'codemix');
  outgoingForm.append('language_code', languageCode);
  outgoingForm.append('keyterms', JSON.stringify(buildKeyterms()));

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), STT_TIMEOUT_MS);

  try {
    const response = await fetch(SARVAM_STT_URL, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
      },
      body: outgoingForm,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      console.info('[api/stt]', {
        model,
        ok: false,
        latencyMs: Date.now() - startedAt,
        reason: `sarvam_stt_http_${response.status}`,
      });
      return NextResponse.json(
        {
          ok: false,
          fallback: true,
          transcript: '',
          model,
          reason: `sarvam_stt_http_${response.status}`,
        },
        { status: 200 }
      );
    }

    const data = (await response.json()) as {
      transcript?: string;
      language_code?: string;
    };
    const transcript = typeof data.transcript === 'string' ? data.transcript.trim() : '';
    if (!transcript) {
      return NextResponse.json(
        { ok: false, fallback: true, transcript: '', model, reason: 'sarvam_stt_empty' },
        { status: 200 }
      );
    }

    console.info('[api/stt]', {
      model,
      ok: true,
      latencyMs: Date.now() - startedAt,
      languageCode: data.language_code ?? languageCode,
    });

    return NextResponse.json(
      {
        ok: true,
        fallback: false,
        transcript,
        language_code: data.language_code ?? languageCode,
        model,
      },
      { status: 200 }
    );
  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    console.info('[api/stt]', {
      model,
      ok: false,
      latencyMs: Date.now() - startedAt,
      reason: isTimeout ? 'sarvam_stt_timeout' : 'sarvam_stt_failed',
    });
    return NextResponse.json(
      {
        ok: false,
        fallback: true,
        transcript: '',
        model,
        reason: isTimeout ? 'sarvam_stt_timeout' : 'sarvam_stt_failed',
      },
      { status: 200 }
    );
  }
}
