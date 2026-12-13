'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, ChevronRight, Mic, MicOff, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { detectSpokenLanguage } from '@/lib/fallbackParser';

export type SpeechLocaleChoice = 'auto' | 'en-IN' | 'ta-IN' | 'hi-IN';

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
  engine: 'gemini' | 'fallback';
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

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}
interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface AudioSubmitPayload {
  audioBase64: string;
  mimeType: string;
  fallbackTranscript: string;
}

interface CallTranscriptPanelProps {
  language: SpeechLocaleChoice;
  onLanguageChange: (lang: SpeechLocaleChoice) => void;
  detectedLanguage: 'en' | 'ta' | 'hi' | 'mixed';
  onDetectedLanguageChange?: (lang: 'en' | 'ta' | 'hi' | 'mixed') => void;
  syncedTranscript?: { text: string; id: number } | null;
  isMuted: boolean;
  onToggleMute: () => void;
  sarvamApiKey?: string;
  onReadAloud?: (text: string, lang: 'en' | 'ta' | 'hi' | 'mixed') => void;
  isAnalyzing: boolean;
  feed: CopilotFeedItem[];
  onRunTranscript: (text: string) => Promise<void>;
  onRunAudio?: (payload: AudioSubmitPayload) => Promise<void>;
  quoteLineCount?: number;
  quoteTotalFormatted?: string;
  onContinueToQuote?: () => void;
}

const LANG_LABEL: Record<'en' | 'ta' | 'hi' | 'mixed', string> = {
  en: 'English',
  ta: 'Tamil',
  hi: 'Hindi',
  mixed: 'Mixed (EN/TA/HI)',
};

const LOCALE_OPTIONS: { value: SpeechLocaleChoice; label: string; title: string }[] = [
  { value: 'auto', label: 'Auto', title: 'Auto-detect spoken language' },
  { value: 'en-IN', label: 'EN', title: 'Lock browser speech to English (India)' },
  { value: 'ta-IN', label: 'TA', title: 'Lock browser speech to Tamil (India)' },
  { value: 'hi-IN', label: 'HI', title: 'Lock browser speech to Hindi (India)' },
];

function resolveRecognitionLocale(
  choice: SpeechLocaleChoice,
  detected: 'en' | 'ta' | 'hi' | 'mixed'
): 'en-IN' | 'ta-IN' | 'hi-IN' {
  if (choice !== 'auto') return choice;
  if (detected === 'ta') return 'ta-IN';
  if (detected === 'hi') return 'hi-IN';
  if (typeof navigator !== 'undefined' && navigator.language) {
    const nav = navigator.language.toLowerCase();
    if (nav.startsWith('ta')) return 'ta-IN';
    if (nav.startsWith('hi')) return 'hi-IN';
  }
  return 'en-IN';
}

const EQUALIZER_WEIGHTS = [0.4, 0.72, 0.55, 0.95, 0.68, 1, 0.78, 0.48, 0.88, 0.62, 0.84, 0.44];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

