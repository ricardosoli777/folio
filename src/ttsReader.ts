export type TtsState = 'idle' | 'loading' | 'playing' | 'paused';
export type TtsProvider = 'edge' | 'openai' | 'browser';
export type TtsBilingualMode = 'off' | 'en-to-pt' | 'pt-to-en';
export type TtsNoticeCode = 'fallback_offline' | 'openai_key_invalid' | 'openai_fallback_edge';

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

interface TtsPrefs {
  rate: number;
  voiceURI: string;
  openAiEnabled: boolean;
  lastEdgeVoiceURI: string;
  lastOpenAiVoiceURI: string;
  bilingualMode: TtsBilingualMode;
}

const TTS_PREFS_KEY = 'folio.tts.v1';

// Tiny silent WAV for mobile/iOS autoplay unlock during synchronous user gesture
const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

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
    voiceURI: 'edge:en-US-AndrewMultilingualNeural',
    name: 'Andrew (EN/PT · Male)',
    lang: 'en-US',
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

export const OPENAI_NEURAL_VOICES: readonly TtsVoiceOption[] = [
  { voiceURI: 'openai:coral', name: 'Coral (OpenAI Neural)', lang: 'multi', provider: 'openai' },
  { voiceURI: 'openai:nova', name: 'Nova (OpenAI Neural)', lang: 'multi', provider: 'openai' },
  { voiceURI: 'openai:onyx', name: 'Onyx (OpenAI Neural)', lang: 'multi', provider: 'openai' },
  { voiceURI: 'openai:sage', name: 'Sage (OpenAI Neural)', lang: 'multi', provider: 'openai' },
  { voiceURI: 'openai:alloy', name: 'Alloy (OpenAI Neural)', lang: 'multi', provider: 'openai' },
  { voiceURI: 'openai:echo', name: 'Echo (OpenAI Neural)', lang: 'multi', provider: 'openai' },
  { voiceURI: 'openai:shimmer', name: 'Shimmer (OpenAI Neural)', lang: 'multi', provider: 'openai' }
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

export function splitTextForSpeech(text: string, maxChars = 220): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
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
  return uri.startsWith('edge:') || uri.startsWith('openai:') || uri.startsWith('browser:');
}

