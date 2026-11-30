'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Play, Volume2, VolumeX, Sparkles } from 'lucide-react';

export interface TrySayingChip {
  id: string;
  trade: string;
  text: string;
}

export const TRY_SAYING_CHIPS: TrySayingChip[] = [
  {
    id: 'chip-en-solar',
    trade: 'English · Solar 3kW',
    text: 'Quote for Surya Avadi: 1 3kW solar rooftop system and installation commissioning, check margin at 205000 all in',
  },
  {
    id: 'chip-ta-cctv',
    trade: 'தமிழ் · CCTV & Cable',
    text: 'கார்த்திக் அம்பத்தூர்: 2 சிசிடிவி கேமரா சுவிட்ச்போர்டு செட்டப் மற்றும் 50 மீட்டர் கேபிள் கொட்டேஷன் போடுங்க',
  },
  {
    id: 'chip-hi-b2b',
    trade: 'हिन्दी · B2B 90k IGST',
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
  language: 'en-IN' | 'ta-IN' | 'hi-IN';
  onLanguageChange: (lang: 'en-IN' | 'ta-IN' | 'hi-IN') => void;
  detectedLanguage: 'en' | 'ta' | 'hi' | 'mixed';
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

  const startParallelSpeechRecognition = (langCode: 'en-IN' | 'ta-IN' | 'hi-IN') => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.lang = langCode;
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

      // Live Web Audio API volume bar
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

      // MediaRecorder (audio/webm with audio/mp4 fallback)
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

      // Single clean SpeechRecognition session as zero-key fallback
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
    await onRunTranscript(chip.text);
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Voice &amp; Quote Console
          </h2>
          <p className="text-xs text-slate-500">
            Speak in English, Tamil, or Hindi — auto-detected.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
            {LANG_LABEL[detectedLanguage]}
          </span>
          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted ? 'Unmute voice reply' : 'Mute voice reply'}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-600" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-emerald-600" />
            )}
            {isMuted ? 'Muted' : 'Voice On'}
          </button>
        </div>
      </div>

      {/* Fallback speech hint + Mic controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {(['en-IN', 'ta-IN', 'hi-IN'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onLanguageChange(code)}
              title="Fallback browser speech language (Gemini auto-detects)"
              className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                language === code
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white'
              }`}
            >
              {code}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {!isRecording ? (
            <button
              type="button"
              onClick={handleStartMic}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Mic className="h-3.5 w-3.5" />
              Start Mic
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopAndRun}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white animate-pulse hover:bg-rose-700"
            >
              <MicOff className="h-3.5 w-3.5" />
              Stop &amp; Run
            </button>
          )}
        </div>
      </div>

      {/* Live Web Audio Volume Bar */}
      {isRecording && (
        <div className="space-y-1 rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-800">
            <span>Recording audio… speak naturally</span>
            <span>{volumePct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-100">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-75"
              style={{ width: `${Math.max(6, volumePct)}%` }}
            />
          </div>
        </div>
      )}

      {micNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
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
            finalBufferRef.current = e.target.value;
            setInterimText('');
            setDraft(e.target.value);
          }}
          placeholder='Speak or type in English, தமிழ், or हिन्दी…'
          className="w-full rounded-lg border border-slate-300 p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              finalBufferRef.current = '';
              setInterimText('');
              setDraft('');
            }}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Clear
          </button>
          <button
            type="submit"
            disabled={isAnalyzing || (!draft.trim() && !interimText.trim())}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {isAnalyzing ? 'Analyzing…' : 'Run'}
          </button>
        </div>
      </form>

      {/* 3 Built-in Multilingual Samples (EN + TA + HI) */}
      <div className="space-y-1.5 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
          3 Built-in Multilingual Demos (EN · தமிழ் · हिन्दी)
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {TRY_SAYING_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => handleChipClick(chip)}
              disabled={isAnalyzing}
              className="rounded-lg border border-indigo-200 bg-indigo-50/30 p-2 text-left transition hover:border-indigo-400 hover:bg-indigo-50/70 disabled:opacity-50"
            >
              <span className="inline-block rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-800">
                {chip.trade}
              </span>
              <p className="mt-1 text-xs text-slate-700 leading-snug">{chip.text}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Copilot Reply Feed */}
      <div className="space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 min-h-[140px] max-h-[260px]">
        {feed.length === 0 ? (
          <p className="py-5 text-center text-xs text-slate-400">
            Click Start Mic to record, or tap any demo sample above.
          </p>
        ) : (
          feed.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs space-y-1"
            >
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>
                  {item.engine} · {LANG_LABEL[item.detectedLanguage]}
                </span>
                <span>
                  {new Date(item.timestamp).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p className="font-medium text-slate-800">&ldquo;{item.spokenText}&rdquo;</p>
              <p className="text-indigo-700 font-medium">{item.replyText}</p>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
