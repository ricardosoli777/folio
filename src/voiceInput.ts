export type VoiceInputErrorCode =
  | 'unsupported'
  | 'permission_denied'
  | 'no_speech'
  | 'no_mic'
  | 'failed';

export interface VoiceInputCallbacks {
  onStart?: () => void;
  onTranscript?: (text: string) => void;
  onEnd?: () => void;
  onError?: (code: VoiceInputErrorCode) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error?: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isVoiceInputSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export class VoiceInputController {
  private recognition: SpeechRecognitionInstanceLike | null = null;
  private listening = false;
  private generation = 0;
  private restartTimer: number | null = null;
  private stopActiveSessionFn: (() => void) | null = null;
  private abortActiveSessionFn: (() => void) | null = null;

  get isListening(): boolean {
    return this.listening;
  }

  private clearRestartTimer(): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  start(
    lang: string,
    initialText: string,
    callbacks: VoiceInputCallbacks,
    options?: { autoStopSilenceMs?: number }
  ): void {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError?.('unsupported');
      return;
    }

    this.abort();

    const gen = ++this.generation;
    const prefix = initialText.replace(/\s+/g, ' ').trim();
    const autoStopMs =
      options?.autoStopSilenceMs && options.autoStopSilenceMs > 0
        ? options.autoStopSilenceMs
        : 0;
    let committed = '';
    let manualStop = false;
    let aborted = false;
    let fatalError = false;
    let restartCount = 0;
    let startedOnce = false;
    let hasSpokenContent = false;
    let silenceTimer: number | null = null;

    const clearSilenceTimer = (): void => {
      if (silenceTimer !== null) {
        window.clearTimeout(silenceTimer);
        silenceTimer = null;
      }
    };

    const armSilenceTimer = (): void => {
      if (autoStopMs <= 0) return;
      clearSilenceTimer();
      silenceTimer = window.setTimeout(() => {
        silenceTimer = null;
        if (gen === this.generation && !manualStop && !aborted && !fatalError) {
          this.stop();
        }
      }, autoStopMs);
    };

    const buildFullText = (finalPart: string, interimPart: string): string => {
      return [prefix, committed, finalPart, interimPart]
        .filter((part) => Boolean(part && part.trim()))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    };

    const finishSession = (emitEnd: boolean): void => {
      if (gen !== this.generation) return;
      clearSilenceTimer();
      this.clearRestartTimer();
      this.recognition = null;
      this.listening = false;
      this.stopActiveSessionFn = null;
      this.abortActiveSessionFn = null;
      if (emitEnd) {
        callbacks.onEnd?.();
      }
    };

    this.stopActiveSessionFn = () => {
      if (gen !== this.generation) return;
      manualStop = true;
      clearSilenceTimer();
      this.clearRestartTimer();
      const active = this.recognition;
      if (active) {
        try {
          active.stop();
        } catch {
          finishSession(true);
        }
      } else {
        finishSession(true);
      }
    };

    this.abortActiveSessionFn = () => {
      aborted = true;
      clearSilenceTimer();
      this.clearRestartTimer();
      const active = this.recognition;
      this.recognition = null;
      this.listening = false;
      this.stopActiveSessionFn = null;
      this.abortActiveSessionFn = null;
      if (active) {
        try {
          active.abort();
        } catch {
          // ignore
        }
      }
    };

    this.listening = true;
    startedOnce = true;
    callbacks.onStart?.();

    const launchInstance = (): void => {
      if (gen !== this.generation || manualStop || aborted || fatalError) return;

      const recognition = new Ctor();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      this.recognition = recognition;

      let sessionFinal = '';
      let sessionInterim = '';

      recognition.onstart = () => {
        if (gen !== this.generation || this.recognition !== recognition || aborted) return;
        if (!startedOnce) {
          startedOnce = true;
          callbacks.onStart?.();
        }
      };

      recognition.onresult = (ev) => {
        if (gen !== this.generation || this.recognition !== recognition || aborted) return;
        let finalAccum = '';
        let interimAccum = '';
        for (let i = 0; i < ev.results.length; i++) {
          const res = ev.results[i];
          const piece = res?.[0]?.transcript ?? '';
          if (!piece) continue;
          if (res?.isFinal) {
            finalAccum += piece + ' ';
          } else {
            interimAccum += piece + ' ';
          }
        }
        sessionFinal = finalAccum.trim();
        sessionInterim = interimAccum.trim();
        const full = buildFullText(sessionFinal, sessionInterim);
        if (full && full !== prefix) {
          hasSpokenContent = true;
          armSilenceTimer();
        }
        callbacks.onTranscript?.(full);
      };

      recognition.onerror = (ev) => {
        if (gen !== this.generation || this.recognition !== recognition || aborted) return;
        const code = ev.error || '';
        if (code === 'aborted') return;

        if (code === 'no-speech') {
          // Allow continuous pauses while thinking; onend will seamlessly restart
          return;
        }

        fatalError = true;
        finishSession(false);

        if (code === 'not-allowed' || code === 'service-not-allowed') {
          callbacks.onError?.('permission_denied');
        } else if (code === 'audio-capture') {
          callbacks.onError?.('no_mic');
        } else {
          callbacks.onError?.('failed');
        }
      };

      recognition.onend = () => {
        if (gen !== this.generation || this.recognition !== recognition) return;
        this.recognition = null;

        const segment = [sessionFinal, sessionInterim]
          .filter(Boolean)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (segment) {
          committed = [committed, segment].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
          callbacks.onTranscript?.(buildFullText('', ''));
        }

        if (autoStopMs > 0 && hasSpokenContent && !fatalError && !aborted) {
          finishSession(true);
          return;
        }

        if (!manualStop && !aborted && !fatalError && restartCount < 20) {
          restartCount++;
          this.clearRestartTimer();
          this.restartTimer = window.setTimeout(() => {
            this.restartTimer = null;
            launchInstance();
          }, 220);
          return;
        }

        if (!fatalError && !aborted) {
          finishSession(true);
        }
      };

      try {
        recognition.start();
      } catch {
        fatalError = true;
        finishSession(true);
        callbacks.onError?.('failed');
      }
    };

    launchInstance();
  }

  stop(): void {
    this.stopActiveSessionFn?.();
  }

  abort(): void {
    this.generation++;
    this.clearRestartTimer();
    if (this.abortActiveSessionFn) {
      this.abortActiveSessionFn();
      return;
    }
    const active = this.recognition;
    this.recognition = null;
    this.listening = false;
    this.stopActiveSessionFn = null;
    if (active) {
      try {
        active.abort();
      } catch {
        // ignore
      }
    }
  }
}
