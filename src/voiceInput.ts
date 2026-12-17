export type VoiceInputErrorCode =
  | 'unsupported'
  | 'permission_denied'
  | 'no_speech'
  | 'no_mic'
  | 'failed';

export interface VoiceInputCallbacks {
  onStart?: () => void;
  onInterim?: (text: string) => void;
  onFinal?: (text: string) => void;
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
  private aborted = false;

  get isListening(): boolean {
    return this.listening;
  }

  start(lang: string, callbacks: VoiceInputCallbacks): void {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError?.('unsupported');
      return;
    }

    this.abort();

    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    this.recognition = recognition;
    this.aborted = false;
    this.listening = true;

    let finalTranscript = '';
    let latestTranscript = '';
    let errorEmitted = false;

    recognition.onstart = () => {
      if (this.recognition !== recognition) return;
      callbacks.onStart?.();
    };

    recognition.onresult = (ev) => {
      if (this.recognition !== recognition || this.aborted) return;
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const piece = res?.[0]?.transcript ?? '';
        if (!piece) continue;
        if (res?.isFinal) {
          finalTranscript += piece;
        } else {
          interim += piece;
        }
      }
      latestTranscript = `${finalTranscript}${interim}`.replace(/\s+/g, ' ').trim();
      callbacks.onInterim?.(latestTranscript);
    };

    recognition.onerror = (ev) => {
      if (this.recognition !== recognition) return;
      const code = ev.error || '';
      if (code === 'aborted' || this.aborted) return;
      errorEmitted = true;
      this.listening = false;

      if (code === 'not-allowed' || code === 'service-not-allowed') {
        callbacks.onError?.('permission_denied');
      } else if (code === 'no-speech') {
        callbacks.onError?.('no_speech');
      } else if (code === 'audio-capture') {
        callbacks.onError?.('no_mic');
      } else {
        callbacks.onError?.('failed');
      }
    };

    recognition.onend = () => {
      if (this.recognition !== recognition) return;
      this.recognition = null;
      this.listening = false;
      callbacks.onEnd?.();

      const captured = (finalTranscript || latestTranscript).replace(/\s+/g, ' ').trim();
      if (!this.aborted && !errorEmitted && captured) {
        callbacks.onFinal?.(captured);
      }
    };

    try {
      recognition.start();
    } catch {
      this.recognition = null;
      this.listening = false;
      callbacks.onEnd?.();
      callbacks.onError?.('failed');
    }
  }

  stop(): void {
    if (!this.recognition) return;
    try {
      this.recognition.stop();
    } catch {
      // ignore
    }
  }

  abort(): void {
    const active = this.recognition;
    if (!active) return;
    this.aborted = true;
    this.listening = false;
    this.recognition = null;
    try {
      active.abort();
    } catch {
      // ignore
    }
  }
}
