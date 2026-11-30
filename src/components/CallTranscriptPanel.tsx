'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Play, Volume2, VolumeX, Sparkles, RotateCcw } from 'lucide-react';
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
}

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
  isAnalyzing: boolean;
  feed: CopilotFeedItem[];
  onRunTranscript: (text: string) => Promise<void>;
  onRunAudio?: (payload: AudioSubmitPayload) => Promise<void>;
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
  isAnalyzing,
  feed,
  onRunTranscript,
  onRunAudio,
}: CallTranscriptPanelProps) {
  const [draft, setDraft] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [volumePct, setVolumePct] = useState(0);
  const [micNotice, setMicNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const finalBufferRef = useRef('');
  const interimRef = useRef('');

  useEffect(() => {
    if (syncedTranscript?.text) {
      finalBufferRef.current = syncedTranscript.text;
      setInterimText('');
      setDraft(syncedTranscript.text);
    }
  }, [syncedTranscript]);

  const cleanupAudioGraph = () => {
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
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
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

    if (blob.size > 0 && onRunAudio) {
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

    if (fallbackText) {
      await onRunTranscript(fallbackText);
    } else {
      setMicNotice('No speech detected. Speak clearly or tap one of the 3 demo samples below.');
    }
  };

  const handleRunManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const combined = `${draft} ${interimText}`.trim();
    if (!combined || isAnalyzing) return;
    setInterimText('');
    await onRunTranscript(combined);
  };

  const handleChipClick = async (chip: TrySayingChip) => {
    if (isAnalyzing) return;
    setIsRecording(false);
    cleanupAudioGraph();
    setInterimText('');
    finalBufferRef.current = chip.text;
    setDraft(chip.text);
    onDetectedLanguageChange?.(detectSpokenLanguage(chip.text));
    await onRunTranscript(chip.text);
  };

  return (
    <section className="glass-panel flex flex-col rounded-2xl overflow-hidden">
      {/* Desk Header */}
      <div className="glass-header-bar flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
        <div>
          <h2 className="text-[15px] font-bold tracking-[-0.01em] text-slate-900">
            Voice &amp; Quote Console
          </h2>
          <p className="text-xs text-slate-600">
            Auto-detects English, Tamil, or Hindi speech
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            title="Auto-detected spoken language"
            className="rounded-lg border border-blue-200/80 bg-blue-50/85 px-2.5 py-1 text-[11px] font-semibold text-blue-700"
          >
            {language === 'auto' ? `Auto · ${LANG_LABEL[detectedLanguage]}` : LANG_LABEL[detectedLanguage]}
          </span>
          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted ? 'Unmute voice reply' : 'Mute voice reply'}
            className="inline-flex items-center gap-1 rounded-lg border border-white/85 bg-white/75 px-2.5 py-1 text-xs font-medium text-slate-800 transition hover:bg-white"
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-600" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-blue-600" />
            )}
            <span>{isMuted ? 'Muted' : 'Voice On'}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3.5 p-4">
        {/* Mic & Language Control Bar */}
        <div className="glass-sub flex flex-wrap items-center justify-between gap-2 rounded-xl p-2">
          <div className="inline-flex rounded-lg bg-white/80 p-0.5 border border-white/90">
            {LOCALE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onLanguageChange(opt.value)}
                title={opt.title}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  language === opt.value
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {!isRecording ? (
            <button
              type="button"
              onClick={handleStartMic}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300/80 bg-red-500/15 px-3.5 py-1.5 text-xs font-semibold text-red-700 shadow-[0_4px_14px_rgba(220,38,38,0.14),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-md transition hover:bg-red-500/25 hover:border-red-400/90 active:scale-[0.98] disabled:opacity-50"
            >
              <Mic className="h-3.5 w-3.5 text-red-600" />
              Start Mic
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopAndRun}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/70 bg-red-600/85 px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_4px_16px_rgba(220,38,38,0.28),inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-md transition hover:bg-red-600 active:scale-[0.98]"
            >
              <MicOff className="h-3.5 w-3.5" />
              Stop &amp; Run
            </button>
          )}
        </div>

        {/* Live Web Audio Visualizer */}
        {isRecording && (
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 backdrop-blur-md px-3.5 py-2.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-blue-900">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-600 animate-pulse" />
                Listening… speak naturally
              </span>
              <span className="tabular-nums">{volumePct}%</span>
            </div>
            <div className="mt-2 flex h-6 items-end gap-1" aria-hidden="true">
              {EQUALIZER_WEIGHTS.map((weight, idx) => {
                const heightPct = Math.max(18, Math.min(100, Math.round(volumePct * weight + 14)));
                return (
                  <span
                    key={idx}
                    className="flex-1 rounded-full bg-blue-600 transition-all duration-75"
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {micNotice && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-900">
            {micNotice}
          </div>
        )}

        {/* Editable Transcript Box */}
        <form onSubmit={handleRunManual} className="space-y-2">
          <textarea
            rows={3}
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
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                const combined = `${draft} ${interimText}`.trim();
                if (combined && !isAnalyzing) {
                  setInterimText('');
                  onRunTranscript(combined);
                }
              }
            }}
            placeholder="Speak or type in English, தமிழ், or हिन्दी…"
            className="w-full rounded-xl border border-white/85 bg-white/70 px-3 py-2.5 text-[13px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white/90 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">Ctrl/Cmd + Enter to run</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  finalBufferRef.current = '';
                  setInterimText('');
                  setDraft('');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-white/85 bg-white/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-white"
              >
                <RotateCcw className="h-3 w-3" />
                Clear
              </button>
              <button
                type="submit"
                disabled={isAnalyzing || (!draft.trim() && !interimText.trim())}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5" />
                {isAnalyzing ? 'Analyzing…' : 'Run Quote'}
              </button>
            </div>
          </div>
        </form>

        {/* 3 Built-in Multilingual Samples */}
        <div className="space-y-2 border-t border-white/70 pt-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              Multilingual Live Scenarios
            </span>
            <span className="text-[11px] text-slate-500">Tap to run</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {TRY_SAYING_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => handleChipClick(chip)}
                disabled={isAnalyzing}
                className="glass-sub group rounded-xl p-2.5 text-left transition hover:border-blue-300 hover:bg-white/85 disabled:opacity-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-blue-500/10 px-1.5 py-0.5 text-[11px] font-bold text-blue-700">
                      {chip.langBadge}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 group-hover:text-blue-700">
                      {chip.trade}
                    </span>
                  </div>
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/90 border border-slate-200 text-slate-600 transition group-hover:border-blue-600 group-hover:bg-blue-600 group-hover:text-white">
                    <Play className="h-2.5 w-2.5 fill-current" />
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-snug text-slate-600">{chip.text}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Copilot Reply Feed */}
        <div className="space-y-2 border-t border-white/70 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">Copilot Log</span>
            {feed.length > 0 && (
              <span className="text-[11px] text-slate-500 tabular-nums">
                {feed.length} {feed.length === 1 ? 'entry' : 'entries'}
              </span>
            )}
          </div>
          <div className="glass-sub thin-scroll space-y-2 overflow-y-auto rounded-xl p-2.5 min-h-[128px] max-h-[240px]">
            {feed.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Record audio, type a request, or tap a scenario above.
              </p>
            ) : (
              feed.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-white/85 bg-white/80 p-2.5 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-medium">
                      {item.engine === 'gemini' ? 'Gemini Audio' : 'Built-in Engine'} ·{' '}
                      {LANG_LABEL[item.detectedLanguage]}
                    </span>
                    <span className="tabular-nums">
                      {new Date(item.timestamp).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-slate-900 leading-snug">&ldquo;{item.spokenText}&rdquo;</p>
                  <p className="rounded-md bg-blue-50/85 px-2 py-1 font-medium text-blue-900">
                    {item.replyText}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
