export type TtsState = 'idle' | 'playing' | 'paused';

export interface TtsVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
}

export interface SpeakableBlock {
  idx: number;
  text: string;
}

interface TtsPrefs {
  rate: number;
  voiceURI: string;
}

const TTS_PREFS_KEY = 'folio.tts.v1';

export const TTS_SPEED_OPTIONS = [0.85, 1.0, 1.25, 1.5, 1.75] as const;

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

function loadTtsPrefs(): TtsPrefs {
  try {
    const raw = localStorage.getItem(TTS_PREFS_KEY);
    if (!raw) return { rate: 1.0, voiceURI: '' };
    const parsed = JSON.parse(raw) as Partial<TtsPrefs>;
    const rate =
      typeof parsed.rate === 'number' && parsed.rate >= 0.7 && parsed.rate <= 2.2
        ? parsed.rate
        : 1.0;
    const voiceURI = typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '';
    return { rate, voiceURI };
  } catch {
    return { rate: 1.0, voiceURI: '' };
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
}

interface SpeechChunkItem {
  blockIdx: number;
  text: string;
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

  constructor(callbacks: TtsReaderCallbacks) {
    this.callbacks = callbacks;
    this.prefs = loadTtsPrefs();

    if (this.isSupported() && typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        this.callbacks.onVoicesChanged?.();
      });
    }
  }

  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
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

  listVoices(preferredLangPrefix: string): TtsVoiceOption[] {
    if (!this.isSupported()) return [];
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
      if (name.includes('natural') || name.includes('neural') || name.includes('google')) score += 20;
      if (name.includes('microsoft') && (name.includes('online') || name.includes('natural'))) score += 15;
      if (v.localService) score += 5;
      return score;
    };

    return [...raw]
      .sort((a, b) => scoreVoice(b) - scoreVoice(a) || a.name.localeCompare(b.name))
      .map((v) => ({ voiceURI: v.voiceURI, name: v.name, lang: v.lang }));
  }

  private resolveSelectedVoice(preferredLangPrefix: string): SpeechSynthesisVoice | null {
    if (!this.isSupported()) return null;
    const voices = window.speechSynthesis.getVoices() ?? [];
    if (voices.length === 0) return null;

    if (this.prefs.voiceURI) {
      const exact = voices.find((v) => v.voiceURI === this.prefs.voiceURI);
      if (exact) return exact;
    }

    const sorted = this.listVoices(preferredLangPrefix);
    const top = sorted[0];
    return top ? (voices.find((v) => v.voiceURI === top.voiceURI) ?? null) : null;
  }

  private setState(next: TtsState): void {
    this.state = next;
    this.callbacks.onStateChange(next);
  }

  private clearActiveUtterance(): void {
    if (this.activeUtterance) {
      this.activeUtterance.onend = null;
      this.activeUtterance.onerror = null;
      this.activeUtterance = null;
    }
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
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
    const gen = ++this.generation;
    this.clearActiveUtterance();
    this.queue = [];
    this.cursor = 0;

    await this.loadPageAndSpeak(gen, 0);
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

    const items: SpeechChunkItem[] = [];
    for (const block of blocks) {
      const pieces = splitTextForSpeech(block.text, 220);
      for (const piece of pieces) {
        items.push({ blockIdx: block.idx, text: piece });
      }
    }

    if (items.length === 0) {
      this.stop();
      this.callbacks.onEmpty?.();
      return;
    }

    this.queue = items;
    this.cursor = 0;
    this.setState('playing');
    this.speakCurrentCursor(gen);
  }

  private speakCurrentCursor(gen: number): void {
    if (gen !== this.generation || this.state !== 'playing') return;

    if (this.cursor >= this.queue.length) {
      this.callbacks.onHighlight(null);
      if (!this.advancePageFn) {
        this.stop();
        return;
      }
      void this.advancePageFn().then((moved) => {
        if (gen !== this.generation || this.state !== 'playing') return;
        if (!moved) {
          this.stop();
          this.callbacks.onEndOfBook?.();
          return;
        }
        window.setTimeout(() => {
          void this.loadPageAndSpeak(gen, 0);
        }, 120);
      });
      return;
    }

    const item = this.queue[this.cursor];
    this.callbacks.onHighlight(item.blockIdx >= 0 ? item.blockIdx : null);

    const utter = new SpeechSynthesisUtterance(item.text);
    const voice = this.resolveSelectedVoice(document.documentElement.lang || 'pt-BR');
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = document.documentElement.lang || 'pt-BR';
    }
    utter.rate = this.prefs.rate;

    utter.onend = () => {
      if (gen !== this.generation || this.state !== 'playing') return;
      this.cursor++;
      this.speakCurrentCursor(gen);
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
  }

  async speakStandaloneText(text: string): Promise<void> {
    if (!this.isSupported()) {
      this.callbacks.onError?.();
      return;
    }

    const pieces = splitTextForSpeech(text, 220);
    if (pieces.length === 0) {
      this.callbacks.onEmpty?.();
      return;
    }

    const gen = ++this.generation;
    this.clearActiveUtterance();
    this.getBlocksFn = null;
    this.advancePageFn = null;
    this.callbacks.onHighlight(null);
    this.queue = pieces.map((piece) => ({ blockIdx: -1, text: piece }));
    this.cursor = 0;
    this.setState('playing');
    this.speakCurrentCursor(gen);
  }

  pause(): void {
    if (this.state !== 'playing' || !this.isSupported()) return;
    this.generation++;
    this.clearActiveUtterance();
    this.setState('paused');
  }

  resume(): void {
    if (this.state !== 'paused' || !this.isSupported()) return;
    const gen = ++this.generation;
    this.setState('playing');
    this.speakCurrentCursor(gen);
  }

  async togglePlayPause(
    getBlocks: () => Promise<SpeakableBlock[]>,
    advancePage: () => Promise<boolean>
  ): Promise<void> {
    if (this.state === 'playing') {
      this.pause();
    } else if (this.state === 'paused') {
      this.resume();
    } else {
      await this.start(getBlocks, advancePage);
    }
  }

  stop(): void {
    this.generation++;
    this.clearActiveUtterance();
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
    if (this.state === 'playing') {
      const gen = ++this.generation;
      this.clearActiveUtterance();
      this.speakCurrentCursor(gen);
    }
  }

  setVoice(voiceURI: string): void {
    this.prefs.voiceURI = voiceURI;
    saveTtsPrefs(this.prefs);
    if (this.state === 'playing') {
      const gen = ++this.generation;
      this.clearActiveUtterance();
      this.speakCurrentCursor(gen);
    }
  }
}
