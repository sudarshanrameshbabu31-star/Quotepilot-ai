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
    id: 'chip-electrical',
    trade: 'Electrical',
    text: 'Quote for Surya Avadi: 3BHK wiring full, 2.5 mm for lights, 4 mm for AC, labour 180 per point, add 15% margin, GST extra',
  },
  {
    id: 'chip-solar',
    trade: 'Solar EPC',
    text: 'Quote for Surya Tambaram: 1 5kW turnkey solar system, check margin at 260000 all in',
  },
  {
    id: 'chip-plumbing',
    trade: 'Plumbing',
    text: 'Quote for Lakshmi Residences: 2 bathroom pipeline jobs, 1 overhead tank installation, add travel 600',
  },
  {
    id: 'chip-b2b',
    trade: 'B2B Factory · IGST',
    text: 'Quote for Kaveri Auto Parts: 10 industrial lithium battery packs and 1 battery rack installation, customer wants 420000 all in, check my margin',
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

interface CallTranscriptPanelProps {
  language: 'en-IN' | 'ta-IN' | 'hi-IN';
  onLanguageChange: (lang: 'en-IN' | 'ta-IN' | 'hi-IN') => void;
  detectedLanguage: 'en' | 'ta' | 'hi' | 'mixed';
  isMuted: boolean;
  onToggleMute: () => void;
  isAnalyzing: boolean;
  feed: CopilotFeedItem[];
  onRunTranscript: (text: string) => Promise<void>;
}

const LANG_LABEL: Record<'en' | 'ta' | 'hi' | 'mixed', string> = {
  en: 'English',
  ta: 'Tamil',
  hi: 'Hindi',
  mixed: 'Mixed (EN/TA/HI)',
};

export default function CallTranscriptPanel({
  language,
  onLanguageChange,
  detectedLanguage,
  isMuted,
  onToggleMute,
  isAnalyzing,
  feed,
  onRunTranscript,
}: CallTranscriptPanelProps) {
  const [draft, setDraft] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);

  const shouldStayListeningRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const finalBufferRef = useRef('');

  useEffect(() => {
    return () => {
      shouldStayListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore unmount stop error
        }
      }
    };
  }, []);

  const startRecognitionSession = (langCode: 'en-IN' | 'ta-IN' | 'hi-IN') => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      shouldStayListeningRef.current = false;
      setIsListening(false);
      setMicNotice(
        'Browser speech recognition requires Chrome or Edge with an internet connection. You can type or tap a "Try saying" chip below.'
      );
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = langCode;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0]?.transcript ?? '';
        if (event.results[i].isFinal) {
          finalBufferRef.current = `${finalBufferRef.current} ${chunk}`.trim();
        } else {
          interim += chunk;
        }
      }
      setDraft(finalBufferRef.current);
      setInterimText(interim.trim());
    };

    recognition.onerror = (evt) => {
      const err = evt.error ?? '';
      if (
        shouldStayListeningRef.current &&
        (err === 'no-speech' || err === 'network' || err === 'aborted')
      ) {
        return; // onend will auto-restart while user hasn't tapped Stop
      }
      shouldStayListeningRef.current = false;
      setIsListening(false);
      setMicNotice(`Mic stopped (${err || 'error'}). Tap Start Mic to resume.`);
    };

    recognition.onend = () => {
      if (shouldStayListeningRef.current) {
        try {
          recognition.start();
        } catch {
          shouldStayListeningRef.current = false;
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
      setMicNotice(null);
    } catch {
      shouldStayListeningRef.current = false;
      setIsListening(false);
      setMicNotice('Could not start microphone. Check browser permissions.');
    }
  };

  const handleStartMic = () => {
    finalBufferRef.current = draft.trim();
    setInterimText('');
    shouldStayListeningRef.current = true;
    startRecognitionSession(language);
  };

  const handleStopAndRun = async () => {
    shouldStayListeningRef.current = false;
    setIsListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop error
      }
    }
    const combined = `${draft} ${interimText}`.trim();
    setInterimText('');
    finalBufferRef.current = combined;
    setDraft(combined);
    if (combined) {
      await onRunTranscript(combined);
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
    shouldStayListeningRef.current = false;
    setIsListening(false);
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
            Speak the Quote
          </h2>
          <p className="text-xs text-slate-500">
            Tap mic, speak through pauses, then tap Stop to run.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
            Detected language: {LANG_LABEL[detectedLanguage]}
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

      {/* Language Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {(['en-IN', 'ta-IN', 'hi-IN'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onLanguageChange(code)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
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
          {!isListening ? (
            <button
              type="button"
              onClick={handleStartMic}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Mic className="h-3.5 w-3.5" />
              Start Mic
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopAndRun}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white animate-pulse hover:bg-rose-700"
            >
              <MicOff className="h-3.5 w-3.5" />
              Stop &amp; Run
            </button>
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-500">
        Voice needs Chrome or Edge and an internet connection. Nothing runs until you tap Stop or Run.
      </p>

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
          placeholder='Speak or type: e.g. "Quote for Surya Avadi: 3BHK wiring full, labour 180 per point, add 15% margin, GST extra"'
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
            Clear box
          </button>
          <button
            type="submit"
            disabled={isAnalyzing || (!draft.trim() && !interimText.trim())}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {isAnalyzing ? 'Running...' : 'Run'}
          </button>
        </div>
      </form>

      {/* 4 Multi-Trade Try Saying Chips */}
      <div className="space-y-1.5 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
          Try saying (fills box &amp; runs parser)
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {TRY_SAYING_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => handleChipClick(chip)}
              disabled={isAnalyzing}
              className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 disabled:opacity-50"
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
      <div className="space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 min-h-[160px] max-h-[280px]">
        {feed.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Tap any &ldquo;Try saying&rdquo; chip or speak into the mic to build a quote.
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
