import type { ReflowBlock } from './types';

export interface TranslatorProgress {
  phase: 'preparing' | 'downloading' | 'translating';
  percent: number;
  done?: number;
  total?: number;
}

export interface LocalTranslationSession {
  engine: 'chrome' | 'local-model';
  maxChunkChars: number;
  translate: (text: string) => Promise<string>;
  destroy: () => void;
}

interface ChromeTranslatorInstance {
  translate: (input: string) => Promise<string>;
  destroy?: () => void;
}

interface ChromeTranslatorMonitor {
  addEventListener: (
    type: 'downloadprogress',
    listener: (ev: { loaded?: number; total?: number }) => void
  ) => void;
}

interface ChromeTranslatorGlobal {
  availability: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
  create: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
    signal?: AbortSignal;
    monitor?: (m: ChromeTranslatorMonitor) => void;
  }) => Promise<ChromeTranslatorInstance>;
}

interface TransformersModule {
  env: {
    allowLocalModels: boolean;
    useBrowserCache: boolean;
  };
  pipeline: (
    task: 'translation',
    model: string,
    opts?: {
      dtype?: string;
      progress_callback?: (info: { status?: string; progress?: number }) => void;
    }
  ) => Promise<(input: string) => Promise<Array<{ translation_text?: string }>>>;
}

const TRANSFORMERS_CDN =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/dist/transformers.min.js';
const LOCAL_EN_PT_MODEL = 'Xenova/opus-mt-en-ROMANCE';

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Translation aborted', 'AbortError');
  }
}

async function tryChromeBuiltInTranslator(
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<LocalTranslationSession | null> {
  const api = (globalThis as { Translator?: ChromeTranslatorGlobal }).Translator;
  if (!api || typeof api.availability !== 'function' || typeof api.create !== 'function') {
    return null;
  }

  const opts = { sourceLanguage: 'en', targetLanguage: 'pt' };
  const status = await api.availability(opts);
  if (status === 'unavailable') {
    return null;
  }

  checkAborted(signal);
  onProgress({ phase: status === 'available' ? 'preparing' : 'downloading', percent: 0 });

  const instance = await api.create({
    ...opts,
    signal,
    monitor: (m) => {
      m.addEventListener('downloadprogress', (ev) => {
        const raw =
          ev.total && ev.total > 0
            ? (ev.loaded ?? 0) / ev.total
            : (ev.loaded ?? 0);
        const pct = Math.max(0, Math.min(100, Math.round((raw <= 1 ? raw * 100 : raw))));
        onProgress({ phase: 'downloading', percent: pct });
      });
    }
  });

  return {
    engine: 'chrome',
    maxChunkChars: 1600,
    translate: (text: string) => instance.translate(text),
    destroy: () => {
      try {
        instance.destroy?.();
      } catch {
        // ignore cleanup errors
      }
    }
  };
}

async function createUniversalBrowserTranslator(
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<LocalTranslationSession> {
  checkAborted(signal);
  onProgress({ phase: 'downloading', percent: 5 });

  const mod = (await import(/* @vite-ignore */ TRANSFORMERS_CDN)) as unknown as TransformersModule;
  checkAborted(signal);

  mod.env.allowLocalModels = false;
  mod.env.useBrowserCache = true;

  let highestPct = 5;
  const runPipeline = await mod.pipeline('translation', LOCAL_EN_PT_MODEL, {
    dtype: 'q8',
    progress_callback: (info) => {
      if (typeof info.progress === 'number') {
        const pct = Math.max(highestPct, Math.min(99, Math.round(info.progress)));
        highestPct = pct;
        onProgress({ phase: 'downloading', percent: pct });
      }
    }
  });

  checkAborted(signal);

  return {
    engine: 'local-model',
    maxChunkChars: 320,
    translate: async (text: string) => {
      const out = await runPipeline(`>>pt<< ${text}`);
      return out[0]?.translation_text?.trim() || text;
    },
    destroy: () => undefined
  };
}

/**
 * Creates a zero-API-key EN -> PT translator session.
 * Must be invoked directly inside the click user-gesture so Chrome's built-in Translator API
 * receives activation when downloading the on-device language pack.
 */
export async function createEnToPtTranslator(
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<LocalTranslationSession> {
  onProgress({ phase: 'preparing', percent: 0 });

  try {
    const chromeSession = await tryChromeBuiltInTranslator(onProgress, signal);
    if (chromeSession) {
      return chromeSession;
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw err;
    }
    // Fall back to universal local browser model if Chrome built-in API is blocked or unsupported
  }

  return createUniversalBrowserTranslator(onProgress, signal);
}

function splitIntoChunks(text: string, maxChars: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.match(/[^.!?]+[.!?]*\s*/g) ?? [clean];
  const chunks: string[] = [];
  let buf = '';

  for (const s of sentences) {
    const part = s.trim();
    if (!part) continue;
    if (part.length > maxChars) {
      if (buf) {
        chunks.push(buf);
        buf = '';
      }
      const words = part.split(/\s+/);
      for (const word of words) {
        if (!buf) buf = word;
        else if (buf.length + 1 + word.length <= maxChars) buf += ' ' + word;
        else {
          chunks.push(buf);
          buf = word;
        }
      }
      continue;
    }

    if (!buf) buf = part;
    else if (buf.length + 1 + part.length <= maxChars) buf += ' ' + part;
    else {
      chunks.push(buf);
      buf = part;
    }
  }

  if (buf) chunks.push(buf);
  return chunks;
}

export async function translatePlainText(
  text: string,
  session: LocalTranslationSession,
  signal?: AbortSignal
): Promise<string> {
  const chunks = splitIntoChunks(text, session.maxChunkChars);
  if (chunks.length === 0) return '';

  const translated: string[] = [];
  for (const chunk of chunks) {
    checkAborted(signal);
    const out = await session.translate(chunk);
    translated.push(out.trim());
  }
  return translated.join(' ').replace(/\s+/g, ' ').trim();
}

export async function translateReflowBlocks(
  blocks: ReflowBlock[],
  session: LocalTranslationSession,
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<ReflowBlock[]> {
  const result: ReflowBlock[] = [];
  const total = blocks.length;

  for (let i = 0; i < total; i++) {
    checkAborted(signal);
    const block = blocks[i];
    const clean = block.text.replace(/\s+/g, ' ').trim();

    if (!clean) {
      continue;
    }

    const translatedText = await translatePlainText(clean, session, signal);
    result.push({
      kind: block.kind,
      text: translatedText || clean
    });

    const done = i + 1;
    const pct = Math.min(100, Math.round((done / Math.max(1, total)) * 100));
    onProgress({
      phase: 'translating',
      done,
      total,
      percent: pct
    });
  }

  return result;
}
