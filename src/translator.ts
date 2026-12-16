import type { ReflowBlock } from './types';

export interface TranslatorProgress {
  phase: 'preparing' | 'downloading' | 'translating';
  percent: number;
  done?: number;
  total?: number;
  engine?: 'chrome' | 'local-model';
}

export interface LocalTranslationSession {
  engine: 'chrome' | 'local-model';
  maxChunkChars: number;
  translate: (text: string) => Promise<string>;
  translateBatch: (texts: string[], signal?: AbortSignal) => Promise<string[]>;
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

type TranslationPipelineOutput =
  | Array<{ translation_text?: string }>
  | { translation_text?: string };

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
      device?: string;
      progress_callback?: (info: { status?: string; progress?: number }) => void;
    }
  ) => Promise<(input: string | string[]) => Promise<TranslationPipelineOutput>>;
}

const TRANSFORMERS_CDN =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/dist/transformers.min.js';
const LOCAL_EN_PT_MODEL = 'Xenova/opus-mt-en-ROMANCE';

let cachedSession: LocalTranslationSession | null = null;
let pendingSessionPromise: Promise<LocalTranslationSession> | null = null;

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Translation aborted', 'AbortError');
  }
}

async function hasWebGpuAdapter(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<unknown | null> };
    };
    if (!nav.gpu || typeof nav.gpu.requestAdapter !== 'function') return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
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
  onProgress({
    phase: status === 'available' ? 'preparing' : 'downloading',
    percent: 0,
    engine: 'chrome'
  });

  const instance = await api.create({
    ...opts,
    signal,
    monitor: (m) => {
      m.addEventListener('downloadprogress', (ev) => {
        const raw =
          ev.total && ev.total > 0
            ? (ev.loaded ?? 0) / ev.total
            : (ev.loaded ?? 0);
        const pct = Math.max(0, Math.min(100, Math.round(raw <= 1 ? raw * 100 : raw)));
        onProgress({ phase: 'downloading', percent: pct, engine: 'chrome' });
      });
    }
  });

  return {
    engine: 'chrome',
    maxChunkChars: 1600,
    translate: (text: string) => instance.translate(text),
    translateBatch: async (texts: string[], batchSignal?: AbortSignal) => {
      const results: string[] = [];
      for (let i = 0; i < texts.length; i += 4) {
        checkAborted(batchSignal);
        const slice = texts.slice(i, i + 4);
        const batchOut = await Promise.all(slice.map((item) => instance.translate(item)));
        results.push(...batchOut);
      }
      return results;
    },
    destroy: () => undefined
  };
}

function extractTranslatedTexts(output: TranslationPipelineOutput, fallbacks: string[]): string[] {
  if (Array.isArray(output)) {
    return fallbacks.map((orig, idx) => output[idx]?.translation_text?.trim() || orig);
  }
  return [output?.translation_text?.trim() || fallbacks[0] || ''];
}

