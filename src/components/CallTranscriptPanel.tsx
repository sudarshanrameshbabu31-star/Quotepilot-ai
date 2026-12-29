'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Sparkles,
  RotateCcw,
  Square,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import { detectSpokenLanguage } from '@/lib/fallbackParser';
import { SarvamLanguageCode } from '@/lib/marginEngine';

export type SpeechLocaleChoice = 'auto' | SarvamLanguageCode;

export interface TrySayingChip {
  id: string;
  langBadge: string;
  trade: string;
  text: string;
}

export const TRY_SAYING_CHIPS: TrySayingChip[] = [
  {
    id: 'chip-en-solar',
    langBadge: 'EN',
    trade: 'Solar 3kW Turnkey + Install',
    text: 'Quote for Surya Avadi: 1 3kW solar rooftop system and installation commissioning, check margin at 205000 all in',
  },
  {
    id: 'chip-ta-cctv',
    langBadge: 'தமிழ்',
    trade: 'CCTV & 50m Cable',
    text: 'கார்த்திக் அம்பத்தூர்: 2 சிசிடிவி கேமரா சுவிட்ச்போர்டு செட்டப் மற்றும் 50 மீட்டர் கேபிள் கொட்டேஷன் போடுங்க',
  },
  {
    id: 'chip-hi-b2b',
    langBadge: 'हिन्दी',
    trade: 'B2B 90k Inverter (IGST)',
    text: 'कावेरी फैक्ट्री के लिए 1 बी2बी इन्वर्टर और बैटरी पैक का कोटेशन बनाओ, कस्टमर 95000 ऑल इन मांग रहा है, मार्जिन चेक करो',
  },
];

export interface CopilotFeedItem {
  id: string;
  spokenText: string;
  replyText: string;
  detectedLanguage: 'en' | 'ta' | 'hi' | 'mixed';
  detectedBcp47?: SarvamLanguageCode;
  engine: 'sarvam' | 'fallback';
  model?: string;
  timestamp: string;
  notUnderstood?: boolean;
}

const MAX_RECORDING_MS = 25_000;

const QUICK_TRY_CHIPS: Record<'en' | 'ta' | 'hi', string[]> = {
  en: [
    'Quote for Surya: 1 3kW solar',
    'Give 5% discount',
    'Switch to B2B mode',
    'Who owes?',
  ],
  ta: [
    'கார்த்திக்: 2 சிசிடிவி கேமரா கொட்டேஷன்',
    '5% டிஸ்கவுண்ட் கொடுங்க',
    '50 மீட்டர் கேபிள் சேர்க்கவும்',
    'யார் பாக்கி?',
  ],
  hi: [
    'कावेरी फैक्ट्री: 1 इन्वर्टर बैटरी कोटेशन',
    '5% डिस्काउंट दो',
    'जीएसटी अलग से',
    'किसका बाकी है?',
  ],
};

const LOCALE_OPTIONS: { value: SpeechLocaleChoice; label: string; title: string }[] = [
  { value: 'auto', label: 'Auto', title: 'Auto-detect language' },
  { value: 'en-IN', label: 'English', title: 'English (India)' },
  { value: 'ta-IN', label: 'தமிழ்', title: 'Tamil' },
  { value: 'hi-IN', label: 'हिन्दी', title: 'Hindi' },
  { value: 'te-IN', label: 'తెలుగు', title: 'Telugu' },
  { value: 'kn-IN', label: 'ಕನ್ನಡ', title: 'Kannada' },
  { value: 'ml-IN', label: 'മലയാളം', title: 'Malayalam' },
  { value: 'bn-IN', label: 'বাংলা', title: 'Bengali' },
  { value: 'mr-IN', label: 'मराठी', title: 'Marathi' },
  { value: 'gu-IN', label: 'ગુજરાતી', title: 'Gujarati' },
  { value: 'pa-IN', label: 'ਪੰਜਾਬੀ', title: 'Punjabi' },
  { value: 'od-IN', label: 'ଓଡ଼ିଆ', title: 'Odia' },
];

type RecordingStage =
  | 'idle'
  | 'listening'
  | 'processing_audio'
  | 'understanding'
  | 'ready'
  | 'error';

