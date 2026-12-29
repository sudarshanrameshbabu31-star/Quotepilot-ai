import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

export async function GET() {
  const sarvamConfigured = Boolean(process.env.SARVAM_API_KEY?.trim());
  return NextResponse.json(
    {
      sarvamConfigured,
      sttModel: process.env.SARVAM_STT_MODEL?.trim() || 'saaras:v4',
      llmModel: process.env.SARVAM_LLM_MODEL?.trim() || 'sarvam-105b',
      ttsModel: process.env.SARVAM_TTS_MODEL?.trim() || 'bulbul:v4-flash',
    },
    { status: 200 }
  );
}
