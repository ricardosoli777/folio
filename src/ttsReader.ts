import { GeminiApiError, geminiSpeech } from './geminiApi';

export type TtsState = 'idle' | 'loading' | 'playing' | 'paused';
export type TtsProvider = 'local' | 'edge' | 'gemini' | 'browser';
export type TtsBilingualMode = 'off' | 'en-to-pt' | 'pt-to-en';
export type TtsNoticeCode = 'fallback_offline' | 'gemini_key_invalid' | 'gemini_fallback_edge';

export interface TtsVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  provider: TtsProvider;
}

export interface SpeakableBlock {
  idx: number;
  text: string;
}

export interface TtsMediaMetadata {
  title: string;
  artist?: string;
  album?: string;
  artworkUrl?: string | null;
}

interface TtsPrefs {
  rate: number;
  voiceURI: string;
  geminiEnabled: boolean;
  lastEdgeVoiceURI: string;
  lastGeminiVoiceURI: string;
  bilingualMode: TtsBilingualMode;
}

const TTS_PREFS_KEY = 'folio.tts.v1';

// Tiny silent WAV for mobile/iOS autoplay unlock during synchronous user gesture
const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function createSilentKeepAliveWavUrl(): string {
  const sampleRate = 8000;
  const numSamples = sampleRate; // 1 second silent loop
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); // 8-bit
  writeStr(36, 'data');
  view.setUint32(40, numSamples, true);
  new Uint8Array(buffer, 44).fill(0x80); // silence in unsigned 8-bit PCM
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

export const TTS_SPEED_OPTIONS = [0.85, 1.0, 1.25, 1.5, 1.75] as const;

export const EDGE_NEURAL_VOICES: readonly TtsVoiceOption[] = [
  {
    voiceURI: 'edge:pt-BR-FranciscaNeural',
    name: 'Francisca (PT-BR · Feminina)',
    lang: 'pt-BR',
    provider: 'edge'
  },
  {
    voiceURI: 'edge:pt-BR-AntonioNeural',
    name: 'Antonio (PT-BR · Masculina)',
    lang: 'pt-BR',
    provider: 'edge'
  },
  {
    voiceURI: 'edge:pt-BR-ThalitaMultilingualNeural',
    name: 'Thalita (PT-BR/EN · Multilíngue)',
    lang: 'pt-BR',
    provider: 'edge'
  },
  {
    voiceURI: 'edge:en-US-AvaMultilingualNeural',
    name: 'Ava (EN/PT · Female)',
    lang: 'en-US',
    provider: 'edge'
  },
  {
    voiceURI: 'edge:en-US-BrianMultilingualNeural',
    name: 'Brian (EN · Male)',
    lang: 'en-US',
    provider: 'edge'
  }
];

export const GEMINI_NEURAL_VOICES: readonly TtsVoiceOption[] = [
  { voiceURI: 'gemini:Sulafat', name: 'Sulafat · calorosa (Gemini 3.8 Flash)', lang: 'multi', provider: 'gemini' },
  { voiceURI: 'gemini:Achird', name: 'Achird · amigável (Gemini 3.8 Flash)', lang: 'multi', provider: 'gemini' },
  { voiceURI: 'gemini:Vindemiatrix', name: 'Vindemiatrix · suave (Gemini 3.8 Flash)', lang: 'multi', provider: 'gemini' },
  { voiceURI: 'gemini:Aoede', name: 'Aoede · leve (Gemini 3.8 Flash)', lang: 'multi', provider: 'gemini' },
  { voiceURI: 'gemini:Charon', name: 'Charon · informativo (Gemini 3.8 Flash)', lang: 'multi', provider: 'gemini' },
  { voiceURI: 'gemini:Kore', name: 'Kore · firme (Gemini 3.8 Flash)', lang: 'multi', provider: 'gemini' },
  { voiceURI: 'gemini:Gacrux', name: 'Gacrux · maduro (Gemini 3.8 Flash)', lang: 'multi', provider: 'gemini' },
  { voiceURI: 'gemini:Puck', name: 'Puck · animado (Gemini 3.8 Flash)', lang: 'multi', provider: 'gemini' }
];

class TtsApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function sanitizeTextForSpeech(raw: string): string {
  if (!raw) return '';
  const text = raw
    .replace(/\r\n?/g, '\n')
    // Remove soft hyphens and zero-width / invisible characters (common in PDFs)
    .replace(/[\u00AD\u200B-\u200F\uFEFF\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    // Unwrap Markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove inline/fenced code backticks and asterisks (Markdown bold/italic/dividers)
    .replace(/`+/g, '')
    .replace(/[*∗✱✻]+/g, '')
    // Remove numeric footnote brackets like [1], [12-14], [1, 2]
    .replace(/\[\s*\d+(?:\s*[-–—,]\s*\d+)*\s*\]/g, ' ')
    // Remove stray square/curly/angle brackets and guillemets
    .replace(/[\[\]{}<>«»‹›]/g, ' ')
    // Turn newline bullet/dialogue markers into clean sentence pauses (preserve negative numbers like -5°C)
    .replace(
      /([^\n.!?;:,])\n+\s*(?:-(?!\d)|[–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧])[-–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧]*\s*/g,
      '$1. '
    )
    .replace(
      /(?:^|\n)\s*(?:-(?!\d)|[–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧])[-–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧]*\s*/g,
      ' '
    )
    // Remove underscores and decorative divider runs (---, ===, ~~~, ###, etc.)
    .replace(/_+/g, ' ')
    .replace(/={2,}/g, ' ')
    .replace(/(?:^|\s)[-–—―=~^#|\\]{2,}(?=\s|$)/g, ' ')
    // Convert spaced dashes/em-dashes and glued em-dashes/double-hyphens into natural pauses
    .replace(/(\d)\s*[–—―]\s*(\d)/g, '$1-$2')
    .replace(/\s+[-–—―]+\s+/g, ', ')
    .replace(/([\p{L}])\s*[–—―]+\s*([\p{L}])/gu, '$1, $2')
    .replace(/([\p{L}])-{2,}([\p{L}])/gu, '$1, $2')
    // Remove stray leading/trailing hyphens (preserving negative numbers like -5 and intra-word hyphens like bem-estar)
    .replace(/(^|\s)-+(?!\d)/g, '$1')
    .replace(/([^\s])-+(?=\s|$)/g, '$1')
    .replace(/[–—―]+/g, ', ')
    // Replace repeated dots, spaced dot leaders (TOC "......"), and ellipses:
    // at end of text -> single period; elsewhere -> natural comma pause (single dots in decimals/emails stay intact)
    .replace(/(?:\u2026+|\.(?:\s*\.){1,})(?=\s*$)/g, '.')
    .replace(/(?:\u2026+|\.(?:\s*\.){1,})/g, ', ')
    // Strip remaining bullets, arrows, markdown hashes/tildes/carets/pipes/section symbols
    // Explicitly PRESERVES @ (emails), © (copyright), $, €, £, %, °, +, =, (), and normal punctuation
    .replace(/[•·▪▫◦▸▹►◄▲▼●○■□◆◇★☆✦✧✓✔✕✖✗✘→←↑↓↔⇒⇐⇑⇓#~^|§†‡¶\\]+/g, ' ')
    // Strip slashes NOT separating digits (keeps dates like 19/12/2026 intact, removes "sim/não" slash readout)
    .replace(/(?<!\d)\/+(?!\d)/g, ' ')
    // Collapse repeated punctuation (!!!, ???, ,,, etc.)
    .replace(/([?!,;:])\1+/g, '$1')
    // Clean punctuation spacing and collisions created by replacements
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/([.!?;:])\s*,+/g, '$1 ')
    .replace(/,+\s*([.!?;:])/g, '$1')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^(?:[,\s;:–—]|-(?!\d))+/, '')
    .trim();

  // If only lone punctuation remains (no letters or digits), return empty string
  if (!/[\p{L}\p{N}]/u.test(text)) {
    return '';
  }
  return text;
}

function hasSpeakableText(text: string): boolean {
  return sanitizeTextForSpeech(text).length > 0;
}

export function splitTextForSpeech(text: string, maxChars = 220): string[] {
  const clean = sanitizeTextForSpeech(text);
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.match(/[^.!?]+[.!?]*\s*/g) ?? [clean];
  const chunks: string[] = [];
  let buf = '';

  const pushWordSlice = (longPiece: string) => {
    const words = longPiece.split(/\s+/);
    for (const w of words) {
      if (!w) continue;
      if (!buf) {
        buf = w;
      } else if (buf.length + 1 + w.length <= maxChars) {
        buf += ' ' + w;
      } else {
        chunks.push(buf);
        buf = w;
      }
    }
  };

  for (const s of sentences) {
    const part = s.trim();
    if (!part) continue;

    if (part.length > maxChars) {
      if (buf) {
        chunks.push(buf);
        buf = '';
      }
      const clauses = part.split(/(?<=[,;:\u2014–])\s+/);
      for (const clause of clauses) {
        const c = clause.trim();
        if (!c) continue;
        if (c.length > maxChars) {
          if (buf) {
            chunks.push(buf);
            buf = '';
          }
          pushWordSlice(c);
        } else if (!buf) {
          buf = c;
        } else if (buf.length + 1 + c.length <= maxChars) {
          buf += ' ' + c;
        } else {
          chunks.push(buf);
          buf = c;
        }
      }
      continue;
    }

    if (!buf) {
      buf = part;
    } else if (buf.length + 1 + part.length <= maxChars) {
      buf += ' ' + part;
    } else {
      chunks.push(buf);
      buf = part;
    }
  }

  if (buf) chunks.push(buf);
  return chunks;
}

export function splitFirstChunkFast(text: string, firstMax = 160, restMax = 520): string[] {
  const initial = splitTextForSpeech(text, firstMax);
  if (initial.length <= 1) return initial;
  const rest = initial.slice(1).join(' ').trim();
  return rest ? [initial[0], ...splitTextForSpeech(rest, restMax)] : [initial[0]];
}

function isPrefixedVoiceUri(uri: string): boolean {
  return (
    uri.startsWith('local:') ||
    uri.startsWith('edge:') ||
    uri.startsWith('gemini:') ||
    uri.startsWith('browser:')
  );
}

function loadTtsPrefs(): TtsPrefs {
  try {
    const raw = localStorage.getItem(TTS_PREFS_KEY);
    if (!raw) {
      return {
        rate: 1.0,
        voiceURI: '',
        geminiEnabled: false,
        lastEdgeVoiceURI: '',
        lastGeminiVoiceURI: 'gemini:Sulafat',
        bilingualMode: 'off'
      };
    }
    const parsed = JSON.parse(raw) as Partial<TtsPrefs>;
    const rate =
      typeof parsed.rate === 'number' && parsed.rate >= 0.7 && parsed.rate <= 2.2
        ? parsed.rate
        : 1.0;
    const rawVoice = typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '';
    const migratedVoice =
      rawVoice === 'edge:en-US-AndrewMultilingualNeural'
        ? 'edge:en-US-AvaMultilingualNeural'
        : rawVoice;
    const voiceURI = isPrefixedVoiceUri(migratedVoice) ? migratedVoice : '';
    const geminiEnabled = Boolean(parsed.geminiEnabled) && voiceURI.startsWith('gemini:');
    const rawLastEdge =
      typeof parsed.lastEdgeVoiceURI === 'string' && parsed.lastEdgeVoiceURI.startsWith('edge:')
        ? parsed.lastEdgeVoiceURI
        : '';
    const lastEdgeVoiceURI =
      rawLastEdge === 'edge:en-US-AndrewMultilingualNeural'
        ? 'edge:en-US-AvaMultilingualNeural'
        : rawLastEdge;
    const lastGeminiVoiceURI =
      typeof parsed.lastGeminiVoiceURI === 'string' &&
      parsed.lastGeminiVoiceURI.startsWith('gemini:')
        ? parsed.lastGeminiVoiceURI
        : 'gemini:Sulafat';
    const bilingualMode: TtsBilingualMode =
      parsed.bilingualMode === 'en-to-pt' || parsed.bilingualMode === 'pt-to-en'
        ? parsed.bilingualMode
        : 'off';
    return {
      rate,
      voiceURI,
      geminiEnabled,
      lastEdgeVoiceURI,
      lastGeminiVoiceURI,
      bilingualMode
    };
  } catch {
    return {
      rate: 1.0,
      voiceURI: '',
      geminiEnabled: false,
      lastEdgeVoiceURI: '',
      lastGeminiVoiceURI: 'gemini:Sulafat',
      bilingualMode: 'off'
    };
  }
}

function saveTtsPrefs(prefs: TtsPrefs): void {
  try {
    localStorage.setItem(TTS_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export interface TtsReaderCallbacks {
  onStateChange: (state: TtsState) => void;
  onHighlight: (blockIdx: number | null) => void;
  onVoicesChanged?: () => void;
  onEmpty?: () => void;
  onEndOfBook?: () => void;
  onError?: () => void;
  getGeminiApiKey?: () => Promise<string>;
  onNotice?: (code: TtsNoticeCode) => void;
  onSleepTimerChange?: (remainingSec: number | null) => void;
  onSleepTimerDone?: () => void;
  translateSpeechText?: (
    text: string,
    direction: 'en-to-pt' | 'pt-to-en',
    signal?: AbortSignal
  ) => Promise<string>;
}

interface SpeechChunkItem {
  blockIdx: number;
  text: string;
}

interface ResolvedVoiceTarget {
  provider: TtsProvider;
  voiceURI: string;
  voiceId: string;
}

export class TtsReaderController {
  private callbacks: TtsReaderCallbacks;
  private prefs: TtsPrefs;
  private state: TtsState = 'idle';
  private generation = 0;
  private queue: SpeechChunkItem[] = [];
  private cursor = 0;
  private getBlocksFn: (() => Promise<SpeakableBlock[]>) | null = null;
  private advancePageFn: (() => Promise<boolean>) | null = null;
  private retreatPageFn: (() => Promise<boolean>) | null = null;
  private peekNextBlocksFn: (() => Promise<SpeakableBlock[]>) | null = null;

  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private keepAliveEl: HTMLAudioElement | null = null;
  private keepAliveUrl: string | null = null;
  private audioUnlocked = false;
  private audioAbort: AbortController | null = null;
  private prefetchMap = new Map<number, Promise<string>>();
  private resolvedUrls = new Map<number, string>();
  private chunkErrorRetries = new Map<number, number>();
  private crossPageCache = new Map<string, { url?: string; promise: Promise<string> }>();
  private activeObjectUrls = new Set<string>();
  private sessionForcedProvider: TtsProvider | null = null;
  private noticedCodes = new Set<TtsNoticeCode>();
  private consecutiveNeuralErrors = 0;
  private mediaMeta: TtsMediaMetadata | null = null;
  private sleepTimerEndAt: number | null = null;
  private sleepTimerInterval: number | null = null;
  private mediaHandlersRegistered = false;

  constructor(callbacks: TtsReaderCallbacks) {
    this.callbacks = callbacks;
    this.prefs = loadTtsPrefs();

    if (this.isBrowserSpeechSupported() && window.speechSynthesis.speaking) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }

    if (
      this.isBrowserSpeechSupported() &&
      typeof window.speechSynthesis.addEventListener === 'function'
    ) {
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        this.callbacks.onVoicesChanged?.();
      });
    }
  }

  private isBrowserSpeechSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      (typeof Audio !== 'undefined' || this.isBrowserSpeechSupported())
    );
  }

  prepareAudioGesture(): void {
    this.unlockAudioElement();
  }

  get currentState(): TtsState {
    return this.state;
  }

  reconcileVisibilityState(): TtsState {
    const audioPlaying =
      Boolean(this.audioEl) && !this.audioEl!.paused && !this.audioEl!.ended;
    const speechPlaying =
      this.isBrowserSpeechSupported() &&
      Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending);
    if ((audioPlaying || speechPlaying) && this.state === 'idle') {
      this.state = 'playing';
      this.syncMediaSessionState();
    }
    return this.state;
  }

  get rate(): number {
    return this.prefs.rate;
  }

  get voiceURI(): string {
    return this.prefs.voiceURI;
  }

  get isGeminiEnabled(): boolean {
    return this.prefs.geminiEnabled;
  }

  get bilingualMode(): TtsBilingualMode {
    return this.prefs.bilingualMode;
  }

  private resolveBilingualVoiceAndLang(
    provider: TtsProvider,
    baseVoiceId: string,
    itemBlockIdx: number,
    defaultLang: string
  ): { voiceId: string; targetLang: string } {
    const mode = this.prefs.bilingualMode;
    if (mode === 'off' || itemBlockIdx < 0) {
      return { voiceId: baseVoiceId, targetLang: defaultLang };
    }

    if (mode === 'en-to-pt') {
      const voiceId =
        provider === 'edge' && !baseVoiceId.startsWith('pt-')
          ? 'pt-BR-FranciscaNeural'
          : baseVoiceId;
      return { voiceId, targetLang: 'pt-BR' };
    }

    const voiceId =
      provider === 'edge' && !baseVoiceId.startsWith('en-')
        ? 'en-US-AvaMultilingualNeural'
        : baseVoiceId;
    return { voiceId, targetLang: 'en-US' };
  }

  getDefaultEdgeVoiceURI(preferredLangPrefix?: string): string {
    const lang = (preferredLangPrefix || document.documentElement.lang || 'pt-BR').toLowerCase();
    return lang.startsWith('en')
      ? 'edge:en-US-AvaMultilingualNeural'
      : 'edge:pt-BR-FranciscaNeural';
  }

  getEffectiveVoiceURI(preferredLangPrefix?: string): string {
    if (this.prefs.voiceURI) {
      if (this.prefs.voiceURI.startsWith('gemini:') && !this.prefs.geminiEnabled) {
        return this.prefs.lastEdgeVoiceURI || this.getDefaultEdgeVoiceURI(preferredLangPrefix);
      }
      return this.prefs.voiceURI;
    }
    if (this.prefs.geminiEnabled) {
      return this.prefs.lastGeminiVoiceURI || 'gemini:Sulafat';
    }
    return this.prefs.lastEdgeVoiceURI || this.getDefaultEdgeVoiceURI(preferredLangPrefix);
  }

  listBrowserVoices(preferredLangPrefix: string): TtsVoiceOption[] {
    if (!this.isBrowserSpeechSupported()) return [];
    const raw = window.speechSynthesis.getVoices() ?? [];
    const pref = preferredLangPrefix.toLowerCase();
    const shortPref = pref.split('-')[0];

    const scoreVoice = (v: SpeechSynthesisVoice): number => {
      const lang = v.lang.toLowerCase();
      const name = v.name.toLowerCase();
      let score = 0;
      if (lang === pref) score += 100;
      else if (lang.startsWith(shortPref)) score += 70;
      else if (lang.startsWith('pt') || lang.startsWith('en')) score += 40;
      if (name.includes('natural') || name.includes('neural') || name.includes('google')) {
        score += 20;
      }
      if (name.includes('microsoft') && (name.includes('online') || name.includes('natural'))) {
        score += 15;
      }
      if (v.localService) score += 5;
      return score;
    };

    return [...raw]
      .sort((a, b) => scoreVoice(b) - scoreVoice(a) || a.name.localeCompare(b.name))
      .map((v) => ({
        voiceURI: `browser:${v.voiceURI}`,
        name: v.name,
        lang: v.lang,
        provider: 'browser' as const
      }));
  }

  listVoices(preferredLangPrefix: string): TtsVoiceOption[] {
    return this.listBrowserVoices(preferredLangPrefix);
  }

  private resolveVoiceTarget(preferredLangPrefix: string): ResolvedVoiceTarget {
    const uri = this.getEffectiveVoiceURI(preferredLangPrefix);
    if (uri.startsWith('local:')) {
      return {
        provider: 'local',
        voiceURI: uri,
        voiceId: uri.slice('local:'.length) || 'pt_BR-faber-medium'
      };
    }
    if (uri.startsWith('gemini:') && this.prefs.geminiEnabled) {
      return {
        provider: 'gemini',
        voiceURI: uri,
        voiceId: uri.slice('gemini:'.length) || 'Sulafat'
      };
    }
    if (uri.startsWith('browser:')) {
      return {
        provider: 'browser',
        voiceURI: uri,
        voiceId: uri.slice('browser:'.length)
      };
    }
    const edgeUri = uri.startsWith('edge:') ? uri : this.getDefaultEdgeVoiceURI(preferredLangPrefix);
    return {
      provider: 'edge',
      voiceURI: edgeUri,
      voiceId: edgeUri.slice('edge:'.length)
    };
  }

  private resolveBrowserVoice(rawBrowserUri: string, preferredLangPrefix: string): SpeechSynthesisVoice | null {
    if (!this.isBrowserSpeechSupported()) return null;
    const voices = window.speechSynthesis.getVoices() ?? [];
    if (voices.length === 0) return null;

    if (rawBrowserUri) {
      const exact = voices.find((v) => v.voiceURI === rawBrowserUri);
      if (exact) return exact;
    }

    const sorted = this.listBrowserVoices(preferredLangPrefix);
    const top = sorted[0];
    if (!top) return null;
    const topRaw = top.voiceURI.slice('browser:'.length);
    return voices.find((v) => v.voiceURI === topRaw) ?? null;
  }

  private setState(next: TtsState): void {
    this.state = next;
    this.syncMediaSessionState();
    this.callbacks.onStateChange(next);
  }

  setMediaMetadata(meta: TtsMediaMetadata): void {
    this.mediaMeta = meta;
    this.syncMediaSessionMetadata();
  }

  private registerMediaSessionHandlers(): void {
    if (this.mediaHandlersRegistered) return;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    this.mediaHandlersRegistered = true;

    const ms = navigator.mediaSession;
    const bind = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // unsupported action in this browser
      }
    };

    bind('play', () => {
      if (this.state === 'paused') {
        this.resume();
      } else if (this.state === 'idle' && this.getBlocksFn && this.advancePageFn) {
        void this.start(
          this.getBlocksFn,
          this.advancePageFn,
          this.retreatPageFn ?? undefined,
          this.peekNextBlocksFn ?? undefined
        );
      }
    });
    bind('pause', () => {
      this.pause();
    });
    bind('stop', () => {
      this.stop();
    });
    bind('nexttrack', () => {
      void this.skipPage(1);
    });
    bind('previoustrack', () => {
      void this.skipPage(-1);
    });
    bind('seekforward', () => {
      void this.stepChunk(1);
    });
    bind('seekbackward', () => {
      void this.stepChunk(-1);
    });
  }

  private syncMediaSessionMetadata(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (typeof MediaMetadata === 'undefined') return;

    const meta = this.mediaMeta;
    const title = meta?.title?.trim() || 'Folio';
    const artist = meta?.artist?.trim() || 'Folio';
    const album = meta?.album?.trim() || 'Folio';

    const artwork: MediaImage[] = [];
    if (meta?.artworkUrl) {
      artwork.push({ src: meta.artworkUrl });
    }
    try {
      const originHref = typeof window !== 'undefined' ? window.location.href : '';
      if (originHref) {
        artwork.push({
          src: new URL('./icon-512.png', originHref).href,
          sizes: '512x512',
          type: 'image/png'
        });
        artwork.push({
          src: new URL('./icon-192.png', originHref).href,
          sizes: '192x192',
          type: 'image/png'
        });
      }
    } catch {
      // ignore URL resolve errors
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album,
        artwork
      });
    } catch {
      // ignore
    }
  }

  private syncMediaSessionState(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      if (this.state === 'playing' || this.state === 'loading') {
        navigator.mediaSession.playbackState = 'playing';
      } else if (this.state === 'paused') {
        navigator.mediaSession.playbackState = 'paused';
      } else {
        navigator.mediaSession.playbackState = 'none';
      }
    } catch {
      // ignore
    }
  }

  private updateMediaPositionState(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (typeof navigator.mediaSession.setPositionState !== 'function') return;
    const el = this.audioEl;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;

    try {
      const position = Math.max(0, Math.min(el.duration, el.currentTime || 0));
      navigator.mediaSession.setPositionState({
        duration: el.duration,
        playbackRate: Math.max(0.5, Math.min(2.5, el.playbackRate || 1)),
        position
      });
    } catch {
      // ignore
    }
  }

  private notifyOnce(code: TtsNoticeCode): void {
    if (this.noticedCodes.has(code)) return;
    this.noticedCodes.add(code);
    this.callbacks.onNotice?.(code);
  }

  private ensureAudioEl(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';
      this.audioEl.addEventListener('loadedmetadata', () => this.updateMediaPositionState());
      this.audioEl.addEventListener('ratechange', () => this.updateMediaPositionState());
    }
    return this.audioEl;
  }

  private ensureKeepAliveEl(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.keepAliveUrl) {
      this.keepAliveUrl = createSilentKeepAliveWavUrl();
    }
    if (!this.keepAliveEl) {
      this.keepAliveEl = new Audio(this.keepAliveUrl);
      this.keepAliveEl.loop = true;
      this.keepAliveEl.preload = 'auto';
      this.keepAliveEl.volume = 0.01;
    }
    return this.keepAliveEl;
  }

  private startKeepAlive(): void {
    const el = this.ensureKeepAliveEl();
    if (!el) return;
    try {
      el.muted = false;
      el.volume = 0.01;
      el.loop = true;
      if (el.paused) {
        void el.play().catch(() => undefined);
      }
    } catch {
      // ignore
    }
  }

  private stopKeepAlive(): void {
    if (!this.keepAliveEl) return;
    try {
      if (!this.keepAliveEl.paused) {
        this.keepAliveEl.pause();
      }
    } catch {
      // ignore
    }
  }

  private unlockAudioElement(): void {
    const el = this.ensureAudioEl();
    const keep = this.ensureKeepAliveEl();
    if (this.audioUnlocked) return;
    this.audioUnlocked = true;

    if (keep) {
      try {
        keep.muted = false;
        keep.volume = 0.01;
        const kp = keep.play();
        if (kp && typeof kp.then === 'function') {
          void kp
            .then(() => {
              if (this.state === 'idle' || this.state === 'paused') {
                keep.pause();
              }
            })
            .catch(() => undefined);
        }
      } catch {
        // ignore
      }
    }

    if (!el || el.getAttribute('src')) return;

    try {
      el.onended = null;
      el.onerror = null;
      el.muted = true;
      el.src = SILENT_UNLOCK_WAV;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        void p
          .then(() => {
            el.muted = false;
            if (el.src === SILENT_UNLOCK_WAV) {
              el.pause();
            }
          })
          .catch(() => {
            el.muted = false;
          });
      } else {
        el.muted = false;
      }
    } catch {
      el.muted = false;
    }
  }

  private revokeUrl(url: string): void {
    if (this.activeObjectUrls.has(url)) {
      this.activeObjectUrls.delete(url);
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
  }

  private clearPrefetchCache(): void {
    this.audioAbort?.abort();
    this.audioAbort = null;
    this.prefetchMap.clear();
    this.resolvedUrls.clear();
    this.chunkErrorRetries.clear();
    for (const url of this.activeObjectUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    this.activeObjectUrls.clear();
  }

  private clearCrossPageCache(): void {
    for (const entry of this.crossPageCache.values()) {
      if (entry.url) {
        try {
          URL.revokeObjectURL(entry.url);
        } catch {
          // ignore
        }
      }
    }
    this.crossPageCache.clear();
  }

  private clearActiveSpeechAndAudio(): void {
    if (this.audioAbort) {
      try {
        this.audioAbort.abort();
      } catch {
        // ignore
      }
      this.audioAbort = null;
    }
    if (this.activeUtterance) {
      this.activeUtterance.onend = null;
      this.activeUtterance.onerror = null;
      this.activeUtterance = null;
    }
    if (this.isBrowserSpeechSupported()) {
      window.speechSynthesis.cancel();
    }
    if (this.audioEl) {
      this.audioEl.onended = null;
      this.audioEl.onerror = null;
      try {
        this.audioEl.pause();
        this.audioEl.volume = 1;
      } catch {
        // ignore
      }
      this.audioEl.removeAttribute('src');
      try {
        this.audioEl.load();
      } catch {
        // ignore
      }
    }
    this.clearPrefetchCache();
  }

  async start(
    getBlocks: () => Promise<SpeakableBlock[]>,
    advancePage: () => Promise<boolean>,
    retreatPage?: () => Promise<boolean>,
    peekNextBlocks?: () => Promise<SpeakableBlock[]>
  ): Promise<void> {
    if (!this.isSupported()) {
      this.callbacks.onError?.();
      return;
    }

    this.getBlocksFn = getBlocks;
    this.advancePageFn = advancePage;
    this.retreatPageFn = retreatPage ?? null;
    this.peekNextBlocksFn = peekNextBlocks ?? null;
    this.sessionForcedProvider = null;
    this.noticedCodes.clear();
    this.consecutiveNeuralErrors = 0;
    this.registerMediaSessionHandlers();
    this.syncMediaSessionMetadata();

    const gen = ++this.generation;
    this.clearActiveSpeechAndAudio();
    this.unlockAudioElement();
    this.queue = [];
    this.cursor = 0;

    await this.loadPageAndSpeak(gen, 0);
  }

  private getActiveProvider(): TtsProvider {
    if (this.sessionForcedProvider) return this.sessionForcedProvider;
    return this.resolveVoiceTarget(document.documentElement.lang || 'pt-BR').provider;
  }

  private async loadPageAndSpeak(gen: number, emptyStreak: number): Promise<void> {
    if (gen !== this.generation || !this.getBlocksFn || !this.advancePageFn) return;

    let blocks = (await this.getBlocksFn()).filter((b) => hasSpeakableText(b.text));
    if (gen !== this.generation) return;

    let streak = emptyStreak;
    while (blocks.length === 0 && streak < 15) {
      const moved = await this.advancePageFn();
      if (gen !== this.generation) return;
      if (!moved) break;
      streak++;
      blocks = (await this.getBlocksFn()).filter((b) => hasSpeakableText(b.text));
      if (gen !== this.generation) return;
    }

    if (blocks.length === 0) {
      if (emptyStreak === 0 && streak === 0) {
        this.stop();
        this.callbacks.onEmpty?.();
      } else {
        this.stop();
        this.callbacks.onEndOfBook?.();
      }
      return;
    }

    const isNeural = this.getActiveProvider() !== 'browser';
    const items: SpeechChunkItem[] = [];
    for (const block of blocks) {
      const pieces = (
        isNeural && items.length === 0
          ? splitFirstChunkFast(block.text, 160, 520)
          : splitTextForSpeech(block.text, isNeural ? 520 : 220)
      ).filter((piece) => hasSpeakableText(piece));
      for (const piece of pieces) {
        items.push({ blockIdx: block.idx, text: piece });
      }
    }

    if (items.length === 0) {
      this.stop();
      this.callbacks.onEmpty?.();
      return;
    }

    this.clearPrefetchCache();
    this.queue = items;
    this.cursor = 0;
    void this.speakCurrentCursor(gen);
  }

  private buildCrossPageKey(
    provider: 'local' | 'edge' | 'gemini',
    voiceId: string,
    text: string
  ): string {
    return `${provider}|${voiceId}|${this.prefs.bilingualMode}|${text}`;
  }

  private async synthesizeNeuralAudioUrl(
    text: string,
    blockIdx: number,
    provider: 'local' | 'edge' | 'gemini',
    voiceId: string,
    signal?: AbortSignal
  ): Promise<string> {
    let textToSpeak = text;
    const mode = this.prefs.bilingualMode;
    if (mode !== 'off' && blockIdx >= 0 && this.callbacks.translateSpeechText) {
      textToSpeak = await this.callbacks.translateSpeechText(text, mode, signal);
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
    }

    const sanitizedSpeech = sanitizeTextForSpeech(textToSpeak) || sanitizeTextForSpeech(text);

    if (provider === 'local') {
      const { synthesizeLocalNeuralWav } = await import('./localNeuralTts');
      const blob = await synthesizeLocalNeuralWav(voiceId, sanitizedSpeech || text, signal);
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if (blob.size < 64) {
        throw new TtsApiError(502, 'EMPTY_AUDIO');
      }
      return URL.createObjectURL(blob);
    }

    if (provider === 'gemini') {
      const apiKey = this.callbacks.getGeminiApiKey ? await this.callbacks.getGeminiApiKey() : '';
      if (!apiKey) {
        throw new TtsApiError(401, 'MISSING_API_KEY');
      }
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      try {
        const blob = await geminiSpeech({
          apiKey,
          text: sanitizedSpeech || text,
          voice: voiceId,
          signal
        });
        if (signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        return URL.createObjectURL(blob);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
        if (err instanceof GeminiApiError) {
          if (err.code === 'INVALID_API_KEY' || err.code === 'MISSING_API_KEY') {
            throw new TtsApiError(401, 'INVALID_API_KEY');
          }
          if (err.code === 'RATE_LIMITED') {
            throw new TtsApiError(429, 'RATE_LIMITED');
          }
          throw new TtsApiError(502, 'GEMINI_TTS_FAILED');
        }
        throw new TtsApiError(502, 'GEMINI_TTS_FAILED');
      }
    }

    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const retryDelays = [350, 850];
    let lastError: unknown = null;

    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      try {
        const res = await fetch('./api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            text: sanitizedSpeech || text,
            provider,
            voice: voiceId
          })
        });

        if (!res.ok) {
          const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
          throw new TtsApiError(res.status, errPayload.error || 'TTS_HTTP_ERROR');
        }

        const blob = await res.blob();
        if (blob.size < 64) {
          throw new TtsApiError(502, 'EMPTY_AUDIO');
        }

        const url = URL.createObjectURL(blob);
        if (signal?.aborted) {
          URL.revokeObjectURL(url);
          throw new DOMException('Aborted', 'AbortError');
        }
        return url;
      } catch (err) {
        lastError = err;
        if ((err as { name?: string })?.name === 'AbortError' || signal?.aborted) {
          throw err;
        }
        if (err instanceof TtsApiError) {
          const isTransientHttp =
            err.code !== 'EMPTY_AUDIO' &&
            (err.status === 429 || err.status === 502 || err.status === 503 || err.status === 504);
          if (!isTransientHttp) {
            throw err;
          }
        }
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (isOffline || attempt >= retryDelays.length) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
      }
    }

    throw lastError instanceof Error ? lastError : new TtsApiError(502, 'TTS_HTTP_ERROR');
  }

  private async fetchNeuralAudioUrl(
    gen: number,
    chunkIdx: number,
    provider: 'local' | 'edge' | 'gemini',
    voiceId: string
  ): Promise<string> {
    const existing = this.prefetchMap.get(chunkIdx);
    if (existing) return existing;

    const item = this.queue[chunkIdx];
    if (!item) {
      throw new Error('OUT_OF_RANGE');
    }

    const crossKey = this.buildCrossPageKey(provider, voiceId, item.text);
    const crossEntry = this.crossPageCache.get(crossKey);
    if (crossEntry) {
      this.crossPageCache.delete(crossKey);
      const job = crossEntry.promise.then((url) => {
        if (gen !== this.generation) {
          URL.revokeObjectURL(url);
          throw new DOMException('Aborted', 'AbortError');
        }
        this.activeObjectUrls.add(url);
        this.resolvedUrls.set(chunkIdx, url);
        return url;
      });
      this.prefetchMap.set(chunkIdx, job);
      try {
        return await job;
      } catch (err) {
        if (this.prefetchMap.get(chunkIdx) === job) {
          this.prefetchMap.delete(chunkIdx);
        }
        throw err;
      }
    }

    if (!this.audioAbort || this.audioAbort.signal.aborted) {
      this.audioAbort = new AbortController();
    }
    const signal = this.audioAbort.signal;

    const job = (async () => {
      const url = await this.synthesizeNeuralAudioUrl(
        item.text,
        item.blockIdx,
        provider,
        voiceId,
        signal
      );
      if (gen !== this.generation || signal.aborted) {
        URL.revokeObjectURL(url);
        throw new DOMException('Aborted', 'AbortError');
      }

      this.activeObjectUrls.add(url);
      this.resolvedUrls.set(chunkIdx, url);
      return url;
    })();

    this.prefetchMap.set(chunkIdx, job);
    try {
      return await job;
    } catch (err) {
      if (this.prefetchMap.get(chunkIdx) === job) {
        this.prefetchMap.delete(chunkIdx);
      }
      throw err;
    }
  }

  private prefetchNextChunk(
    gen: number,
    nextIdx: number,
    provider: 'local' | 'edge' | 'gemini',
    baseVoiceId: string,
    defaultLang: string
  ): void {
    if (gen !== this.generation) return;
    if (nextIdx < this.queue.length) {
      if (!this.prefetchMap.has(nextIdx)) {
        const nextItem = this.queue[nextIdx];
        const voiceId = this.resolveBilingualVoiceAndLang(
          provider,
          baseVoiceId,
          nextItem.blockIdx,
          defaultLang
        ).voiceId;
        void this.fetchNeuralAudioUrl(gen, nextIdx, provider, voiceId).catch(() => undefined);
      }
    }
    if (nextIdx >= this.queue.length - 1) {
      void this.prefetchNextPageFirstChunk(gen, provider, baseVoiceId, defaultLang);
    }
  }

  private async prefetchNextPageFirstChunk(
    gen: number,
    provider: 'local' | 'edge' | 'gemini',
    baseVoiceId: string,
    defaultLang: string
  ): Promise<void> {
    if (gen !== this.generation || !this.peekNextBlocksFn) return;
    try {
      const nextBlocks = (await this.peekNextBlocksFn()).filter((b) => hasSpeakableText(b.text));
      if (gen !== this.generation || nextBlocks.length === 0) return;
      const firstBlock = nextBlocks[0];
      const firstPiece = splitFirstChunkFast(firstBlock.text, 160, 520).find((p) =>
        hasSpeakableText(p)
      );
      if (!firstPiece) return;

      const voiceId = this.resolveBilingualVoiceAndLang(
        provider,
        baseVoiceId,
        firstBlock.idx,
        defaultLang
      ).voiceId;
      const crossKey = this.buildCrossPageKey(provider, voiceId, firstPiece);
      if (this.crossPageCache.has(crossKey)) return;

      while (this.crossPageCache.size >= 4) {
        const oldestKey = this.crossPageCache.keys().next().value;
        if (!oldestKey) break;
        const oldest = this.crossPageCache.get(oldestKey);
        this.crossPageCache.delete(oldestKey);
        if (oldest?.url) {
          try {
            URL.revokeObjectURL(oldest.url);
          } catch {
            // ignore
          }
        }
      }

      const entry: { url?: string; promise: Promise<string> } = {
        promise: Promise.resolve('')
      };
      entry.promise = this.synthesizeNeuralAudioUrl(firstPiece, firstBlock.idx, provider, voiceId)
        .then((url) => {
          if (!this.crossPageCache.has(crossKey)) {
            return url;
          }
          entry.url = url;
          return url;
        })
        .catch((err) => {
          this.crossPageCache.delete(crossKey);
          throw err;
        });

      this.crossPageCache.set(crossKey, entry);
      await entry.promise.catch(() => undefined);
    } catch {
      // ignore speculative prefetch errors
    }
  }

  private async speakChunkViaBrowser(
    gen: number,
    item: SpeechChunkItem,
    rawVoiceId: string
  ): Promise<void> {
    if (!this.isBrowserSpeechSupported()) {
      this.stop();
      this.callbacks.onError?.();
      return;
    }

    const defaultLang = document.documentElement.lang || 'pt-BR';
    const { targetLang } = this.resolveBilingualVoiceAndLang(
      'browser',
      rawVoiceId,
      item.blockIdx,
      defaultLang
    );
    const useOverrideLang = this.prefs.bilingualMode !== 'off' && item.blockIdx >= 0;
    const effectiveRawVoice = useOverrideLang ? '' : rawVoiceId;

    let spokenText = item.text;
    const mode = this.prefs.bilingualMode;
    if (mode !== 'off' && item.blockIdx >= 0 && this.callbacks.translateSpeechText) {
      this.setState('loading');
      try {
        spokenText = await this.callbacks.translateSpeechText(item.text, mode);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        spokenText = item.text;
      }
      if (gen !== this.generation) return;
    }

    const cleanedSpoken = sanitizeTextForSpeech(spokenText);
    const subPieces = (
      cleanedSpoken.length > 220 ? splitTextForSpeech(cleanedSpoken, 220) : [cleanedSpoken]
    ).filter((p) => hasSpeakableText(p));
    if (subPieces.length === 0) {
      this.cursor++;
      void this.speakCurrentCursor(gen);
      return;
    }
    let subIdx = 0;

    this.setState('playing');

    const speakSub = () => {
      if (gen !== this.generation || this.state !== 'playing') return;
      if (subIdx >= subPieces.length) {
        this.cursor++;
        void this.speakCurrentCursor(gen);
        return;
      }

      const utter = new SpeechSynthesisUtterance(subPieces[subIdx]);
      const voice = this.resolveBrowserVoice(effectiveRawVoice, targetLang);
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      } else {
        utter.lang = targetLang;
      }
      utter.rate = this.prefs.rate;

      utter.onend = () => {
        if (gen !== this.generation || this.state !== 'playing') return;
        subIdx++;
        speakSub();
      };

      utter.onerror = (ev) => {
        if (gen !== this.generation) return;
        const errCode = (ev as SpeechSynthesisErrorEvent).error;
        if (errCode === 'canceled' || errCode === 'interrupted') {
          return;
        }
        this.stop();
        this.callbacks.onError?.();
      };

      this.activeUtterance = utter;
      window.speechSynthesis.speak(utter);
    };

    speakSub();
  }

  private async speakCurrentCursor(gen: number): Promise<void> {
    if (gen !== this.generation) return;

    if (this.cursor >= this.queue.length) {
      this.callbacks.onHighlight(null);
      if (!this.advancePageFn) {
        this.stop();
        return;
      }
      this.setState('loading');
      const moved = await this.advancePageFn();
      if (gen !== this.generation) return;
      if (!moved) {
        this.stop();
        this.callbacks.onEndOfBook?.();
        return;
      }
      await this.loadPageAndSpeak(gen, 0);
      return;
    }

    const item = this.queue[this.cursor];
    this.callbacks.onHighlight(item.blockIdx >= 0 ? item.blockIdx : null);

    const lang = document.documentElement.lang || 'pt-BR';
    const target = this.resolveVoiceTarget(lang);
    const provider: TtsProvider = this.sessionForcedProvider ?? target.provider;

    if (provider === 'browser') {
      void this.speakChunkViaBrowser(
        gen,
        item,
        target.provider === 'browser' ? target.voiceId : ''
      );
      return;
    }

    const audioEl = this.ensureAudioEl();
    if (!audioEl) {
      if (this.isBrowserSpeechSupported()) {
        this.notifyOnce('fallback_offline');
        void this.speakChunkViaBrowser(gen, item, '');
      } else {
        this.stop();
        this.callbacks.onError?.();
      }
      return;
    }

    const baseNeuralVoiceId =
      this.sessionForcedProvider === 'edge' && target.provider !== 'edge'
        ? (this.prefs.lastEdgeVoiceURI || this.getDefaultEdgeVoiceURI(lang)).slice('edge:'.length)
        : target.voiceId;
    const neuralVoiceId = this.resolveBilingualVoiceAndLang(
      provider,
      baseNeuralVoiceId,
      item.blockIdx,
      lang
    ).voiceId;

    this.startKeepAlive();
    const alreadyCached = this.resolvedUrls.has(this.cursor);
    if (!alreadyCached) {
      this.setState('loading');
    }

    const currentIdx = this.cursor;
    let url: string;
    try {
      url = await this.fetchNeuralAudioUrl(gen, currentIdx, provider, neuralVoiceId);
    } catch (err) {
      if (gen !== this.generation) return;
      if ((err as { name?: string })?.name === 'AbortError') return;

      if (provider === 'local') {
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (!isOffline) {
          this.sessionForcedProvider = 'edge';
          this.clearPrefetchCache();
          void this.speakCurrentCursor(gen);
          return;
        }
        if (this.isBrowserSpeechSupported()) {
          this.notifyOnce('fallback_offline');
          void this.speakChunkViaBrowser(gen, item, '');
          return;
        }
      }

      if (provider === 'gemini') {
        const isKeyIssue =
          err instanceof TtsApiError &&
          (err.status === 401 || err.code === 'MISSING_API_KEY' || err.code === 'INVALID_API_KEY');
        this.notifyOnce(isKeyIssue ? 'gemini_key_invalid' : 'gemini_fallback_edge');
        this.sessionForcedProvider = 'edge';
        this.clearPrefetchCache();
        void this.speakCurrentCursor(gen);
        return;
      }

      if (err instanceof TtsApiError && err.code === 'EMPTY_AUDIO') {
        this.cursor++;
        void this.speakCurrentCursor(gen);
        return;
      }

      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (isOffline && this.isBrowserSpeechSupported()) {
        this.notifyOnce('fallback_offline');
        void this.speakChunkViaBrowser(gen, item, '');
        return;
      }

      this.consecutiveNeuralErrors++;
      if (this.consecutiveNeuralErrors < 3) {
        this.cursor++;
        void this.speakCurrentCursor(gen);
        return;
      }

      this.stop();
      this.callbacks.onError?.();
      return;
    }

    if (gen !== this.generation) return;

    audioEl.onended = () => {
      if (gen !== this.generation) return;
      this.prefetchMap.delete(currentIdx);
      this.resolvedUrls.delete(currentIdx);
      this.revokeUrl(url);
      this.cursor++;
      void this.speakCurrentCursor(gen);
    };

    audioEl.onerror = () => {
      if (gen !== this.generation) return;
      this.prefetchMap.delete(currentIdx);
      this.resolvedUrls.delete(currentIdx);
      this.revokeUrl(url);

      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const tries = this.chunkErrorRetries.get(currentIdx) ?? 0;
      if (!isOffline && tries < 1) {
        this.chunkErrorRetries.set(currentIdx, tries + 1);
        void this.speakCurrentCursor(gen);
        return;
      }
      if (isOffline && this.isBrowserSpeechSupported()) {
        this.notifyOnce('fallback_offline');
        void this.speakChunkViaBrowser(gen, item, '');
        return;
      }
      this.consecutiveNeuralErrors++;
      if (this.consecutiveNeuralErrors < 3) {
        this.cursor++;
        void this.speakCurrentCursor(gen);
        return;
      }
      this.stop();
      this.callbacks.onError?.();
    };

    audioEl.muted = false;
    audioEl.src = url;
    audioEl.playbackRate = this.prefs.rate;

    try {
      this.setState('playing');
      await audioEl.play();
      if (gen !== this.generation) return;
      this.consecutiveNeuralErrors = 0;
      this.updateMediaPositionState();
      this.prefetchNextChunk(gen, currentIdx + 1, provider, baseNeuralVoiceId, lang);
    } catch (err) {
      if (gen !== this.generation) return;
      const errName = (err as { name?: string })?.name;
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (errName !== 'NotAllowedError' && isOffline && this.isBrowserSpeechSupported()) {
        this.notifyOnce('fallback_offline');
        void this.speakChunkViaBrowser(gen, item, '');
        return;
      }
      this.stopKeepAlive();
      this.setState('paused');
    }
  }

  async speakStandaloneText(text: string): Promise<void> {
    if (!this.isSupported()) {
      this.callbacks.onError?.();
      return;
    }

    this.sessionForcedProvider = null;
    this.noticedCodes.clear();
    this.consecutiveNeuralErrors = 0;

    const isNeural = this.getActiveProvider() !== 'browser';
    const pieces = (
      isNeural
        ? splitFirstChunkFast(text, 160, 520)
        : splitTextForSpeech(text, 220)
    ).filter((piece) => hasSpeakableText(piece));
    if (pieces.length === 0) {
      this.callbacks.onEmpty?.();
      return;
    }

    const gen = ++this.generation;
    this.clearActiveSpeechAndAudio();
    this.unlockAudioElement();
    this.getBlocksFn = null;
    this.advancePageFn = null;
    this.retreatPageFn = null;
    this.peekNextBlocksFn = null;
    this.callbacks.onHighlight(null);
    this.queue = pieces.map((piece) => ({ blockIdx: -1, text: piece }));
    this.cursor = 0;
    this.registerMediaSessionHandlers();
    this.syncMediaSessionMetadata();
    void this.speakCurrentCursor(gen);
  }

  private async skipPage(delta: 1 | -1): Promise<void> {
    if (!this.getBlocksFn) return;
    const navFn = delta > 0 ? this.advancePageFn : this.retreatPageFn;
    if (!navFn) return;

    const gen = ++this.generation;
    this.setState('loading');
    this.startKeepAlive();
    this.clearActiveSpeechAndAudio();

    const moved = await navFn();
    if (gen !== this.generation) return;
    if (!moved) {
      if (delta > 0) {
        this.stop();
        this.callbacks.onEndOfBook?.();
      } else {
        await this.loadPageAndSpeak(gen, 0);
      }
      return;
    }
    await this.loadPageAndSpeak(gen, 0);
  }

  private async stepChunk(delta: 1 | -1): Promise<void> {
    if (this.queue.length === 0) {
      await this.skipPage(delta);
      return;
    }
    const targetIdx = this.cursor + delta;
    if (targetIdx < 0) {
      await this.skipPage(-1);
      return;
    }
    if (targetIdx >= this.queue.length) {
      await this.skipPage(1);
      return;
    }
    const gen = ++this.generation;
    const savedQueue = this.queue;
    this.clearActiveSpeechAndAudio();
    this.queue = savedQueue;
    this.cursor = targetIdx;
    this.startKeepAlive();
    void this.speakCurrentCursor(gen);
  }

  pause(): void {
    if (this.state !== 'playing' && this.state !== 'loading') return;
    this.generation++;
    this.stopKeepAlive();

    if (this.audioEl && this.audioEl.getAttribute('src') && !this.audioEl.paused) {
      this.audioEl.pause();
      this.setState('paused');
      return;
    }

    this.clearActiveSpeechAndAudio();
    this.setState('paused');
  }

  resume(): void {
    if (this.state !== 'paused' || !this.isSupported()) return;
    const gen = ++this.generation;
    this.registerMediaSessionHandlers();
    this.syncMediaSessionMetadata();

    if (this.audioEl && this.audioEl.getAttribute('src')) {
      const url = this.audioEl.getAttribute('src')!;
      const currentIdx = this.cursor;
      const lang = document.documentElement.lang || 'pt-BR';
      const target = this.resolveVoiceTarget(lang);
      const provider = this.sessionForcedProvider ?? target.provider;

      if (provider === 'edge' || provider === 'gemini') {
        const baseNeuralVoiceId =
          this.sessionForcedProvider === 'edge' && target.provider !== 'edge'
            ? (this.prefs.lastEdgeVoiceURI || this.getDefaultEdgeVoiceURI(lang)).slice(
                'edge:'.length
              )
            : target.voiceId;

        this.audioEl.onended = () => {
          if (gen !== this.generation) return;
          this.prefetchMap.delete(currentIdx);
          this.resolvedUrls.delete(currentIdx);
          this.revokeUrl(url);
          this.cursor++;
          void this.speakCurrentCursor(gen);
        };
        this.audioEl.playbackRate = this.prefs.rate;
        this.startKeepAlive();
        this.setState('playing');
        void this.audioEl.play().catch(() => {
          if (gen !== this.generation) return;
          this.clearActiveSpeechAndAudio();
          void this.speakCurrentCursor(gen);
        });
        this.updateMediaPositionState();
        this.prefetchNextChunk(gen, currentIdx + 1, provider, baseNeuralVoiceId, lang);
        return;
      }
    }

    void this.speakCurrentCursor(gen);
  }

  async togglePlayPause(
    getBlocks: () => Promise<SpeakableBlock[]>,
    advancePage: () => Promise<boolean>,
    retreatPage?: () => Promise<boolean>,
    peekNextBlocks?: () => Promise<SpeakableBlock[]>
  ): Promise<void> {
    if (this.state === 'playing' || this.state === 'loading') {
      this.pause();
    } else if (this.state === 'paused') {
      this.resume();
    } else {
      await this.start(getBlocks, advancePage, retreatPage, peekNextBlocks);
    }
  }

  clearSleepTimer(): void {
    if (this.sleepTimerInterval !== null) {
      window.clearInterval(this.sleepTimerInterval);
      this.sleepTimerInterval = null;
    }
    this.sleepTimerEndAt = null;
    if (this.audioEl) {
      try {
        this.audioEl.volume = 1;
      } catch {
        // ignore
      }
    }
    this.callbacks.onSleepTimerChange?.(null);
  }

  getSleepTimerRemainingSec(): number | null {
    if (!this.sleepTimerEndAt) return null;
    return Math.max(0, Math.ceil((this.sleepTimerEndAt - Date.now()) / 1000));
  }

  setSleepTimer(minutes: number | null): void {
    this.clearSleepTimer();
    if (!minutes || minutes <= 0) return;

    this.sleepTimerEndAt = Date.now() + minutes * 60 * 1000;
    this.callbacks.onSleepTimerChange?.(this.getSleepTimerRemainingSec());

    this.sleepTimerInterval = window.setInterval(() => {
      const remaining = this.getSleepTimerRemainingSec();
      if (remaining === null) {
        this.clearSleepTimer();
        return;
      }
      if (this.audioEl && remaining <= 4 && remaining > 0) {
        try {
          this.audioEl.volume = Math.max(0.08, Math.min(1, remaining / 4));
        } catch {
          // ignore
        }
      }
      if (remaining <= 0) {
        this.clearSleepTimer();
        this.pause();
        this.callbacks.onSleepTimerDone?.();
        return;
      }
      this.callbacks.onSleepTimerChange?.(remaining);
    }, 1000);
  }

  stop(): void {
    this.generation++;
    this.clearSleepTimer();
    this.sessionForcedProvider = null;
    this.noticedCodes.clear();
    this.consecutiveNeuralErrors = 0;
    this.stopKeepAlive();
    this.clearActiveSpeechAndAudio();
    this.clearCrossPageCache();
    this.queue = [];
    this.cursor = 0;
    this.callbacks.onHighlight(null);
    if (this.state !== 'idle') {
      this.setState('idle');
    }
  }

  cycleRate(): number {
    const idx = TTS_SPEED_OPTIONS.findIndex((r) => Math.abs(r - this.prefs.rate) < 0.05);
    const next = TTS_SPEED_OPTIONS[(idx + 1) % TTS_SPEED_OPTIONS.length];
    this.setRate(next);
    return next;
  }

  setRate(rate: number): void {
    this.prefs.rate = Math.max(0.7, Math.min(2.2, rate));
    saveTtsPrefs(this.prefs);

    if (
      (this.state === 'playing' || this.state === 'paused') &&
      this.audioEl &&
      this.audioEl.getAttribute('src')
    ) {
      this.audioEl.playbackRate = this.prefs.rate;
      return;
    }

    if (this.state === 'playing' || this.state === 'loading') {
      const gen = ++this.generation;
      this.clearActiveSpeechAndAudio();
      void this.speakCurrentCursor(gen);
    }
  }

  setVoice(voiceURI: string): void {
    this.sessionForcedProvider = null;
    this.noticedCodes.clear();
    this.prefs.voiceURI = voiceURI;

    if (voiceURI.startsWith('gemini:')) {
      this.prefs.geminiEnabled = true;
      this.prefs.lastGeminiVoiceURI = voiceURI;
    } else if (voiceURI.startsWith('local:')) {
      this.prefs.geminiEnabled = false;
    } else if (voiceURI.startsWith('edge:')) {
      this.prefs.geminiEnabled = false;
      this.prefs.lastEdgeVoiceURI = voiceURI;
    } else if (voiceURI.startsWith('browser:')) {
      this.prefs.geminiEnabled = false;
    } else {
      this.prefs.geminiEnabled = false;
    }

    saveTtsPrefs(this.prefs);
    this.clearCrossPageCache();
    if (this.state === 'playing' || this.state === 'loading') {
      const gen = ++this.generation;
      this.clearActiveSpeechAndAudio();
      void this.speakCurrentCursor(gen);
    } else if (this.state === 'paused') {
      this.clearActiveSpeechAndAudio();
    }
  }

  setGeminiEnabled(enabled: boolean): void {
    this.sessionForcedProvider = null;
    this.noticedCodes.clear();
    this.prefs.geminiEnabled = enabled;

    if (enabled) {
      if (this.prefs.voiceURI.startsWith('edge:')) {
        this.prefs.lastEdgeVoiceURI = this.prefs.voiceURI;
      }
      this.prefs.voiceURI = this.prefs.lastGeminiVoiceURI || 'gemini:Sulafat';
    } else {
      if (this.prefs.voiceURI.startsWith('gemini:')) {
        this.prefs.lastGeminiVoiceURI = this.prefs.voiceURI;
      }
      this.prefs.voiceURI = this.prefs.lastEdgeVoiceURI || '';
    }

    saveTtsPrefs(this.prefs);
    this.clearCrossPageCache();
    if (this.state === 'playing' || this.state === 'loading') {
      const gen = ++this.generation;
      this.clearActiveSpeechAndAudio();
      void this.speakCurrentCursor(gen);
    } else if (this.state === 'paused') {
      this.clearActiveSpeechAndAudio();
    }
  }

  setBilingualMode(mode: TtsBilingualMode): void {
    this.sessionForcedProvider = null;
    this.noticedCodes.clear();
    this.prefs.bilingualMode = mode;
    saveTtsPrefs(this.prefs);
    this.clearCrossPageCache();

    if (this.state === 'playing' || this.state === 'loading') {
      const gen = ++this.generation;
      this.clearActiveSpeechAndAudio();
      void this.speakCurrentCursor(gen);
    } else if (this.state === 'paused') {
      this.clearActiveSpeechAndAudio();
    }
  }
}