interface CallTranscriptPanelProps {
  language: SpeechLocaleChoice;
  onLanguageChange: (lang: SpeechLocaleChoice) => void;
  detectedLanguage: 'en' | 'ta' | 'hi' | 'mixed';
  onDetectedLanguageChange?: (lang: 'en' | 'ta' | 'hi' | 'mixed') => void;
  syncedTranscript?: { text: string; id: number } | null;
  isMuted: boolean;
  onToggleMute: () => void;
  isSpeaking?: boolean;
  onStopSpeaking?: () => void;
  safariBlockedAudioUrl?: string | null;
  onPlayBlockedAudio?: () => void;
  sarvamConfigured?: boolean;
  sarvamApiKey?: string;
  onReadAloud?: (text: string, lang: 'en' | 'ta' | 'hi' | 'mixed', bcp47?: SarvamLanguageCode) => void;
  isAnalyzing: boolean;
  feed: CopilotFeedItem[];
  onRunTranscript: (text: string) => Promise<void>;
}

const LANG_LABEL: Record<'en' | 'ta' | 'hi' | 'mixed', string> = {
  en: 'English',
  ta: 'Tamil',
  hi: 'Hindi',
  mixed: 'Mixed',
};

const EQUALIZER_WEIGHTS = [0.4, 0.72, 0.55, 0.95, 0.68, 1, 0.78, 0.48, 0.88, 0.62, 0.84, 0.44];

function detectBestRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function checkOnDeviceSpeechSupport(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    SpeechRecognition?: { available?: unknown };
  };
  return Boolean(win.SpeechRecognition && typeof win.SpeechRecognition.available === 'function');
}