async function createUniversalBrowserTranslator(
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<LocalTranslationSession> {
  checkAborted(signal);
  onProgress({ phase: 'downloading', percent: 5, engine: 'local-model' });

  const mod = (await import(/* @vite-ignore */ TRANSFORMERS_CDN)) as unknown as TransformersModule;
  checkAborted(signal);

  mod.env.allowLocalModels = false;
  mod.env.useBrowserCache = true;

  let highestPct = 5;
  const progressCb = (info: { status?: string; progress?: number }) => {
    if (typeof info.progress === 'number') {
      const pct = Math.max(highestPct, Math.min(99, Math.round(info.progress)));
      highestPct = pct;
      onProgress({ phase: 'downloading', percent: pct, engine: 'local-model' });
    }
  };

  let runPipeline: (input: string | string[]) => Promise<TranslationPipelineOutput>;
  const webGpuReady = await hasWebGpuAdapter();
  checkAborted(signal);

  if (webGpuReady) {
    try {
      runPipeline = await mod.pipeline('translation', LOCAL_EN_PT_MODEL, {
        dtype: 'q8',
        device: 'webgpu',
        progress_callback: progressCb
      });
    } catch {
      runPipeline = await mod.pipeline('translation', LOCAL_EN_PT_MODEL, {
        dtype: 'q8',
        progress_callback: progressCb
      });
    }
  } else {
    runPipeline = await mod.pipeline('translation', LOCAL_EN_PT_MODEL, {
      dtype: 'q8',
      progress_callback: progressCb
    });
  }

  checkAborted(signal);

  const batchSize = typeof window !== 'undefined' && window.innerWidth < 900 ? 2 : 4;

  const translateSingle = async (text: string): Promise<string> => {
    const out = await runPipeline(`>>pt<< ${text}`);
    return extractTranslatedTexts(out, [text])[0];
  };

  return {
    engine: 'local-model',
    maxChunkChars: 420,
    translate: translateSingle,
    translateBatch: async (texts: string[], batchSignal?: AbortSignal) => {
      const results: string[] = [];
      for (let i = 0; i < texts.length; i += batchSize) {
        checkAborted(batchSignal);
        const slice = texts.slice(i, i + batchSize);
        if (slice.length === 1) {
          results.push(await translateSingle(slice[0]));
          continue;
        }
        try {
          const prefixed = slice.map((item) => `>>pt<< ${item}`);
          const out = await runPipeline(prefixed);
          results.push(...extractTranslatedTexts(out, slice));
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') throw err;
          for (const item of slice) {
            checkAborted(batchSignal);
            results.push(await translateSingle(item));
          }
        }
      }
      return results;
    },
    destroy: () => undefined
  };
}

export function hasCachedTranslator(): boolean {
  return cachedSession !== null;
}

/**
 * Returns a cached EN -> PT translator session or initializes one locally.
 * Invoke directly inside a click/change user-gesture so Chrome's Translator API
 * receives activation when downloading the on-device language pack.
 */
export async function createEnToPtTranslator(
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<LocalTranslationSession> {
  if (cachedSession) {
    onProgress({ phase: 'preparing', percent: 100, engine: cachedSession.engine });
    return cachedSession;
  }

  if (pendingSessionPromise) {
    const session = await pendingSessionPromise;
    checkAborted(signal);
    return session;
  }

  onProgress({ phase: 'preparing', percent: 0 });

  const initTask = (async (): Promise<LocalTranslationSession> => {
    try {
      const chromeSession = await tryChromeBuiltInTranslator(onProgress, signal);
      if (chromeSession) {
        cachedSession = chromeSession;
        return chromeSession;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        throw err;
      }
    }

    const fallbackSession = await createUniversalBrowserTranslator(onProgress, signal);
    cachedSession = fallbackSession;
    return fallbackSession;
  })();

  pendingSessionPromise = initTask;
  try {
    return await initTask;
  } finally {
    if (pendingSessionPromise === initTask) {
      pendingSessionPromise = null;
    }
  }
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

  checkAborted(signal);
  const translated = await session.translateBatch(chunks, signal);
  return translated.join(' ').replace(/\s+/g, ' ').trim();
}

export async function translateReflowBlocks(
  blocks: ReflowBlock[],
  session: LocalTranslationSession,
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<ReflowBlock[]> {
  const cleanedBlocks = blocks
    .map((b) => ({ kind: b.kind, text: b.text.replace(/\s+/g, ' ').trim() }))
    .filter((b) => b.text.length > 0);

  const total = cleanedBlocks.length;
  if (total === 0) return [];

  const result: ReflowBlock[] = [];
  const blockGroupSize = session.engine === 'chrome' ? 6 : 4;

  for (let start = 0; start < total; start += blockGroupSize) {
    checkAborted(signal);
    const group = cleanedBlocks.slice(start, start + blockGroupSize);
    const chunkLists = group.map((b) => splitIntoChunks(b.text, session.maxChunkChars));
    const flatChunks: string[] = [];
    for (const list of chunkLists) {
      flatChunks.push(...list);
    }

    const flatTranslated = await session.translateBatch(flatChunks, signal);

    let cursor = 0;
    for (let j = 0; j < group.length; j++) {
      const count = chunkLists[j].length;
      const joined = flatTranslated
        .slice(cursor, cursor + count)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      cursor += count;
      result.push({
        kind: group[j].kind,
        text: joined || group[j].text
      });
    }

    const done = Math.min(total, start + group.length);
    const pct = Math.min(100, Math.round((done / total) * 100));
    onProgress({
      phase: 'translating',
      done,
      total,
      percent: pct,
      engine: session.engine
    });
  }

  return result;
}
