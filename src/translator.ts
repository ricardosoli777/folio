import type { ReflowBlock } from './types';
import type { WorkerInMessage, WorkerOutMessage } from './translatorWorker';

export type TranslationPriority = 'interactive' | 'prefetch';
export type TranslationDirection = 'en-to-pt' | 'pt-to-en';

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
  translate: (
    text: string,
    signal?: AbortSignal,
    priority?: TranslationPriority
  ) => Promise<string>;
  translateBatch: (
    texts: string[],
    signal?: AbortSignal,
    priority?: TranslationPriority
  ) => Promise<string[]>;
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

const cachedSessions = new Map<TranslationDirection, LocalTranslationSession>();
const pendingSessionPromises = new Map<
  TranslationDirection,
  Promise<LocalTranslationSession>
>();

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Translation aborted', 'AbortError');
  }
}

export function cleanSourceForTranslation(text: string): string {
  return text
    .replace(/\.{4,}/g, ' · ')
    .replace(/(?:\.\s+){4,}\.?/g, ' · ')
    .replace(/(?:\s*·\s*){2,}/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isTranslatableText(text: string): boolean {
  const letters = text.match(/[A-Za-zÀ-ÿ]/g);
  return Boolean(letters && letters.length >= 2);
}

function countPunctuationRatio(text: string): { ratio: number; len: number } {
  const nonWs = text.replace(/\s+/g, '');
  if (!nonWs) return { ratio: 0, len: 0 };
  const punct = nonWs.match(/[.,;:!?…\-–—'"()[\]{}·•*_/\\]/g);
  return {
    ratio: (punct ? punct.length : 0) / nonWs.length,
    len: nonWs.length
  };
}

export function isCorruptedTranslation(translated: string, original: string): boolean {
  const out = translated.trim();
  const orig = original.trim();
  if (!out) return true;

  if (/\.{5,}/.test(out) || /(?:\.\s*){6,}/.test(out)) return true;
  if (/(.)\1{7,}/.test(out)) return true;
  if (/>>\s*pt/i.test(out)) return true;

  const origStats = countPunctuationRatio(orig);
  const outStats = countPunctuationRatio(out);
  if (outStats.len >= 10 && origStats.ratio < 0.2 && outStats.ratio > 0.45) {
    return true;
  }

  if (orig.length > 25 && out.length > orig.length * 3.2) {
    return true;
  }

  return false;
}

function splitIntoClauses(text: string, maxChars = 85): string[] {
  const clean = cleanSourceForTranslation(text);
  if (clean.length <= maxChars) return clean ? [clean] : [];

  const parts = clean.split(/(?<=[,;:\u2014–])\s+/);
  const clauses: string[] = [];
  let buf = '';

  for (const part of parts) {
    const piece = part.trim();
    if (!piece) continue;
    if (piece.length > maxChars) {
      if (buf) {
        clauses.push(buf);
        buf = '';
      }
      const words = piece.split(/\s+/);
      for (const word of words) {
        if (!buf) buf = word;
        else if (buf.length + 1 + word.length <= maxChars) buf += ' ' + word;
        else {
          clauses.push(buf);
          buf = word;
        }
      }
      continue;
    }

    if (!buf) buf = piece;
    else if (buf.length + 1 + piece.length <= maxChars) buf += ' ' + piece;
    else {
      clauses.push(buf);
      buf = piece;
    }
  }

  if (buf) clauses.push(buf);
  return clauses;
}

async function translateWithGuard(
  rawText: string,
  translateFn: (cleanChunk: string, signal?: AbortSignal, priority?: TranslationPriority) => Promise<string>,
  signal?: AbortSignal,
  priority: TranslationPriority = 'interactive'
): Promise<string> {
  const clean = cleanSourceForTranslation(rawText);
  if (!clean) return '';
  if (!isTranslatableText(clean)) return clean;

  checkAborted(signal);
  const candidate = await translateFn(clean, signal, priority);
  if (!isCorruptedTranslation(candidate, clean)) {
    return candidate.replace(/\s+/g, ' ').trim();
  }

  if (clean.length > 90) {
    const clauses = splitIntoClauses(clean, 85);
    if (clauses.length > 1) {
      const recovered: string[] = [];
      for (const clause of clauses) {
        checkAborted(signal);
        if (!isTranslatableText(clause)) {
          recovered.push(clause);
          continue;
        }
        const subOut = await translateFn(clause, signal, priority);
        recovered.push(isCorruptedTranslation(subOut, clause) ? clause : subOut.trim());
      }
      const joined = recovered.join(' ').replace(/\s+/g, ' ').trim();
      if (!isCorruptedTranslation(joined, clean)) {
        return joined;
      }
    }
  }

  return clean;
}

async function tryChromeBuiltInTranslator(
  direction: TranslationDirection,
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<LocalTranslationSession | null> {
  const api = (globalThis as { Translator?: ChromeTranslatorGlobal }).Translator;
  if (!api || typeof api.availability !== 'function' || typeof api.create !== 'function') {
    return null;
  }

  const opts =
    direction === 'pt-to-en'
      ? { sourceLanguage: 'pt', targetLanguage: 'en' }
      : { sourceLanguage: 'en', targetLanguage: 'pt' };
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

  const rawTranslate = async (text: string, itemSignal?: AbortSignal): Promise<string> => {
    checkAborted(itemSignal);
    return instance.translate(text);
  };

  const translateOne = (
    text: string,
    itemSignal?: AbortSignal,
    priority: TranslationPriority = 'interactive'
  ) => translateWithGuard(text, rawTranslate, itemSignal, priority);

  return {
    engine: 'chrome',
    maxChunkChars: 1600,
    translate: translateOne,
    translateBatch: async (
      texts: string[],
      batchSignal?: AbortSignal,
      priority: TranslationPriority = 'interactive'
    ) => {
      const results: string[] = [];
      for (let i = 0; i < texts.length; i += 4) {
        checkAborted(batchSignal);
        const slice = texts.slice(i, i + 4);
        const batchOut = await Promise.all(
          slice.map((item) => translateOne(item, batchSignal, priority))
        );
        results.push(...batchOut);
      }
      return results;
    },
    destroy: () => {
      instance.destroy?.();
    }
  };
}

class WorkerTranslatorClient {
  private worker: Worker;
  private nextId = 1;
  private progressListeners = new Set<(p: TranslatorProgress) => void>();
  private pending = new Map<
    number,
    {
      resolve: (value: string) => void;
      reject: (reason?: unknown) => void;
      cleanupAbort?: () => void;
    }
  >();

  constructor() {
    this.worker = new Worker(new URL('./translatorWorker.ts', import.meta.url), {
      type: 'module'
    });

    this.worker.addEventListener('message', (event: MessageEvent<WorkerOutMessage>) => {
      const msg = event.data;
      if (!msg) return;

      if (msg.type === 'progress') {
        for (const listener of this.progressListeners) {
          listener({
            phase: msg.phase,
            percent: msg.percent,
            engine: 'local-model'
          });
        }
        return;
      }

      const entry = this.pending.get(msg.id);
      if (!entry) return;

      this.pending.delete(msg.id);
      entry.cleanupAbort?.();

      if (msg.type === 'init-done') {
        entry.resolve('');
      } else if (msg.type === 'result') {
        entry.resolve(msg.text);
      } else if (msg.type === 'cancelled') {
        entry.reject(new DOMException('Translation aborted', 'AbortError'));
      } else {
        entry.reject(new Error(msg.message || 'Worker translation failed'));
      }
    });

    this.worker.addEventListener('error', (event) => {
      const err = new Error(event.message || 'Translation worker error');
      for (const [id, entry] of this.pending.entries()) {
        this.pending.delete(id);
        entry.cleanupAbort?.();
        entry.reject(err);
      }
    });
  }

  private sendRequest(
    buildMsg: (id: number) => WorkerInMessage,
    signal?: AbortSignal,
    onProgress?: (p: TranslatorProgress) => void
  ): Promise<string> {
    checkAborted(signal);
    const id = this.nextId++;
    if (onProgress) {
      this.progressListeners.add(onProgress);
    }

    return new Promise<string>((resolve, reject) => {
      const onAbort = () => {
        const entry = this.pending.get(id);
        if (!entry) return;
        this.pending.delete(id);
        if (onProgress) this.progressListeners.delete(onProgress);
        this.worker.postMessage({ type: 'cancel', id } satisfies WorkerInMessage);
        reject(new DOMException('Translation aborted', 'AbortError'));
      };

      let cleanupAbort: (() => void) | undefined;
      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
        cleanupAbort = () => {
          signal.removeEventListener('abort', onAbort);
          if (onProgress) this.progressListeners.delete(onProgress);
        };
      } else if (onProgress) {
        cleanupAbort = () => {
          this.progressListeners.delete(onProgress);
        };
      }

      this.pending.set(id, { resolve, reject, cleanupAbort });
      this.worker.postMessage(buildMsg(id));
    });
  }

  async init(
    direction: TranslationDirection,
    onProgress: (p: TranslatorProgress) => void,
    signal?: AbortSignal
  ): Promise<void> {
    await this.sendRequest((id) => ({ type: 'init', id, direction }), signal, onProgress);
  }

  translate(
    text: string,
    direction: TranslationDirection,
    signal?: AbortSignal,
    priority: TranslationPriority = 'interactive'
  ): Promise<string> {
    return this.sendRequest(
      (id) => ({ type: 'translate', id, text, priority, direction }),
      signal
    );
  }

  destroy(): void {
    for (const [id, entry] of this.pending.entries()) {
      this.pending.delete(id);
      entry.cleanupAbort?.();
      entry.reject(new DOMException('Translation aborted', 'AbortError'));
    }
    this.progressListeners.clear();
    this.worker.terminate();
  }
}

async function createUniversalBrowserTranslator(
  direction: TranslationDirection,
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<LocalTranslationSession> {
  checkAborted(signal);
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers are unavailable in this browser');
  }

  onProgress({ phase: 'downloading', percent: 5, engine: 'local-model' });
  const client = new WorkerTranslatorClient();

  try {
    await client.init(direction, onProgress, signal);
  } catch (err) {
    client.destroy();
    throw err;
  }

  const rawTranslate = (
    text: string,
    itemSignal?: AbortSignal,
    priority: TranslationPriority = 'interactive'
  ) => client.translate(text, direction, itemSignal, priority);

  const translateOne = (
    text: string,
    itemSignal?: AbortSignal,
    priority: TranslationPriority = 'interactive'
  ) => translateWithGuard(text, rawTranslate, itemSignal, priority);

  return {
    engine: 'local-model',
    maxChunkChars: 220,
    translate: translateOne,
    translateBatch: async (
      texts: string[],
      batchSignal?: AbortSignal,
      priority: TranslationPriority = 'interactive'
    ) => {
      const results: string[] = [];
      for (const item of texts) {
        checkAborted(batchSignal);
        results.push(await translateOne(item, batchSignal, priority));
      }
      return results;
    },
    destroy: () => {
      client.destroy();
    }
  };
}

export function hasCachedTranslator(direction: TranslationDirection = 'en-to-pt'): boolean {
  return cachedSessions.has(direction);
}

function awaitWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new DOMException('Translation aborted', 'AbortError'));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('Translation aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

/**
 * Returns a cached bidirectional translator session or initializes one locally.
 * Invoke directly inside a click/change user-gesture so Chrome's Translator API
 * receives activation when downloading the on-device language pack.
 */
export async function createLocalTranslator(
  direction: TranslationDirection,
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<LocalTranslationSession> {
  checkAborted(signal);
  const existing = cachedSessions.get(direction);
  if (existing) {
    onProgress({ phase: 'preparing', percent: 100, engine: existing.engine });
    return existing;
  }

  const pending = pendingSessionPromises.get(direction);
  if (pending) {
    return awaitWithAbort(pending, signal);
  }

  onProgress({ phase: 'preparing', percent: 0 });

  const initTask = (async (): Promise<LocalTranslationSession> => {
    try {
      const chromeSession = await tryChromeBuiltInTranslator(direction, onProgress);
      if (chromeSession) {
        cachedSessions.set(direction, chromeSession);
        return chromeSession;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        throw err;
      }
    }

    const fallbackSession = await createUniversalBrowserTranslator(direction, onProgress);
    cachedSessions.set(direction, fallbackSession);
    return fallbackSession;
  })();

  pendingSessionPromises.set(direction, initTask);
  initTask.finally(() => {
    if (pendingSessionPromises.get(direction) === initTask) {
      pendingSessionPromises.delete(direction);
    }
  });
  return awaitWithAbort(initTask, signal);
}

export async function createEnToPtTranslator(
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal
): Promise<LocalTranslationSession> {
  return createLocalTranslator('en-to-pt', onProgress, signal);
}

function splitIntoChunks(text: string, maxChars: number): string[] {
  const clean = cleanSourceForTranslation(text);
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
  signal?: AbortSignal,
  priority: TranslationPriority = 'interactive'
): Promise<string> {
  const chunks = splitIntoChunks(text, session.maxChunkChars);
  if (chunks.length === 0) return '';

  checkAborted(signal);
  const translated = await session.translateBatch(chunks, signal, priority);
  return translated.join(' ').replace(/\s+/g, ' ').trim();
}

export async function translateReflowBlocks(
  blocks: ReflowBlock[],
  session: LocalTranslationSession,
  onProgress: (p: TranslatorProgress) => void,
  signal?: AbortSignal,
  priority: TranslationPriority = 'interactive'
): Promise<ReflowBlock[]> {
  const cleanedBlocks = blocks
    .map((b) => ({ kind: b.kind, text: cleanSourceForTranslation(b.text) }))
    .filter((b) => b.text.length > 0);

  const total = cleanedBlocks.length;
  if (total === 0) return [];

  const result: ReflowBlock[] = [];
  const blockGroupSize = session.engine === 'chrome' ? 6 : 1;

  for (let start = 0; start < total; start += blockGroupSize) {
    checkAborted(signal);
    const group = cleanedBlocks.slice(start, start + blockGroupSize);
    const chunkLists = group.map((b) => splitIntoChunks(b.text, session.maxChunkChars));
    const flatChunks: string[] = [];
    for (const list of chunkLists) {
      flatChunks.push(...list);
    }

    const flatTranslated = await session.translateBatch(flatChunks, signal, priority);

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