export default function CallTranscriptPanel({
  language,
  onLanguageChange,
  detectedLanguage,
  onDetectedLanguageChange,
  syncedTranscript,
  isMuted,
  onToggleMute,
  isSpeaking = false,
  onStopSpeaking,
  safariBlockedAudioUrl,
  onPlayBlockedAudio,
  sarvamConfigured = false,
  sarvamApiKey,
  onReadAloud,
  isAnalyzing,
  feed,
  onRunTranscript,
}: CallTranscriptPanelProps) {
  const [inputMode, setInputMode] = useState<'sarvam' | 'offline'>('sarvam');
  const [draft, setDraft] = useState('');
  const [stage, setStage] = useState<RecordingStage>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [volumePct, setVolumePct] = useState(0);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [showFirstRunHint, setShowFirstRunHint] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingOfflineBlob, setPendingOfflineBlob] = useState<Blob | null>(null);
  const [onDeviceSupported, setOnDeviceSupported] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recordTimerRef = useRef<number | null>(null);
  const tickIntervalRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine);
    setOnDeviceSupported(checkOnDeviceSpeechSupport());
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (syncedTranscript?.text) {
      setDraft(syncedTranscript.text);
    }
  }, [syncedTranscript]);

  useEffect(() => {
    if (isAnalyzing) {
      setStage('understanding');
    } else if (stage === 'understanding') {
      setStage('ready');
    }
  }, [isAnalyzing, stage]);

  const cleanupAudioGraph = () => {
    if (recordTimerRef.current !== null) {
      window.clearTimeout(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (tickIntervalRef.current !== null) {
      window.clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => { });
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setVolumePct(0);
  };

  useEffect(() => {
    return () => {
      cleanupAudioGraph();
    };
  }, []);

  const transcribeAudioBlob = async (blob: Blob) => {
    setStage('processing_audio');
    setMicNotice(null);
    try {
      const fd = new FormData();
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      fd.append('file', blob, `recording.${ext}`);
      fd.append('language_code', language === 'auto' ? 'unknown' : language);

      const headers: Record<string, string> = {};
      if (sarvamApiKey?.trim()) {
        headers['x-sarvam-api-key'] = sarvamApiKey.trim();
      }

      const res = await fetch('/api/stt', {
        method: 'POST',
        headers,
        body: fd,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        transcript?: string;
        reason?: string;
      };

      if (data.ok && data.transcript) {
        setDraft(data.transcript);
        setPendingOfflineBlob(null);
        onDetectedLanguageChange?.(detectSpokenLanguage(data.transcript));
        setStage('ready');
        setMicNotice('Transcript ready — edit if needed, then press Send / Run.');
        textareaRef.current?.focus();
      } else {
        setStage('error');
        setMicNotice(
          data.reason === 'missing_sarvam_key'
            ? 'Sarvam STT key not configured on server. Type your command below or add a session key.'
            : 'Could not transcribe audio. Tap Retry or type your command below.'
        );
      }
    } catch {
      setStage('error');
      setMicNotice('Network error during transcription. Retry or type your command below.');
    }
  };

  const handleStartMic = async () => {
    // Prevent assistant speech from being recorded
    onStopSpeaking?.();

    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStage('error');
      setMicNotice('Microphone capture is not supported in this browser. Type your quote below.');
      return;
    }

    setMicNotice(null);
    setElapsedSec(0);
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          setVolumePct(Math.min(100, Math.round(rms * 320)));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      }

      const mimeType = detectBestRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          audioChunksRef.current.push(evt.data);
        }
      };

      recorder.start(250);
      mediaRecorderRef.current = recorder;
      setStage('listening');

      tickIntervalRef.current = window.setInterval(() => {
        setElapsedSec((s) => Math.min(25, s + 1));
      }, 1000);

      recordTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          setMicNotice('25s recording limit reached — processing...');
          handleStopMic();
        }
      }, MAX_RECORDING_MS);
    } catch (err) {
      cleanupAudioGraph();
      setStage('error');
      const msg = err instanceof Error ? err.message : '';
      if (/denied|permission|NotAllowedError/i.test(msg)) {
        setMicNotice('Microphone permission denied. Allow mic access or type below.');
      } else {
        setMicNotice('Could not start microphone. Type your command below.');
      }
    }
  };

  const handleStopMic = async () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      cleanupAudioGraph();
      setStage('idle');
      return;
    }

    const mimeType = recorder.mimeType || 'audio/webm';
    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      try {
        recorder.stop();
      } catch {
        resolve();
      }
    });

    cleanupAudioGraph();

    const blob = new Blob(audioChunksRef.current, { type: mimeType });
    audioChunksRef.current = [];

    if (blob.size === 0) {
      setStage('error');
      setMicNotice('Empty audio recorded. Tap the mic to retry or type below.');
      return;
    }

    if (inputMode === 'offline' || !navigator.onLine) {
      setPendingOfflineBlob(blob);
      setStage('idle');
      setMicNotice(
        'Saved temporarily in memory while offline. Tap "Retry transcription" once reconnected, or type below.'
      );
      return;
    }

    await transcribeAudioBlob(blob);
  };

  const handleRunManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || isAnalyzing) return;
    await onRunTranscript(text);
  };

  const activeChipLang: 'en' | 'ta' | 'hi' =
    language === 'ta-IN' || detectedLanguage === 'ta'
      ? 'ta'
      : language === 'hi-IN' || detectedLanguage === 'hi'
        ? 'hi'
        : 'en';

  const isSarvamReady = Boolean(sarvamConfigured || sarvamApiKey?.trim());

  const examplePromptByLang: Record<'en' | 'ta' | 'hi', string> = {
    ta: '“கார்த்திக்குக்கு 2 CCTV கேமரா, 5% டிஸ்கவுண்ட் கொடுங்க.”',
    hi: '“कावेरी फैक्ट्री के लिए 1 इन्वर्टर, 5% डिस्काउंट दो।”',
    en: '“Quote for Surya: 1 3kW solar turnkey, 5% discount.”',
  };

  const detectedShortLabel =
    detectedLanguage === 'ta'
      ? 'தமிழ்'
      : detectedLanguage === 'hi'
        ? 'हिन्दी'
        : 'English';

  const stageLabel: Record<RecordingStage, string> = {
    idle: 'Tap to speak',
    listening: `Listening · 00:${String(elapsedSec).padStart(2, '0')} / 00:25`,
    processing_audio: 'Processing audio…',
    understanding: 'Understanding request…',
    ready: 'Quotation ready',
    error: 'Tap to retry',
  };

  return (
    <section className="flex flex-col gap-3">
      {/* Status Row: Sarvam AI pill on left + Language pill on right */}
      <div className="flex items-center justify-between gap-2 px-1">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold shadow-sm ${
            !isOnline
              ? 'border-amber-200 bg-amber-50/95 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-200'
              : isSarvamReady
                ? 'border-emerald-200 bg-emerald-50/95 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white/85 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>
            {!isOnline ? 'Offline Mode' : isSarvamReady ? 'Sarvam AI' : 'Built-in Engine'}
          </span>
        </span>

        <div className="relative inline-flex items-center">
          <select
            aria-label="Select spoken language"
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as SpeechLocaleChoice)}
            className="min-h-[32px] appearance-none rounded-full border border-slate-200/90 bg-white/85 px-3 py-1 text-[12px] font-semibold text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800/85 dark:text-slate-200"
          >
            {LOCALE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.value === 'auto' ? `${detectedShortLabel} · Auto` : opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Central Voice Glass Card */}
      <div className="glass-panel rounded-[26px] px-5 py-5 sm:px-6 sm:py-6 flex flex-col items-center text-center gap-3.5">
        <div className="space-y-1">
          <h2 className="text-[20px] sm:text-[22px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white">
            What are we quoting today?
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400">
            Speak naturally in your language.
          </p>
        </div>

        {/* Example Quote Bubble */}
        <button
          type="button"
          onClick={() => {
            const clean = examplePromptByLang[activeChipLang].replace(/[“”]/g, '');
            setDraft(clean);
          }}
          className="w-full rounded-2xl bg-indigo-50/90 px-4 py-3 text-[13px] font-medium leading-relaxed text-indigo-800 transition hover:bg-indigo-100/90 dark:bg-indigo-950/50 dark:text-indigo-200 dark:hover:bg-indigo-900/60"
        >
          {examplePromptByLang[activeChipLang]}
        </button>

        {/* Prominent 80px Centered Microphone Button */}
        <div className="flex flex-col items-center gap-2 pt-1">
          <button
            type="button"
            aria-label={stage === 'listening' ? 'Stop recording' : 'Start microphone'}
            onClick={stage === 'listening' ? handleStopMic : handleStartMic}
            disabled={stage === 'processing_audio' || isAnalyzing}
            className={`flex h-20 w-20 items-center justify-center rounded-full border-2 transition-all active:scale-95 disabled:opacity-50 ${
              stage === 'listening'
                ? 'border-rose-300 bg-rose-600 text-white shadow-[0_0_0_10px_rgba(225,29,72,0.16)] animate-pulse'
                : 'border-indigo-300/80 bg-gradient-to-br from-[#5B4CE6] to-[#4338CA] text-white shadow-[0_14px_32px_-8px_rgba(79,70,229,0.55)] hover:brightness-110'
            }`}
          >
            {stage === 'listening' ? (
              <MicOff className="h-8 w-8" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </button>

          <div className="space-y-0.5">
            <div className="text-[14px] font-bold text-slate-900 dark:text-white tabular-nums">
              {stageLabel[stage]}
            </div>
            <div className="text-[12px] text-slate-500 dark:text-slate-400">
              {isSpeaking ? 'Speaking response…' : 'தமிழ் / हिन्दी / English'}
            </div>
          </div>

          {stage === 'listening' && (
            <div className="flex h-5 w-48 items-end gap-1 pt-1" aria-hidden="true">
              {EQUALIZER_WEIGHTS.map((weight, idx) => {
                const heightPct = Math.max(18, Math.min(100, Math.round(volumePct * weight + 14)));
                return (
                  <span
                    key={idx}
                    className="flex-1 rounded-full bg-indigo-600 transition-all duration-75"
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Compact Mode & Voice Reply Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setInputMode((m) => (m === 'offline' ? 'sarvam' : 'offline'))}
            aria-pressed={inputMode === 'offline'}
            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition ${
              inputMode === 'offline'
                ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                : 'border-slate-200/90 bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200'
            }`}
          >
            <WifiOff className="h-3.5 w-3.5" />
            <span>Offline Mic</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={!isMuted}
            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition ${
              !isMuted
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200'
                : 'border-slate-200/90 bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200'
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            <span>Voice reply</span>
          </button>

          {isSpeaking && onStopSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="min-h-[36px] inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-[12px] font-bold text-rose-700"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop
            </button>
          )}
        </div>

        {inputMode === 'offline' && (
          <div className="w-full rounded-xl border border-amber-200/90 bg-amber-50/90 px-3 py-2 text-left text-xs text-amber-950 space-y-1">
            <p className="font-semibold">
              {onDeviceSupported
                ? 'On-device local speech pack detected. Cloud Sarvam 105B & Bulbul TTS require internet.'
                : 'On-device offline transcription is unsupported on this browser/device. Type your quotation below, or record temporary audio to retry when online.'}
            </p>
            {pendingOfflineBlob && isOnline && (
              <button
                type="button"
                onClick={() => transcribeAudioBlob(pendingOfflineBlob)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                <RefreshCw className="h-3 w-3" />
                Retry transcription
              </button>
            )}
          </div>
        )}

        {safariBlockedAudioUrl && onPlayBlockedAudio && (
          <button
            type="button"
            onClick={onPlayBlockedAudio}
            className="min-h-[44px] w-full rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
          >
            Tap to play voice response (Safari autoplay blocked)
          </button>
        )}

        {micNotice && (
          <div className="w-full rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-left text-xs text-amber-900">
            {micNotice}
          </div>
        )}
      </div>

      {/* Single-Line Typed Command Bar above Floating Bottom Nav */}
      <form
        onSubmit={handleRunManual}
        className="glass-panel flex items-center gap-2 rounded-[22px] pl-4 pr-2 py-2"
      >
        <input
          ref={textareaRef as unknown as React.RefObject<HTMLInputElement>}
          type="text"
          aria-label="Spoken or typed quote command"
          value={draft}
          onChange={(e) => {
            const val = e.target.value;
            setDraft(val);
            if (val.trim() && onDetectedLanguageChange) {
              onDetectedLanguageChange(detectSpokenLanguage(val));
            }
          }}
          placeholder="Or type your command..."
          className="min-h-[38px] flex-1 bg-transparent text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
        />
        {draft.trim() && (
          <button
            type="button"
            aria-label="Clear command"
            onClick={() => {
              setDraft('');
              setStage('idle');
            }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="submit"
          aria-label={isAnalyzing ? 'Understanding command' : 'Send command'}
          disabled={isAnalyzing || !draft.trim()}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm transition hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-600"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>

      {/* Assistant Log (only prominent when there are messages, plus collapsible Try-Saying / Demo Scenarios) */}
      {(feed.length > 0 || showFirstRunHint) && (
        <div className="glass-panel rounded-2xl p-3.5 space-y-2.5">
          {feed.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">Assistant Log</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Audio never stored permanently
                </span>
              </div>
              <div className="glass-sub thin-scroll space-y-2 overflow-y-auto rounded-xl p-2.5 max-h-[220px]">
                {feed.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-white/85 bg-white/85 p-2.5 text-xs space-y-1.5 dark:border-slate-700 dark:bg-slate-900/75"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-medium">
                        {item.engine === 'sarvam'
                          ? `Sarvam (${item.model ?? 'sarvam-105b'})`
                          : 'Built-in Fallback'}{' '}
                        · {LANG_LABEL[item.detectedLanguage]}
                      </span>
                      <span className="tabular-nums">
                        {new Date(item.timestamp).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-slate-900 dark:text-slate-100 leading-snug">
                      &ldquo;{item.spokenText}&rdquo;
                    </p>
                    <div className="flex items-start justify-between gap-2 rounded-md bg-indigo-50/85 px-2 py-1 font-medium text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200">
                      <span>{item.replyText}</span>
                      {onReadAloud && (
                        <button
                          type="button"
                          onClick={() =>
                            onReadAloud(item.replyText, item.detectedLanguage, item.detectedBcp47)
                          }
                          className="shrink-0 inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-700 dark:bg-slate-800 dark:text-indigo-200"
                        >
                          <Volume2 className="h-3 w-3" />
                          Replay
                        </button>
                      )}
                    </div>
                    {item.notUnderstood && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {QUICK_TRY_CHIPS[
                          item.detectedLanguage === 'ta'
                            ? 'ta'
                            : item.detectedLanguage === 'hi'
                              ? 'hi'
                              : 'en'
                        ].map((ex) => (
                          <button
                            key={ex}
                            type="button"
                            onClick={() => {
                              setDraft(ex);
                              onRunTranscript(ex);
                            }}
                            className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-900 hover:bg-amber-100"
                          >
                            {ex}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Try & Demo Scenarios */}
          <details className="text-xs">
            <summary className="cursor-pointer inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              Try saying &amp; Demo Scenarios (EN / தமிழ் / हिन्दी)
            </summary>
            <div className="mt-2 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TRY_CHIPS[activeChipLang].map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => {
                      setDraft(phrase);
                      onRunTranscript(phrase);
                    }}
                    className="rounded-full border border-slate-200 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {TRY_SAYING_CHIPS.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      setDraft(chip.text);
                      onRunTranscript(chip.text);
                    }}
                    disabled={isAnalyzing}
                    className="glass-sub rounded-xl p-2 text-left text-xs hover:border-indigo-300"
                  >
                    <span className="font-bold text-indigo-700 dark:text-indigo-300 mr-1.5">
                      [{chip.langBadge}]
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">{chip.trade}</span>
                  </button>
                ))}
              </div>
            </div>
          </details>
        </div>
      )}
    </section>
  );
}