function loadTtsPrefs(): TtsPrefs {
  try {
    const raw = localStorage.getItem(TTS_PREFS_KEY);
    if (!raw) {
      return {
        rate: 1.0,
        voiceURI: '',
        openAiEnabled: false,
        lastEdgeVoiceURI: '',
        lastOpenAiVoiceURI: 'openai:coral',
        bilingualMode: 'off'
      };
    }
    const parsed = JSON.parse(raw) as Partial<TtsPrefs>;
    const rate =
      typeof parsed.rate === 'number' && parsed.rate >= 0.7 && parsed.rate <= 2.2
        ? parsed.rate
        : 1.0;
    const rawVoice = typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '';
    const voiceURI = isPrefixedVoiceUri(rawVoice) ? rawVoice : '';
    const openAiEnabled = Boolean(parsed.openAiEnabled) && voiceURI.startsWith('openai:');
    const lastEdgeVoiceURI =
      typeof parsed.lastEdgeVoiceURI === 'string' && parsed.lastEdgeVoiceURI.startsWith('edge:')
        ? parsed.lastEdgeVoiceURI
        : '';
    const lastOpenAiVoiceURI =
      typeof parsed.lastOpenAiVoiceURI === 'string' &&
      parsed.lastOpenAiVoiceURI.startsWith('openai:')
        ? parsed.lastOpenAiVoiceURI
        : 'openai:coral';
    const bilingualMode: TtsBilingualMode =
      parsed.bilingualMode === 'en-to-pt' || parsed.bilingualMode === 'pt-to-en'
        ? parsed.bilingualMode
        : 'off';
    return {
      rate,
      voiceURI,
      openAiEnabled,
      lastEdgeVoiceURI,
      lastOpenAiVoiceURI,
      bilingualMode
    };
  } catch {
    return {
      rate: 1.0,
      voiceURI: '',
      openAiEnabled: false,
      lastEdgeVoiceURI: '',
      lastOpenAiVoiceURI: 'openai:coral',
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
  getOpenAiApiKey?: () => Promise<string>;
  onNotice?: (code: TtsNoticeCode) => void;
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

  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private audioUnlocked = false;
  private audioAbort: AbortController | null = null;
  private prefetchMap = new Map<number, Promise<string>>();
  private resolvedUrls = new Map<number, string>();
  private activeObjectUrls = new Set<string>();
  private sessionForcedProvider: TtsProvider | null = null;
  private noticedCodes = new Set<TtsNoticeCode>();

  constructor(callbacks: TtsReaderCallbacks) {
    this.callbacks = callbacks;
    this.prefs = loadTtsPrefs();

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

  get rate(): number {
    return this.prefs.rate;
  }

  get voiceURI(): string {
    return this.prefs.voiceURI;
  }

  get isOpenAiEnabled(): boolean {
    return this.prefs.openAiEnabled;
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
        ? 'en-US-AndrewMultilingualNeural'
        : baseVoiceId;
    return { voiceId, targetLang: 'en-US' };
  }

  getDefaultEdgeVoiceURI(preferredLangPrefix?: string): string {
    const lang = (preferredLangPrefix || document.documentElement.lang || 'pt-BR').toLowerCase();
    return lang.startsWith('en')
      ? 'edge:en-US-AndrewMultilingualNeural'
      : 'edge:pt-BR-FranciscaNeural';
  }

  getEffectiveVoiceURI(preferredLangPrefix?: string): string {
    if (this.prefs.voiceURI) {
      if (this.prefs.voiceURI.startsWith('openai:') && !this.prefs.openAiEnabled) {
        return this.prefs.lastEdgeVoiceURI || this.getDefaultEdgeVoiceURI(preferredLangPrefix);
      }
      return this.prefs.voiceURI;
    }
    if (this.prefs.openAiEnabled) {
      return this.prefs.lastOpenAiVoiceURI || 'openai:coral';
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
    if (uri.startsWith('openai:') && this.prefs.openAiEnabled) {
      return {
        provider: 'openai',
        voiceURI: uri,
        voiceId: uri.slice('openai:'.length) || 'coral'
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
    this.callbacks.onStateChange(next);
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
    }
    return this.audioEl;
  }

  private unlockAudioElement(): void {
    const el = this.ensureAudioEl();
    if (!el) return;
    if (this.audioUnlocked || el.getAttribute('src')) return;
    this.audioUnlocked = true;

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
    for (const url of this.activeObjectUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    this.activeObjectUrls.clear();
  }

  private clearActiveSpeechAndAudio(): void {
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
    advancePage: () => Promise<boolean>
  ): Promise<void> {
    if (!this.isSupported()) {
      this.callbacks.onError?.();
      return;
    }

    this.getBlocksFn = getBlocks;
    this.advancePageFn = advancePage;
    this.sessionForcedProvider = null;
    this.noticedCodes.clear();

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

    let blocks = await this.getBlocksFn();
    if (gen !== this.generation) return;

    let streak = emptyStreak;
    while (blocks.length === 0 && streak < 5) {
      const moved = await this.advancePageFn();
      if (gen !== this.generation) return;
      if (!moved) break;
      streak++;
      blocks = await this.getBlocksFn();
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
      const pieces =
        isNeural && items.length === 0
          ? splitFirstChunkFast(block.text, 160, 520)
          : splitTextForSpeech(block.text, isNeural ? 520 : 220);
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

  private async fetchNeuralAudioUrl(
    gen: number,
    chunkIdx: number,
    provider: 'edge' | 'openai',
    voiceId: string
  ): Promise<string> {
    const existing = this.prefetchMap.get(chunkIdx);
    if (existing) return existing;

    const item = this.queue[chunkIdx];
    if (!item) {
      throw new Error('OUT_OF_RANGE');
    }

    if (!this.audioAbort || this.audioAbort.signal.aborted) {
      this.audioAbort = new AbortController();
    }
    const signal = this.audioAbort.signal;

    const job = (async () => {
      let textToSpeak = item.text;
      const mode = this.prefs.bilingualMode;
      if (mode !== 'off' && item.blockIdx >= 0 && this.callbacks.translateSpeechText) {
        textToSpeak = await this.callbacks.translateSpeechText(item.text, mode, signal);
        if (gen !== this.generation || signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
      }

      const userApiKey =
        provider === 'openai' && this.callbacks.getOpenAiApiKey
          ? await this.callbacks.getOpenAiApiKey()
          : '';

      if (gen !== this.generation || signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const res = await fetch('./api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          text: textToSpeak || item.text,
          provider,
          voice: voiceId,
          userApiKey: userApiKey || undefined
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

  private prefetchNextChunk(gen: number, nextIdx: number, provider: 'edge' | 'openai', voiceId: string): void {
    if (gen !== this.generation || nextIdx >= this.queue.length) return;
    if (this.prefetchMap.has(nextIdx)) return;
    void this.fetchNeuralAudioUrl(gen, nextIdx, provider, voiceId).catch(() => undefined);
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

    const subPieces =
      spokenText.length > 220 ? splitTextForSpeech(spokenText, 220) : [spokenText];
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
      const moved = await this.advancePageFn();
      if (gen !== this.generation) return;
      if (!moved) {
        this.stop();
        this.callbacks.onEndOfBook?.();
        return;
      }
      window.setTimeout(() => {
        void this.loadPageAndSpeak(gen, 0);
      }, 120);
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
        this.sessionForcedProvider = 'browser';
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

      if (provider === 'openai') {
        const isKeyIssue =
          err instanceof TtsApiError &&
          (err.status === 401 || err.code === 'MISSING_API_KEY' || err.code === 'INVALID_API_KEY');
        this.notifyOnce(isKeyIssue ? 'openai_key_invalid' : 'openai_fallback_edge');
        this.sessionForcedProvider = 'edge';
        this.clearPrefetchCache();
        void this.speakCurrentCursor(gen);
        return;
      }

      if (this.isBrowserSpeechSupported()) {
        this.notifyOnce('fallback_offline');
        this.sessionForcedProvider = 'browser';
        this.clearPrefetchCache();
        void this.speakChunkViaBrowser(gen, item, '');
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
      if (this.isBrowserSpeechSupported()) {
        this.notifyOnce('fallback_offline');
        this.sessionForcedProvider = 'browser';
        this.clearPrefetchCache();
        void this.speakChunkViaBrowser(gen, item, '');
      } else {
        this.stop();
        this.callbacks.onError?.();
      }
    };

    audioEl.muted = false;
    audioEl.src = url;
    audioEl.playbackRate = this.prefs.rate;

    try {
      this.setState('playing');
      await audioEl.play();
      if (gen !== this.generation) return;
      this.prefetchNextChunk(gen, currentIdx + 1, provider, neuralVoiceId);
    } catch {
      if (gen !== this.generation) return;
      if (this.isBrowserSpeechSupported()) {
        this.notifyOnce('fallback_offline');
        this.sessionForcedProvider = 'browser';
        this.clearPrefetchCache();
        void this.speakChunkViaBrowser(gen, item, '');
      } else {
        this.stop();
        this.callbacks.onError?.();
      }
    }
  }

  async speakStandaloneText(text: string): Promise<void> {
    if (!this.isSupported()) {
      this.callbacks.onError?.();
      return;
    }

    this.sessionForcedProvider = null;
    this.noticedCodes.clear();

    const isNeural = this.getActiveProvider() !== 'browser';
    const pieces = isNeural
      ? splitFirstChunkFast(text, 160, 520)
      : splitTextForSpeech(text, 220);
    if (pieces.length === 0) {
      this.callbacks.onEmpty?.();
      return;
    }

    const gen = ++this.generation;
    this.clearActiveSpeechAndAudio();
    this.unlockAudioElement();
    this.getBlocksFn = null;
    this.advancePageFn = null;
    this.callbacks.onHighlight(null);
    this.queue = pieces.map((piece) => ({ blockIdx: -1, text: piece }));
    this.cursor = 0;
    void this.speakCurrentCursor(gen);
  }

  pause(): void {
    if (this.state !== 'playing' && this.state !== 'loading') return;
    this.generation++;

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

    if (this.audioEl && this.audioEl.getAttribute('src')) {
      const url = this.audioEl.getAttribute('src')!;
      const currentIdx = this.cursor;
      const lang = document.documentElement.lang || 'pt-BR';
      const target = this.resolveVoiceTarget(lang);
      const provider = this.sessionForcedProvider ?? target.provider;

      if (provider === 'edge' || provider === 'openai') {
        const baseNeuralVoiceId =
          this.sessionForcedProvider === 'edge' && target.provider !== 'edge'
            ? (this.prefs.lastEdgeVoiceURI || this.getDefaultEdgeVoiceURI(lang)).slice(
                'edge:'.length
              )
            : target.voiceId;
        const nextItemBlockIdx = this.queue[currentIdx + 1]?.blockIdx ?? -1;
        const neuralVoiceId = this.resolveBilingualVoiceAndLang(
          provider,
          baseNeuralVoiceId,
          nextItemBlockIdx,
          lang
        ).voiceId;

        this.audioEl.onended = () => {
          if (gen !== this.generation) return;
          this.prefetchMap.delete(currentIdx);
          this.resolvedUrls.delete(currentIdx);
          this.revokeUrl(url);
          this.cursor++;
          void this.speakCurrentCursor(gen);
        };
        this.audioEl.playbackRate = this.prefs.rate;
        this.setState('playing');
        void this.audioEl.play().catch(() => {
          if (gen !== this.generation) return;
          this.clearActiveSpeechAndAudio();
          void this.speakCurrentCursor(gen);
        });
        this.prefetchNextChunk(gen, currentIdx + 1, provider, neuralVoiceId);
        return;
      }
    }

    void this.speakCurrentCursor(gen);
  }

  async togglePlayPause(
    getBlocks: () => Promise<SpeakableBlock[]>,
    advancePage: () => Promise<boolean>
  ): Promise<void> {
    if (this.state === 'playing' || this.state === 'loading') {
      this.pause();
    } else if (this.state === 'paused') {
      this.resume();
    } else {
      await this.start(getBlocks, advancePage);
    }
  }

  stop(): void {
    this.generation++;
    this.sessionForcedProvider = null;
    this.noticedCodes.clear();
    this.clearActiveSpeechAndAudio();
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

    if (voiceURI.startsWith('openai:')) {
      this.prefs.openAiEnabled = true;
      this.prefs.lastOpenAiVoiceURI = voiceURI;
    } else if (voiceURI.startsWith('edge:')) {
      this.prefs.openAiEnabled = false;
      this.prefs.lastEdgeVoiceURI = voiceURI;
    } else if (voiceURI.startsWith('browser:')) {
      this.prefs.openAiEnabled = false;
    } else {
      this.prefs.openAiEnabled = false;
    }

    saveTtsPrefs(this.prefs);
    if (this.state === 'playing' || this.state === 'loading') {
      const gen = ++this.generation;
      this.clearActiveSpeechAndAudio();
      void this.speakCurrentCursor(gen);
    } else if (this.state === 'paused') {
      this.clearActiveSpeechAndAudio();
    }
  }

  setOpenAiEnabled(enabled: boolean): void {
    this.sessionForcedProvider = null;
    this.noticedCodes.clear();
    this.prefs.openAiEnabled = enabled;

    if (enabled) {
      if (this.prefs.voiceURI.startsWith('edge:')) {
        this.prefs.lastEdgeVoiceURI = this.prefs.voiceURI;
      }
      this.prefs.voiceURI = this.prefs.lastOpenAiVoiceURI || 'openai:coral';
    } else {
      if (this.prefs.voiceURI.startsWith('openai:')) {
        this.prefs.lastOpenAiVoiceURI = this.prefs.voiceURI;
      }
      this.prefs.voiceURI = this.prefs.lastEdgeVoiceURI || '';
    }

    saveTtsPrefs(this.prefs);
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

    if (this.state === 'playing' || this.state === 'loading') {
      const gen = ++this.generation;
      this.clearActiveSpeechAndAudio();
      void this.speakCurrentCursor(gen);
    } else if (this.state === 'paused') {
      this.clearActiveSpeechAndAudio();
    }
  }
}
