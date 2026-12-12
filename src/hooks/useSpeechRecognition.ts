import { useCallback, useEffect, useRef, useState } from 'react';
import { stripWakePhrase } from '../agent';

/**
 * Thin wrapper over the Web Speech API. Types are declared locally because
 * SpeechRecognition is still vendor-prefixed and missing from many TS DOM libs.
 */

interface SRAlternative {
  transcript: string;
  confidence: number;
}
interface SRResult {
  isFinal: boolean;
  length: number;
  [index: number]: SRAlternative;
}
interface SRResultList {
  length: number;
  [index: number]: SRResult;
}
interface SREvent {
  resultIndex: number;
  results: SRResultList;
}
interface SRErrorEvent {
  error: string;
}
interface SRInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SRConstructor = new () => SRInstance;

function getConstructor(): SRConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SRConstructor; webkitSpeechRecognition?: SRConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERROR_TEXT: Record<string, string> = {
  'not-allowed': 'Microphone permission was denied. Allow the mic, or type / dictate with Wispr Flow.',
  'service-not-allowed': 'Speech recognition is blocked in this browser. Type or dictate with Wispr Flow.',
  'audio-capture': 'No microphone was found on this device.',
  network: 'Browser speech recognition needs internet. Type or dictate with Wispr Flow - the agent itself works offline.',
  'no-speech': 'No speech heard. Tap the mic and try again.',
};

export interface SpeechRecognitionState {
  supported: boolean;
  listening: boolean;
  awake: boolean;
  interim: string;
  error: string | null;
  toggle: () => void;
  stop: () => void;
}

export interface SpeechRecognitionOptions {
  wakeMode?: boolean;
  onWake?: () => void;
}

const AWAKE_WINDOW_MS = 12000;

/**
 * @param onFinal called once per finished utterance with its text and confidence (0..1, 0 when unknown)
 */
export function useSpeechRecognition(
  lang: string,
  onFinal: (text: string, confidence: number) => void,
  options: SpeechRecognitionOptions = {},
): SpeechRecognitionState {
  const { wakeMode = false, onWake } = options;
  const [listening, setListening] = useState(false);
  const [awake, setAwake] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SRInstance | null>(null);
  const wantWakeRef = useRef(false);
  const awakeUntilRef = useRef(0);
  const awakeTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;
  const onWakeRef = useRef(onWake);
  onWakeRef.current = onWake;
  const supported = getConstructor() !== null;

  const clearAwakeTimer = useCallback(() => {
    if (awakeTimerRef.current !== null) {
      window.clearTimeout(awakeTimerRef.current);
      awakeTimerRef.current = null;
    }
  }, []);

  const enterAwake = useCallback(() => {
    awakeUntilRef.current = Date.now() + AWAKE_WINDOW_MS;
    setAwake(true);
    clearAwakeTimer();
    awakeTimerRef.current = window.setTimeout(() => {
      setAwake(false);
    }, AWAKE_WINDOW_MS);
  }, [clearAwakeTimer]);

  const stop = useCallback(() => {
    wantWakeRef.current = false;
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    clearAwakeTimer();
    setAwake(false);
    recRef.current?.stop();
  }, [clearAwakeTimer]);

  const start = useCallback(() => {
    const Ctor = getConstructor();
    if (!Ctor) return;
    setError(null);
    setInterim('');
    wantWakeRef.current = wakeMode;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = wakeMode;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        const alt = result[0];
        if (!alt) continue;
        if (result.isFinal) {
          const raw = alt.transcript.trim();
          const conf = alt.confidence || 0;
          if (!wakeMode) {
            onFinalRef.current(raw, conf);
            continue;
          }
          const { woke, remainder } = stripWakePhrase(raw);
          const isAwake = Date.now() < awakeUntilRef.current;
          if (woke) {
            if (!remainder) {
              enterAwake();
              onWakeRef.current?.();
            } else {
              setAwake(false);
              awakeUntilRef.current = 0;
              clearAwakeTimer();
              onFinalRef.current(remainder, conf);
            }
          } else if (isAwake) {
            setAwake(false);
            awakeUntilRef.current = 0;
            clearAwakeTimer();
            onFinalRef.current(raw, conf);
          }
        } else {
          live += alt.transcript;
        }
      }
      setInterim(live);
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' && wantWakeRef.current) return;
      if (e.error !== 'aborted') {
        wantWakeRef.current = false;
        setError(ERROR_TEXT[e.error] ?? `Speech recognition error: ${e.error}`);
      }
    };
    rec.onend = () => {
      setListening(false);
      setInterim('');
      recRef.current = null;
      if (wantWakeRef.current) {
        restartTimerRef.current = window.setTimeout(() => {
          if (wantWakeRef.current) start();
        }, 250);
      }
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      wantWakeRef.current = false;
      setError('Could not start the microphone. Try again.');
      recRef.current = null;
    }
  }, [clearAwakeTimer, enterAwake, lang, wakeMode]);

  const toggle = useCallback(() => {
    if (recRef.current || wantWakeRef.current) stop();
    else start();
  }, [start, stop]);

  useEffect(() => {
    if (!wakeMode && wantWakeRef.current) stop();
  }, [stop, wakeMode]);

  useEffect(
    () => () => {
      wantWakeRef.current = false;
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      clearAwakeTimer();
      recRef.current?.abort();
    },
    [clearAwakeTimer],
  );

  return { supported, listening, awake, interim, error, toggle, stop };
}