export default function CallTranscriptPanel({
  language,
  onLanguageChange,
  detectedLanguage,
  onDetectedLanguageChange,
  syncedTranscript,
  isMuted,
  onToggleMute,
  sarvamApiKey,
  onReadAloud,
  isAnalyzing,
  feed,
  onRunTranscript,
  onRunAudio,
  quoteLineCount = 0,
  quoteTotalFormatted,
  onContinueToQuote,
}: CallTranscriptPanelProps) {
  const [inputMode, setInputMode] = useState<'sarvam' | 'wispr'>('sarvam');
  const [draft, setDraft] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [volumePct, setVolumePct] = useState(0);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [showFirstRunHint, setShowFirstRunHint] = useState(true);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const recordTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const finalBufferRef = useRef('');
  const interimRef = useRef('');

  const chronologicalFeed = useMemo(() => [...feed].reverse(), [feed]);

  useEffect(() => {
    if (syncedTranscript?.text) {
      finalBufferRef.current = syncedTranscript.text;
      setInterimText('');
      setDraft(syncedTranscript.text);
    }
  }, [syncedTranscript]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chronologicalFeed.length, isAnalyzing, isTranscribing]);

  const cleanupAudioGraph = () => {
    if (recordTimerRef.current !== null) {
      window.clearTimeout(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop error
      }
      recognitionRef.current = null;
    }
    setVolumePct(0);
  };

  useEffect(() => {
    return () => {
      cleanupAudioGraph();
    };
  }, []);

  const startParallelSpeechRecognition = (choice: SpeechLocaleChoice) => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.lang = resolveRecognitionLocale(choice, detectedLanguage);
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0]?.transcript ?? '';
          if (event.results[i].isFinal) {
            finalBufferRef.current = `${finalBufferRef.current} ${chunk}`.trim();
          } else {
            interim += chunk;
          }
        }
        interimRef.current = interim.trim();
        setDraft(finalBufferRef.current);
        setInterimText(interimRef.current);
        const liveCombined = `${finalBufferRef.current} ${interimRef.current}`.trim();
        if (liveCombined && onDetectedLanguageChange) {
          onDetectedLanguageChange(detectSpokenLanguage(liveCombined));
        }
      };
      rec.onerror = () => {
        // Silent — MediaRecorder is primary
      };
      rec.start();
      recognitionRef.current = rec;
    } catch {
      // Ignore if SpeechRecognition unavailable
    }
  };

  const handleStartMic = async () => {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicNotice('Microphone capture is not supported in this browser.');
      return;
    }

    setMicNotice(null);
    finalBufferRef.current = '';
    interimRef.current = '';
    setDraft('');
    setInterimText('');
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

      const mimeType =
        typeof MediaRecorder !== 'undefined' &&
        MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';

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
      setIsRecording(true);

      // Cap recordings at 25s
      recordTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          setMicNotice('25s recording limit reached — transcribing...');
          handleStopAndRun();
        }
      }, MAX_RECORDING_MS);

      startParallelSpeechRecognition(language);
    } catch (err) {
      cleanupAudioGraph();
      const msg = err instanceof Error ? err.message : '';
      if (/denied|permission|NotAllowedError/i.test(msg)) {
        setMicNotice(
          'Microphone permission denied. Allow mic access in browser settings or use the text box / 3 demo samples below.'
        );
      } else {
        setMicNotice('Could not start microphone. Type or tap a demo sample below.');
      }
    }
  };

  const handleStopAndRun = async () => {
    setIsRecording(false);
    const recorder = mediaRecorderRef.current;

    const fallbackText = `${finalBufferRef.current} ${interimRef.current}`.trim();
    if (fallbackText) setDraft(fallbackText);
    setInterimText('');

    if (!recorder || recorder.state === 'inactive') {
      cleanupAudioGraph();
      if (fallbackText) await onRunTranscript(fallbackText);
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

    if (blob.size > 0) {
      // 1. Try Sarvam STT (/api/stt) first
      try {
        setIsTranscribing(true);
        const fd = new FormData();
        fd.append('file', blob, mimeType.includes('mp4') ? 'recording.mp4' : 'recording.webm');
        fd.append(
          'language_code',
          language === 'auto' ? 'unknown' : language
        );
        const sttHeaders: Record<string, string> = {};
        if (sarvamApiKey?.trim()) {
          sttHeaders['x-sarvam-api-key'] = sarvamApiKey.trim();
        }
        const sttRes = await fetch('/api/stt', {
          method: 'POST',
          headers: sttHeaders,
          body: fd,
        });
        const sttData = (await sttRes.json()) as {
          ok?: boolean;
          fallback?: boolean;
          transcript?: string;
        };
        if (sttData.ok && sttData.transcript) {
          finalBufferRef.current = sttData.transcript;
          setDraft(sttData.transcript);
          onDetectedLanguageChange?.(detectSpokenLanguage(sttData.transcript));
          setMicNotice('Transcript ready — review/edit and press Enter or Run Quote.');
          textareaRef.current?.focus();
          return;
        }
      } catch {
        // Fall through to Gemini audio / SpeechRecognition
      } finally {
        setIsTranscribing(false);
      }

      // 2. Fallback to Gemini multimodal audio
      if (onRunAudio) {
        try {
          const audioBase64 = await blobToBase64(blob);
          await onRunAudio({
            audioBase64,
            mimeType,
            fallbackTranscript: fallbackText,
          });
          return;
        } catch {
          // Fall through to transcript
        }
      }
    }

    if (fallbackText) {
      finalBufferRef.current = fallbackText;
      setDraft(fallbackText);
      setMicNotice('Browser transcript ready — edit if needed and press Enter.');
      textareaRef.current?.focus();
    } else {
      setMicNotice('No speech detected. Speak clearly or tap a sample below.');
    }
  };

  const submitDraft = async () => {
    const combined = `${draft} ${interimText}`.trim();
    if (!combined || isAnalyzing) return;
    finalBufferRef.current = '';
    setInterimText('');
    setDraft('');
    setMicNotice(null);
    await onRunTranscript(combined);
  };

  const handleRunManual = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitDraft();
  };

  const handleQuickPrompt = async (phrase: string) => {
    if (isAnalyzing) return;
    setIsRecording(false);
    cleanupAudioGraph();
    setMicNotice(null);
    onDetectedLanguageChange?.(detectSpokenLanguage(phrase));
    await onRunTranscript(phrase);
  };

  const handleSwitchInputMode = (mode: 'sarvam' | 'wispr') => {
    setInputMode(mode);
    if (mode === 'wispr') {
      if (isRecording) {
        setIsRecording(false);
        try {
          mediaRecorderRef.current?.stop();
        } catch {
          // ignore
        }
        cleanupAudioGraph();
      }
      setMicNotice(null);
      window.setTimeout(() => textareaRef.current?.focus(), 0);
    }
  };

  const activeChipLang: 'en' | 'ta' | 'hi' =
    language === 'ta-IN' || detectedLanguage === 'ta'
      ? 'ta'
      : language === 'hi-IN' || detectedLanguage === 'hi'
      ? 'hi'
      : 'en';

  const hasText = Boolean(draft.trim() || interimText.trim());

  return (
    <section className="glass-panel flex flex-col rounded-2xl overflow-hidden lg:h-[calc(100vh-168px)] min-h-[500px]">
      {/* ChatGPT-style Copilot Header */}
      <div className="glass-header-bar flex flex-wrap items-center justify-between gap-2 px-4 py-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_6px_16px_rgba(79,70,229,0.38),inset_0_1px_0_rgba(255,255,255,0.4)]">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-bold tracking-tight text-slate-900">
                BolQuote Chat
              </h2>
              <span
                title="Auto-detected spoken language"
                className="rounded-full border border-indigo-200/90 bg-gradient-to-r from-blue-500/15 to-violet-500/15 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700"
              >
                {language === 'auto'
                  ? `Auto · ${LANG_LABEL[detectedLanguage]}`
                  : LANG_LABEL[detectedLanguage]}
              </span>
            </div>
            <p className="text-[11px] text-slate-600">
              Speak or type in English, தமிழ், or हिन्दी
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          title={isMuted ? 'Enable Voice Reply' : 'Disable Voice Reply'}
          className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
            isMuted
              ? 'neu-btn text-slate-700'
              : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-[0_4px_12px_rgba(79,70,229,0.3)]'
          }`}
        >
          {isMuted ? (
            <VolumeX className="h-3.5 w-3.5 text-slate-500" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-white" />
          )}
          <span>{isMuted ? 'Voice OFF' : 'Voice ON'}</span>
        </button>
      </div>

      {/* Scrollable Chat Thread */}
      <div className="thin-scroll flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {chronologicalFeed.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-2 py-6">
            <div className="mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/90 bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_14px_34px_-6px_rgba(79,70,229,0.52),inset_0_1px_0_rgba(255,255,255,0.55)]">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="bg-gradient-to-r from-slate-900 via-indigo-900 to-blue-800 dark:from-white dark:via-indigo-200 dark:to-sky-300 bg-clip-text text-lg font-extrabold tracking-tight text-transparent">
              What quote are we building today?
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed max-w-md">
              Ask in English, தமிழ், or हिन्दी — I&apos;ll extract items, calculate GST, guard your margin, and prep WhatsApp.
            </p>

            {showFirstRunHint && (
              <div className="mt-3.5 inline-flex items-center gap-2 rounded-full border border-indigo-200/90 bg-gradient-to-r from-blue-50/90 to-indigo-50/90 px-3.5 py-1 text-[11px] font-medium text-indigo-900 shadow-sm">
                <span>
                  Try: &ldquo;Quote for Surya: 1 3kW solar rooftop&rdquo;
                </span>
                <button
                  type="button"
                  aria-label="Dismiss hint"
                  onClick={() => setShowFirstRunHint(false)}
                  className="rounded-full px-1 font-bold text-indigo-700 hover:bg-indigo-100"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 max-w-2xl">
              {QUICK_TRY_CHIPS[activeChipLang].map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => handleQuickPrompt(phrase)}
                  className="neu-btn rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:text-indigo-700 disabled:opacity-50"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {chronologicalFeed.map((item) => (
              <div key={item.id} className="space-y-2.5">
                {/* User Message Bubble (Right) */}
                <div className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-br-sm border border-indigo-300/45 bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 px-3.5 py-2.5 text-xs text-white shadow-[0_10px_24px_-6px_rgba(79,70,229,0.48),inset_0_1px_0_rgba(255,255,255,0.34)]">
                    <p className="leading-relaxed whitespace-pre-wrap">{item.spokenText}</p>
                    <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] text-indigo-100/95 tabular-nums">
                      <span>{LANG_LABEL[item.detectedLanguage]}</span>
                      <span>·</span>
                      <span>
                        {new Date(item.timestamp).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Assistant Message Row (Left) */}
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-indigo-200/80 bg-gradient-to-br from-blue-500/15 to-violet-500/15 text-indigo-600 shadow-sm">
                    <Sparkles className="h-3 w-3" />
                  </span>
                  <div className="glass-sub max-w-[88%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs text-slate-800 space-y-2">
                    <p className="leading-relaxed text-slate-900 font-medium">{item.replyText}</p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] font-medium text-slate-500">
                        {item.engine === 'gemini' ? 'Gemini' : 'Built-in'} ·{' '}
                        {LANG_LABEL[item.detectedLanguage]}
                      </span>
                      {onReadAloud && (
                        <button
                          type="button"
                          onClick={() => onReadAloud(item.replyText, item.detectedLanguage)}
                          title="Read Aloud"
                          className="neu-btn inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold text-blue-700"
                        >
                          <Volume2 className="h-3 w-3" />
                          Read Aloud
                        </button>
                      )}
                    </div>

                    {item.notUnderstood && (
                      <div className="flex flex-wrap gap-1 border-t border-white/70 pt-2">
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
                            onClick={() => handleQuickPrompt(ex)}
                            className="rounded-full border border-amber-200 bg-amber-50/90 px-2 py-0.5 text-[10px] font-medium text-amber-900 hover:bg-amber-100"
                          >
                            {ex}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {/* Live Thinking / Transcribing Bubble */}
            {(isAnalyzing || isTranscribing) && (
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/90 bg-white/80 text-blue-600 shadow-sm">
                  <Sparkles className="h-3 w-3 animate-pulse" />
                </span>
                <div className="glass-sub inline-flex items-center gap-2 rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs font-medium text-slate-700">
                  <span>{isTranscribing ? 'Transcribing audio…' : 'Updating quote & margin…'}</span>
                  <span className="inline-flex gap-1" aria-hidden="true">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce" />
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
        <div ref={chatBottomRef} />
      </div>

      {/* Bottom Floating ChatGPT-style Composer */}
      <div className="border-t border-white/75 bg-white/30 px-3.5 py-3 space-y-2 shrink-0 backdrop-blur-md">
        {chronologicalFeed.length > 0 && quoteLineCount > 0 && onContinueToQuote && (
          <div className="glass-sub flex flex-wrap items-center justify-between gap-2 rounded-xl border-indigo-200/80 px-3 py-2">
            <div className="text-xs font-semibold text-slate-800">
              Quote generated:{' '}
              <span className="font-bold text-indigo-700 tabular-nums">
                {quoteLineCount} {quoteLineCount === 1 ? 'item' : 'items'}
                {quoteTotalFormatted ? ` · ${quoteTotalFormatted}` : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={onContinueToQuote}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white shadow-[0_6px_16px_-3px_rgba(79,70,229,0.42)] transition hover:brightness-110 active:scale-[0.98]"
            >
              <span>Review Line Items</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {isRecording && (
          <div className="rounded-xl border border-rose-200/90 bg-gradient-to-r from-rose-50/90 via-indigo-50/80 to-blue-50/85 backdrop-blur-md px-3 py-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-rose-900">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-600 animate-pulse" />
                Listening… speak naturally
              </span>
              <span className="tabular-nums">{volumePct}%</span>
            </div>
            <div className="mt-1.5 flex h-5 items-end gap-1" aria-hidden="true">
              {EQUALIZER_WEIGHTS.map((weight, idx) => {
                const heightPct = Math.max(18, Math.min(100, Math.round(volumePct * weight + 14)));
                return (
                  <span
                    key={idx}
                    className="flex-1 rounded-full bg-gradient-to-t from-blue-600 via-indigo-500 to-rose-500 transition-all duration-75"
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {inputMode === 'wispr' && !isRecording && (
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/75 px-3 py-1.5 text-[11px] font-medium text-blue-900">
            Dictate directly with Wispr Flow, then press Enter
          </div>
        )}

        {micNotice && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-1.5 text-[11px] font-medium text-amber-900">
            {micNotice}
          </div>
        )}

        {/* Follow-up Suggestion Chips when chat is active */}
        {chronologicalFeed.length > 0 && (
          <div className="thin-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_TRY_CHIPS[activeChipLang].map((phrase) => (
              <button
                key={phrase}
                type="button"
                disabled={isAnalyzing}
                onClick={() => handleQuickPrompt(phrase)}
                className="neu-btn shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-700 disabled:opacity-50"
              >
                {phrase}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={handleRunManual}
          className="neu-input rounded-2xl p-2 focus-within:bg-white/95 dark:focus-within:bg-slate-900/95 focus-within:border-indigo-500 focus-within:shadow-[inset_1px_1px_3px_rgba(15,23,42,0.05),0_0_0_3px_rgba(99,102,241,0.18)]"
        >
          <textarea
            ref={textareaRef}
            rows={2}
            aria-label="Spoken or typed quote command"
            value={interimText ? `${draft} ${interimText}`.trim() : draft}
            onChange={(e) => {
              const val = e.target.value;
              finalBufferRef.current = val;
              setInterimText('');
              setDraft(val);
              if (val.trim() && onDetectedLanguageChange) {
                onDetectedLanguageChange(detectSpokenLanguage(val));
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitDraft();
              }
            }}
            placeholder={
              inputMode === 'wispr'
                ? 'Dictate directly with Wispr Flow, then press Enter…'
                : 'Message BolQuote AI in English, தமிழ், or हिन्दी…'
            }
            className="w-full resize-none bg-transparent px-2 py-1 text-[13px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />

          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <div
                role="group"
                aria-label="Voice input mode"
                className="neu-track inline-flex rounded-lg p-0.5 text-[10px] font-bold"
              >
                <button
                  type="button"
                  onClick={() => handleSwitchInputMode('sarvam')}
                  className={`rounded-md px-2 py-1 transition ${
                    inputMode === 'sarvam'
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-indigo-700'
                  }`}
                >
                  Sarvam Mic
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchInputMode('wispr')}
                  className={`rounded-md px-2 py-1 transition ${
                    inputMode === 'wispr'
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-indigo-700'
                  }`}
                >
                  Wispr Flow
                </button>
              </div>

              <div className="neu-track inline-flex rounded-lg p-0.5">
                {LOCALE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onLanguageChange(opt.value)}
                    title={opt.title}
                    className={`rounded-md px-1.5 py-1 text-[10px] font-semibold transition ${
                      language === opt.value
                        ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-indigo-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {hasText && (
                <button
                  type="button"
                  onClick={() => {
                    finalBufferRef.current = '';
                    setInterimText('');
                    setDraft('');
                  }}
                  title="Clear message"
                  aria-label="Clear message"
                  className="neu-btn inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}

              {inputMode === 'sarvam' &&
                (!isRecording ? (
                  <button
                    type="button"
                    onClick={handleStartMic}
                    disabled={isAnalyzing || isTranscribing}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-rose-300/90 bg-gradient-to-b from-red-500/20 to-rose-500/15 px-3 text-xs font-semibold text-red-700 shadow-[0_6px_16px_rgba(225,29,72,0.18),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-md transition hover:from-red-500/30 hover:to-rose-500/25 hover:border-rose-400 active:scale-[0.98] disabled:opacity-50"
                  >
                    <Mic className="h-3.5 w-3.5 text-red-600" />
                    <span>{isTranscribing ? 'Transcribing…' : 'Start Mic'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopAndRun}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-red-400/70 bg-gradient-to-r from-red-600 to-rose-600 px-3 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(225,29,72,0.35),inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-md transition hover:brightness-110 active:scale-[0.98]"
                  >
                    <MicOff className="h-3.5 w-3.5" />
                    <span>Stop &amp; Transcribe</span>
                  </button>
                ))}

              <button
                type="submit"
                aria-label="Run Quote"
                title="Send (Enter)"
                disabled={isAnalyzing || !hasText}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-[0_6px_16px_rgba(79,70,229,0.38),inset_0_1px_0_rgba(255,255,255,0.35)] transition hover:brightness-110 active:scale-[0.96] disabled:opacity-35"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
