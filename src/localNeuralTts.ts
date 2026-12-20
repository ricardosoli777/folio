import type { VoiceId } from '@diffusionstudio/vits-web';

export type LocalNeuralEngine = 'kokoro' | 'piper-custom' | 'piper-vits';

export interface LocalNeuralVoiceInfo {
  id: string;
  voiceURI: string;
  name: string;
  lang: 'pt-BR' | 'en-US' | 'en-GB' | 'es-MX' | 'es-ES' | 'de-DE' | 'fr-FR' | 'it-IT';
  sizeLabel: string;
  engine: LocalNeuralEngine;
  espeakLang: string;
  /** Relative path inside rhasspy/piper-voices when engine === 'piper-custom' */
  piperPath?: string;
}

export const BROKEN_LOCAL_VOICE_IDS: ReadonlySet<string> = new Set(['pt_BR-edresson-low']);

const KOKORO_HF_BASE = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main';
const KOKORO_MODEL_Q8_FILE = 'model_quantized.onnx';
const KOKORO_LEGACY_FP16_FILE = 'model_fp16.onnx';
const KOKORO_TOKENIZER_FILE = 'tokenizer.json';
const KOKORO_OPFS_DIR = 'kokoro';

const PIPER_CUSTOM_HF_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';
const PIPER_CUSTOM_OPFS_DIR = 'piper-custom';

const ORT_WASM_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';
const PIPER_WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';

export const LOCAL_NEURAL_VOICES: readonly LocalNeuralVoiceInfo[] = [
  // --- Kokoro-82M HD Offline (one shared ~88 MB q8 model + ~0.5 MB per voice) ---
  {
    id: 'kokoro:pf_dora',
    voiceURI: 'local:kokoro:pf_dora',
    name: 'Dora (PT-BR · Kokoro HD Offline)',
    lang: 'pt-BR',
    sizeLabel: '~88 MB (1ª vez) · +0,5 MB',
    engine: 'kokoro',
    espeakLang: 'pt-br'
  },
  {
    id: 'kokoro:pm_alex',
    voiceURI: 'local:kokoro:pm_alex',
    name: 'Alex (PT-BR · Kokoro HD Offline)',
    lang: 'pt-BR',
    sizeLabel: '~0,5 MB (+modelo)',
    engine: 'kokoro',
    espeakLang: 'pt-br'
  },
  {
    id: 'kokoro:pm_santa',
    voiceURI: 'local:kokoro:pm_santa',
    name: 'Santa (PT-BR · Kokoro HD Offline)',
    lang: 'pt-BR',
    sizeLabel: '~0,5 MB (+modelo)',
    engine: 'kokoro',
    espeakLang: 'pt-br'
  },
  {
    id: 'kokoro:af_heart',
    voiceURI: 'local:kokoro:af_heart',
    name: 'Heart (EN-US · Kokoro HD Offline)',
    lang: 'en-US',
    sizeLabel: '~0,5 MB (+modelo)',
    engine: 'kokoro',
    espeakLang: 'en-us'
  },
  {
    id: 'kokoro:am_adam',
    voiceURI: 'local:kokoro:am_adam',
    name: 'Adam (EN-US · Kokoro HD Offline)',
    lang: 'en-US',
    sizeLabel: '~0,5 MB (+modelo)',
    engine: 'kokoro',
    espeakLang: 'en-us'
  },
  // --- Piper Offline PT-BR (~60 MB each · ultra fast on CPU) ---
  {
    id: 'pt_BR-faber-medium',
    voiceURI: 'local:pt_BR-faber-medium',
    name: 'Faber (PT-BR · Piper Offline)',
    lang: 'pt-BR',
    sizeLabel: '~60 MB',
    engine: 'piper-vits',
    espeakLang: 'pt-br'
  },
  {
    id: 'pt_BR-cadu-medium',
    voiceURI: 'local:pt_BR-cadu-medium',
    name: 'Cadu (PT-BR · Piper Offline)',
    lang: 'pt-BR',
    sizeLabel: '~60 MB',
    engine: 'piper-custom',
    espeakLang: 'pt-br',
    piperPath: 'pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx'
  },
  {
    id: 'pt_BR-jeff-medium',
    voiceURI: 'local:pt_BR-jeff-medium',
    name: 'Jeff (PT-BR · Piper Offline)',
    lang: 'pt-BR',
    sizeLabel: '~60 MB',
    engine: 'piper-custom',
    espeakLang: 'pt-br',
    piperPath: 'pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx'
  },
  // --- Piper Offline (other languages) ---
  {
    id: 'en_US-hfc_female-medium',
    voiceURI: 'local:en_US-hfc_female-medium',
    name: 'Hannah (EN-US · Piper Offline)',
    lang: 'en-US',
    sizeLabel: '~63 MB',
    engine: 'piper-vits',
    espeakLang: 'en-us'
  },
  {
    id: 'en_US-lessac-medium',
    voiceURI: 'local:en_US-lessac-medium',
    name: 'Lessac (EN-US · Piper Offline)',
    lang: 'en-US',
    sizeLabel: '~63 MB',
    engine: 'piper-vits',
    espeakLang: 'en-us'
  },
  {
    id: 'en_GB-alba-medium',
    voiceURI: 'local:en_GB-alba-medium',
    name: 'Alba (EN-GB · Piper Offline)',
    lang: 'en-GB',
    sizeLabel: '~63 MB',
    engine: 'piper-vits',
    espeakLang: 'en-gb'
  },
  {
    id: 'es_MX-ald-medium',
    voiceURI: 'local:es_MX-ald-medium',
    name: 'Ald (ES-MX · Piper Offline)',
    lang: 'es-MX',
    sizeLabel: '~63 MB',
    engine: 'piper-vits',
    espeakLang: 'es-419'
  },
  {
    id: 'es_ES-davefx-medium',
    voiceURI: 'local:es_ES-davefx-medium',
    name: 'Davefx (ES-ES · Piper Offline)',
    lang: 'es-ES',
    sizeLabel: '~63 MB',
    engine: 'piper-vits',
    espeakLang: 'es'
  },
  {
    id: 'de_DE-thorsten-medium',
    voiceURI: 'local:de_DE-thorsten-medium',
    name: 'Thorsten (DE-DE · Piper Offline)',
    lang: 'de-DE',
    sizeLabel: '~63 MB',
    engine: 'piper-vits',
    espeakLang: 'de'
  },
  {
    id: 'fr_FR-siwis-medium',
    voiceURI: 'local:fr_FR-siwis-medium',
    name: 'Siwis (FR-FR · Piper Offline)',
    lang: 'fr-FR',
    sizeLabel: '~63 MB',
    engine: 'piper-vits',
    espeakLang: 'fr-fr'
  },
  {
    id: 'it_IT-riccardo-x_low',
    voiceURI: 'local:it_IT-riccardo-x_low',
    name: 'Riccardo (IT-IT · Leve Offline)',
    lang: 'it-IT',
    sizeLabel: '~16 MB',
    engine: 'piper-vits',
    espeakLang: 'it'
  }
];

const STORED_MIRROR_KEY = 'folio.tts.localStored.v1';

type OrtModule = typeof import('onnxruntime-web');
type OrtSession = import('onnxruntime-web').InferenceSession;

interface PiperPhonemizeInstance {
  callMain(args: string[]): void;
}
type CreatePiperPhonemizeFn = (opts: {
  print: (line: string) => void;
  printErr: (err: string) => void;
  locateFile: (file: string) => string;
}) => Promise<PiperPhonemizeInstance>;

interface PiperConfigJson {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  phoneme_id_map: Record<string, number[]>;
  speaker_id_map?: Record<string, number>;
}

let vitsModulePromise: Promise<typeof import('@diffusionstudio/vits-web')> | null = null;
let ortModulePromise: Promise<OrtModule> | null = null;
let piperPhonemizeFactoryPromise: Promise<CreatePiperPhonemizeFn> | null = null;
let synthChain: Promise<unknown> = Promise.resolve();
let phonemizeChain: Promise<unknown> = Promise.resolve();

// Keep only ONE neural ONNX session in RAM at a time to stay light on mobile devices.
let cachedSessionKey: string | null = null;
let cachedSession: OrtSession | null = null;
let cachedKokoroVocab: Record<string, number> | null = null;
const cachedVoiceBinMap = new Map<string, Float32Array>();
const cachedPiperCfgMap = new Map<string, PiperConfigJson>();

interface KokoroWorkerSlot {
  worker: Worker;
  inFlight: number;
  pending: Map<
    number,
    {
      resolve: (waveform: Float32Array) => void;
      reject: (err: Error) => void;
    }
  >;
}

let kokoroWorkerSlots: KokoroWorkerSlot[] = [];
let kokoroJobSeq = 1;

export function validateWaveformSamples(samples: Float32Array): boolean {
  if (samples.length < 32) return false;
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    if (!Number.isFinite(v)) return false;
    const a = Math.abs(v);
    if (a > maxAbs) maxAbs = a;
  }
  return maxAbs > 0 && maxAbs < 50;
}

function getKokoroPoolSize(): number {
  if (typeof Worker === 'undefined') return 0;
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const cores = nav?.hardwareConcurrency || 2;
  const ua = nav?.userAgent || '';
  const isMobile = /Android|iPhone|iPad|Mobile/i.test(ua);
  return cores >= 6 && !isMobile ? 2 : 1;
}

function ensureKokoroWorkers(): KokoroWorkerSlot[] {
  const desired = getKokoroPoolSize();
  if (desired === 0) return [];
  while (kokoroWorkerSlots.length < desired) {
    const worker = new Worker(new URL('./kokoroWorker.ts', import.meta.url), {
      type: 'module'
    });
    const slot: KokoroWorkerSlot = {
      worker,
      inFlight: 0,
      pending: new Map()
    };
    worker.onmessage = (ev: MessageEvent<{ type: 'result' | 'error'; id: number; waveform?: Float32Array; message?: string }>) => {
      const msg = ev.data;
      const entry = slot.pending.get(msg.id);
      if (!entry) return;
      slot.pending.delete(msg.id);
      slot.inFlight = Math.max(0, slot.inFlight - 1);
      if (msg.type === 'result' && msg.waveform) {
        entry.resolve(msg.waveform);
      } else {
        entry.reject(new Error(msg.message || 'KOKORO_WORKER_ERROR'));
      }
    };
    worker.onerror = (ev) => {
      const err = new Error(ev.message || 'KOKORO_WORKER_CRASH');
      for (const entry of slot.pending.values()) {
        entry.reject(err);
      }
      slot.pending.clear();
      slot.inFlight = 0;
    };
    kokoroWorkerSlots.push(slot);
  }
  return kokoroWorkerSlots;
}

function disposeKokoroWorkers(): void {
  if (kokoroWorkerSlots.length === 0) return;
  const slots = kokoroWorkerSlots;
  kokoroWorkerSlots = [];
  for (const slot of slots) {
    for (const entry of slot.pending.values()) {
      entry.reject(new DOMException('Aborted', 'AbortError'));
    }
    slot.pending.clear();
    try {
      slot.worker.postMessage({ type: 'release' });
      slot.worker.terminate();
    } catch {
      // ignore
    }
  }
}

function runInKokoroWorkerPool(
  ids: number[],
  styleSlice: Float32Array,
  speed: number,
  signal?: AbortSignal
): Promise<Float32Array> {
  const slots = ensureKokoroWorkers();
  if (slots.length === 0) {
    return Promise.reject(new Error('KOKORO_NO_WORKER'));
  }
  let chosen = slots[0];
  for (let i = 1; i < slots.length; i++) {
    if (slots[i].inFlight < chosen.inFlight) {
      chosen = slots[i];
    }
  }
  const id = kokoroJobSeq++;
  const styleCopy = new Float32Array(styleSlice);
  chosen.inFlight++;

  return new Promise<Float32Array>((resolve, reject) => {
    const onAbort = () => {
      if (chosen.pending.has(id)) {
        chosen.pending.delete(id);
        chosen.inFlight = Math.max(0, chosen.inFlight - 1);
      }
      reject(new DOMException('Aborted', 'AbortError'));
    };
    if (signal?.aborted) {
      chosen.inFlight = Math.max(0, chosen.inFlight - 1);
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
    chosen.pending.set(id, {
      resolve: (wf) => {
        signal?.removeEventListener('abort', onAbort);
        resolve(wf);
      },
      reject: (err) => {
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      }
    });
    chosen.worker.postMessage({ type: 'infer', id, ids, style: styleCopy, speed }, [
      styleCopy.buffer
    ]);
  });
}

function phonemizeSerialized(text: string, espeakLang: string): Promise<string> {
  const job = phonemizeChain
    .catch(() => '')
    .then(() => phonemizeToIpa(text, espeakLang));
  phonemizeChain = job;
  return job;
}

function findVoiceInfo(voiceId: string): LocalNeuralVoiceInfo | undefined {
  return LOCAL_NEURAL_VOICES.find((v) => v.id === voiceId);
}

function getKokoroRawId(voiceId: string): string {
  return voiceId.startsWith('kokoro:') ? voiceId.slice('kokoro:'.length) : voiceId;
}

function loadVitsModule() {
  if (!vitsModulePromise) {
    vitsModulePromise = import('@diffusionstudio/vits-web');
  }
  return vitsModulePromise;
}

async function loadOrtModule(): Promise<OrtModule> {
  if (!ortModulePromise) {
    ortModulePromise = import('onnxruntime-web');
  }
  const ort = await ortModulePromise;
  ort.env.allowLocalModels = false;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = ORT_WASM_BASE;
  return ort;
}

async function loadPiperPhonemizeFactory(): Promise<CreatePiperPhonemizeFn> {
  const win = window as unknown as { createPiperPhonemize?: CreatePiperPhonemizeFn };
  if (typeof win.createPiperPhonemize === 'function') {
    return win.createPiperPhonemize;
  }
  if (!piperPhonemizeFactoryPromise) {
    piperPhonemizeFactoryPromise = new Promise<CreatePiperPhonemizeFn>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        `script[data-folio-piper-wasm="1"]`
      );
      if (existing && typeof win.createPiperPhonemize === 'function') {
        resolve(win.createPiperPhonemize);
        return;
      }
      const script = existing ?? document.createElement('script');
      script.src = `${PIPER_WASM_BASE}.js`;
      script.async = true;
      script.dataset.folioPiperWasm = '1';
      script.onload = () => {
        if (typeof win.createPiperPhonemize === 'function') {
          resolve(win.createPiperPhonemize);
        } else {
          piperPhonemizeFactoryPromise = null;
          reject(new Error('PIPER_PHONEMIZE_MISSING'));
        }
      };
      script.onerror = () => {
        piperPhonemizeFactoryPromise = null;
        reject(new Error('PIPER_PHONEMIZE_LOAD_FAILED'));
      };
      if (!existing) {
        document.head.appendChild(script);
      }
    });
  }
  return piperPhonemizeFactoryPromise;
}

async function phonemizeToIpa(text: string, espeakLang: string): Promise<string> {
  const createPiperPhonemize = await loadPiperPhonemizeFactory();
  const lines: string[] = [];
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve();
    };
    const timer = window.setTimeout(() => done(new Error('PHONEMIZE_TIMEOUT')), 15_000);
    createPiperPhonemize({
      print: (line) => {
        lines.push(line);
        window.clearTimeout(timer);
        done();
      },
      printErr: (errText) => {
        window.clearTimeout(timer);
        done(new Error(errText || 'PHONEMIZE_ERR'));
      },
      locateFile: (file) => {
        if (file.endsWith('.wasm')) return `${PIPER_WASM_BASE}.wasm`;
        if (file.endsWith('.data')) return `${PIPER_WASM_BASE}.data`;
        return file;
      }
    })
      .then((inst) => {
        inst.callMain([
          '-l',
          espeakLang,
          '--input',
          JSON.stringify([{ text: text.trim() }]),
          '--espeak_data',
          '/espeak-ng-data'
        ]);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        done(err instanceof Error ? err : new Error(String(err)));
      });
  });

  if (lines.length === 0) return '';
  const parsed = JSON.parse(lines[0]) as { phonemes?: unknown };
  return Array.isArray(parsed.phonemes) ? parsed.phonemes.join('') : '';
}

export function encodeFloat32PcmToWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = samples[i];
    const clamped = s >= 1 ? 1 : s <= -1 ? -1 : s;
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export function mapIpaToVocabIds(ipa: string, vocab: Record<string, number>, maxTokens = 510): number[] {
  const ids: number[] = [0];
  const innerMax = Math.max(1, maxTokens - 2);
  for (const ch of ipa) {
    if (ids.length - 1 >= innerMax) break;
    const id = vocab[ch];
    if (typeof id === 'number') {
      ids.push(id);
    }
  }
  ids.push(0);
  return ids;
}

export function mapIpaToPiperIds(ipa: string, phonemeIdMap: Record<string, number[]>): number[] {
  const normalized = ipa.normalize('NFD');
  const pad = phonemeIdMap['_'] ?? [0];
  const bos = phonemeIdMap['^'] ?? [1];
  const eos = phonemeIdMap['$'] ?? [2];
  const ids: number[] = [...bos, ...pad];
  for (const ch of normalized) {
    const mapped = phonemeIdMap[ch];
    if (Array.isArray(mapped)) {
      ids.push(...mapped, ...pad);
    }
  }
  ids.push(...eos);
  return ids;
}

function saveStoredMirror(ids: string[]): void {
  try {
    const clean = Array.from(
      new Set(ids.filter((id) => Boolean(id) && !BROKEN_LOCAL_VOICE_IDS.has(id)))
    );
    localStorage.setItem(STORED_MIRROR_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
}

export function getCachedStoredLocalVoiceIdsSync(): string[] {
  try {
    const raw = localStorage.getItem(STORED_MIRROR_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (id): id is string =>
            typeof id === 'string' && Boolean(id) && !BROKEN_LOCAL_VOICE_IDS.has(id)
        )
      : [];
  } catch {
    return [];
  }
}

export function isLocalNeuralTtsSupported(): boolean {
  return (
    typeof WebAssembly === 'object' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.storage && typeof navigator.storage.getDirectory === 'function')
  );
}

async function getOpfsDir(name: string, create = false): Promise<FileSystemDirectoryHandle | null> {
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(name, { create });
  } catch {
    return null;
  }
}

async function listOpfsFileNames(dirName: string): Promise<Set<string>> {
  const names = new Set<string>();
  const dir = await getOpfsDir(dirName, false);
  if (!dir) return names;
  try {
    const iter = (dir as unknown as { keys(): AsyncIterable<string> }).keys();
    for await (const key of iter) {
      names.add(key);
    }
  } catch {
    // ignore
  }
  return names;
}

async function readOpfsArrayBuffer(dirName: string, fileName: string): Promise<ArrayBuffer> {
  const dir = await getOpfsDir(dirName, false);
  if (!dir) throw new Error(`OPFS_DIR_MISSING:${dirName}`);
  const fh = await dir.getFileHandle(fileName);
  const file = await fh.getFile();
  return file.arrayBuffer();
}

async function deleteOpfsFile(dirName: string, fileName: string): Promise<void> {
  const dir = await getOpfsDir(dirName, false);
  if (!dir) return;
  try {
    await dir.removeEntry(fileName);
  } catch {
    // ignore missing file
  }
}

async function downloadToOpfsWithProgress(
  dirName: string,
  fileName: string,
  url: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`DOWNLOAD_FAILED:${res.status}`);
  }
  const dir = await getOpfsDir(dirName, true);
  if (!dir) throw new Error('OPFS_UNSUPPORTED');

  const tmpName = `${fileName}.part`;
  const fh = await dir.getFileHandle(tmpName, { create: true });
  const writable = await fh.createWritable();
  const total = Number(res.headers.get('content-length') || 0);
  let loaded = 0;

  try {
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          await writable.write(value);
          loaded += value.byteLength;
          if (total > 0) {
            onProgress?.(Math.max(0, Math.min(100, Math.round((loaded * 100) / total))));
          }
        }
      }
    } else {
      const buf = new Uint8Array(await res.arrayBuffer());
      await writable.write(buf);
      loaded = buf.byteLength;
      onProgress?.(100);
    }
    await writable.close();
  } catch (err) {
    await writable.abort().catch(() => undefined);
    await dir.removeEntry(tmpName).catch(() => undefined);
    throw err;
  }

  // Move .part -> final filename cleanly in OPFS (overwrite target if present)
  const tmpHandle = await dir.getFileHandle(tmpName);
  const finalHandle = await dir.getFileHandle(fileName, { create: true });
  const data = await tmpHandle.getFile();
  const finalWriter = await finalHandle.createWritable();
  await finalWriter.write(data);
  await finalWriter.close();
  await dir.removeEntry(tmpName).catch(() => undefined);
  onProgress?.(100);
}

async function releaseCachedSessionIfMatches(keyPrefix: string): Promise<void> {
  if (cachedSessionKey && cachedSessionKey.startsWith(keyPrefix)) {
    const sess = cachedSession;
    cachedSession = null;
    cachedSessionKey = null;
    try {
      await sess?.release?.();
    } catch {
      // ignore
    }
  }
}

async function getOrCreateSession(
  key: string,
  ort: OrtModule,
  loadBytes: () => Promise<ArrayBuffer>,
  options?: import('onnxruntime-web').InferenceSession.SessionOptions
): Promise<OrtSession> {
  if (cachedSessionKey === key && cachedSession) {
    return cachedSession;
  }
  const prev = cachedSession;
  cachedSession = null;
  cachedSessionKey = null;
  if (prev) {
    try {
      await prev.release?.();
    } catch {
      // ignore
    }
  }
  const bytes = await loadBytes();
  const session = await ort.InferenceSession.create(bytes, options);
  cachedSession = session;
  cachedSessionKey = key;
  return session;
}

export async function getStoredLocalVoiceIds(): Promise<string[]> {
  if (!isLocalNeuralTtsSupported()) return [];
  try {
    const ids = new Set<string>();

    // 1. Existing @diffusionstudio/vits-web Piper voices
    try {
      const vits = await loadVitsModule();
      const vitsIds = await vits.stored();
      if (Array.isArray(vitsIds)) {
        for (const id of vitsIds) {
          if (!BROKEN_LOCAL_VOICE_IDS.has(id)) ids.add(id);
        }
      }
    } catch {
      // ignore vits read errors
    }

    // 2. Custom Piper voices stored in OPFS 'piper-custom'
    const piperFiles = await listOpfsFileNames(PIPER_CUSTOM_OPFS_DIR);
    for (const info of LOCAL_NEURAL_VOICES) {
      if (info.engine !== 'piper-custom') continue;
      if (piperFiles.has(`${info.id}.onnx`) && piperFiles.has(`${info.id}.onnx.json`)) {
        ids.add(info.id);
      }
    }

    // 3. Kokoro-82M HD voices stored in OPFS 'kokoro' (q8 model, or legacy fp16 pending auto-switch)
    const kokoroFiles = await listOpfsFileNames(KOKORO_OPFS_DIR);
    const hasAnyKokoroModel =
      kokoroFiles.has(KOKORO_MODEL_Q8_FILE) || kokoroFiles.has(KOKORO_LEGACY_FP16_FILE);
    if (hasAnyKokoroModel && kokoroFiles.has(KOKORO_TOKENIZER_FILE)) {
      for (const info of LOCAL_NEURAL_VOICES) {
        if (info.engine !== 'kokoro') continue;
        const rawId = getKokoroRawId(info.id);
        if (kokoroFiles.has(`${rawId}.bin`)) {
          ids.add(info.id);
        }
      }
    }

    const list = Array.from(ids);
    saveStoredMirror(list);
    return list;
  } catch {
    return getCachedStoredLocalVoiceIdsSync();
  }
}

export async function downloadLocalVoice(
  voiceId: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  if (!isLocalNeuralTtsSupported()) {
    throw new Error('OPFS_UNSUPPORTED');
  }
  if (BROKEN_LOCAL_VOICE_IDS.has(voiceId)) {
    throw new Error('UNSUPPORTED_LOCAL_VOICE');
  }

  const info = findVoiceInfo(voiceId);
  if (info?.engine === 'kokoro') {
    const rawId = getKokoroRawId(info.id);
    const files = await listOpfsFileNames(KOKORO_OPFS_DIR);
    const needModel = !files.has(KOKORO_MODEL_Q8_FILE);
    const needTokenizer = !files.has(KOKORO_TOKENIZER_FILE);

    if (needTokenizer) {
      onProgress?.(2);
      await downloadToOpfsWithProgress(
        KOKORO_OPFS_DIR,
        KOKORO_TOKENIZER_FILE,
        `${KOKORO_HF_BASE}/${KOKORO_TOKENIZER_FILE}`
      );
    }
    if (needModel) {
      await downloadToOpfsWithProgress(
        KOKORO_OPFS_DIR,
        KOKORO_MODEL_Q8_FILE,
        `${KOKORO_HF_BASE}/onnx/${KOKORO_MODEL_Q8_FILE}`,
        (pct) => onProgress?.(Math.min(94, Math.max(3, Math.round(pct * 0.92))))
      );
      if (files.has(KOKORO_LEGACY_FP16_FILE)) {
        await deleteOpfsFile(KOKORO_OPFS_DIR, KOKORO_LEGACY_FP16_FILE);
      }
    }
    await downloadToOpfsWithProgress(
      KOKORO_OPFS_DIR,
      `${rawId}.bin`,
      `${KOKORO_HF_BASE}/voices/${rawId}.bin`,
      (pct) => onProgress?.(needModel ? Math.min(100, 94 + Math.round(pct * 0.06)) : pct)
    );
    cachedVoiceBinMap.delete(rawId);
    const next = new Set(await getStoredLocalVoiceIds());
    next.add(info.id);
    saveStoredMirror(Array.from(next));
    return;
  }

  if (info?.engine === 'piper-custom' && info.piperPath) {
    onProgress?.(2);
    await downloadToOpfsWithProgress(
      PIPER_CUSTOM_OPFS_DIR,
      `${info.id}.onnx.json`,
      `${PIPER_CUSTOM_HF_BASE}/${info.piperPath}.json`
    );
    await downloadToOpfsWithProgress(
      PIPER_CUSTOM_OPFS_DIR,
      `${info.id}.onnx`,
      `${PIPER_CUSTOM_HF_BASE}/${info.piperPath}`,
      (pct) => onProgress?.(Math.max(3, pct))
    );
    cachedPiperCfgMap.delete(info.id);
    const next = new Set(await getStoredLocalVoiceIds());
    next.add(info.id);
    saveStoredMirror(Array.from(next));
    return;
  }

  const vits = await loadVitsModule();
  await vits.download(voiceId as VoiceId, (progress) => {
    if (progress.total > 0) {
      const pct = Math.max(0, Math.min(100, Math.round((progress.loaded * 100) / progress.total)));
      onProgress?.(pct);
    }
  });
  // vits-web initiates OPFS writes without awaiting them inside download();
  // poll briefly so both .onnx and .json files finish flushing before returning.
  let storedIds: string[] = [];
  for (let attempt = 0; attempt < 10; attempt++) {
    const ids = await vits.stored().catch(() => []);
    storedIds = Array.isArray(ids) ? ids : [];
    if (storedIds.includes(voiceId)) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const next = new Set<string>(await getStoredLocalVoiceIds());
  for (const id of storedIds) {
    if (!BROKEN_LOCAL_VOICE_IDS.has(id)) next.add(id);
  }
  next.add(voiceId);
  saveStoredMirror(Array.from(next));
}

export async function removeLocalVoice(voiceId: string): Promise<void> {
  if (!isLocalNeuralTtsSupported()) return;
  const info = findVoiceInfo(voiceId);

  if (info?.engine === 'kokoro') {
    const rawId = getKokoroRawId(info.id);
    cachedVoiceBinMap.delete(rawId);
    await deleteOpfsFile(KOKORO_OPFS_DIR, `${rawId}.bin`);
    const remaining = await listOpfsFileNames(KOKORO_OPFS_DIR);
    const hasAnyVoice = Array.from(remaining).some((name) => name.endsWith('.bin'));
    if (!hasAnyVoice) {
      disposeKokoroWorkers();
      await releaseCachedSessionIfMatches('kokoro:');
      cachedKokoroVocab = null;
      await deleteOpfsFile(KOKORO_OPFS_DIR, KOKORO_LEGACY_FP16_FILE);
      await deleteOpfsFile(KOKORO_OPFS_DIR, KOKORO_MODEL_Q8_FILE);
      await deleteOpfsFile(KOKORO_OPFS_DIR, KOKORO_TOKENIZER_FILE);
    }
  } else if (info?.engine === 'piper-custom') {
    cachedPiperCfgMap.delete(info.id);
    await releaseCachedSessionIfMatches(`piper-custom:${info.id}`);
    await deleteOpfsFile(PIPER_CUSTOM_OPFS_DIR, `${info.id}.onnx`);
    await deleteOpfsFile(PIPER_CUSTOM_OPFS_DIR, `${info.id}.onnx.json`);
  } else {
    const vits = await loadVitsModule();
    await vits.remove(voiceId as VoiceId).catch(() => undefined);
  }

  const next = (await getStoredLocalVoiceIds()).filter((id) => id !== voiceId);
  saveStoredMirror(next);
}

async function runKokoroInference(
  info: LocalNeuralVoiceInfo,
  text: string,
  signal?: AbortSignal
): Promise<Blob> {
  const rawId = getKokoroRawId(info.id);
  const files = await listOpfsFileNames(KOKORO_OPFS_DIR);

  // Cleanly replace any legacy fp16 model downloaded under commit 98398ee with verified q8.
  if (!files.has(KOKORO_MODEL_Q8_FILE)) {
    await downloadToOpfsWithProgress(
      KOKORO_OPFS_DIR,
      KOKORO_MODEL_Q8_FILE,
      `${KOKORO_HF_BASE}/onnx/${KOKORO_MODEL_Q8_FILE}`
    );
  }
  if (files.has(KOKORO_LEGACY_FP16_FILE)) {
    await deleteOpfsFile(KOKORO_OPFS_DIR, KOKORO_LEGACY_FP16_FILE);
  }
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  if (!cachedKokoroVocab) {
    const tokBuf = await readOpfsArrayBuffer(KOKORO_OPFS_DIR, KOKORO_TOKENIZER_FILE);
    const tokJson = JSON.parse(new TextDecoder().decode(tokBuf)) as {
      model?: { vocab?: Record<string, number> };
    };
    const vocab = tokJson.model?.vocab;
    if (!vocab) throw new Error('KOKORO_TOKENIZER_INVALID');
    cachedKokoroVocab = vocab;
  }

  let voiceData = cachedVoiceBinMap.get(rawId);
  if (!voiceData) {
    const voiceBuf = await readOpfsArrayBuffer(KOKORO_OPFS_DIR, `${rawId}.bin`);
    voiceData = new Float32Array(voiceBuf);
    cachedVoiceBinMap.set(rawId, voiceData);
  }

  // Only serialize lightweight phonemization (~250ms); run ONNX in parallel worker pool!
  const ipa = await phonemizeSerialized(text, info.espeakLang);
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const ids = mapIpaToVocabIds(ipa, cachedKokoroVocab, 510);
  if (ids.length <= 2) {
    throw new Error('KOKORO_EMPTY_PHONEMES');
  }

  const styleOffset = 256 * Math.min(Math.max(ids.length - 2, 0), 509);
  const styleSlice = voiceData.slice(styleOffset, styleOffset + 256);

  let waveform: Float32Array | undefined;
  if (typeof Worker !== 'undefined') {
    waveform = await runInKokoroWorkerPool(ids, styleSlice, 1.0, signal);
  } else {
    const ort = await loadOrtModule();
    const session = await getOrCreateSession('kokoro:q8:wasm', ort, () =>
      readOpfsArrayBuffer(KOKORO_OPFS_DIR, KOKORO_MODEL_Q8_FILE)
    );
    const outputs = await session.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      style: new ort.Tensor('float32', styleSlice, [1, 256]),
      speed: new ort.Tensor('float32', Float32Array.from([1.0]), [1])
    });
    waveform = outputs.waveform?.data as Float32Array | undefined;
  }

  if (!waveform || !validateWaveformSamples(waveform)) {
    throw new Error('KOKORO_INVALID_WAVEFORM');
  }
  return encodeFloat32PcmToWavBlob(waveform, 24000);
}

async function runPiperCustomInference(info: LocalNeuralVoiceInfo, text: string): Promise<Blob> {
  const ort = await loadOrtModule();

  let cfg = cachedPiperCfgMap.get(info.id);
  if (!cfg) {
    const cfgBuf = await readOpfsArrayBuffer(PIPER_CUSTOM_OPFS_DIR, `${info.id}.onnx.json`);
    cfg = JSON.parse(new TextDecoder().decode(cfgBuf)) as PiperConfigJson;
    cachedPiperCfgMap.set(info.id, cfg);
  }

  const ipa = await phonemizeToIpa(text, cfg.espeak?.voice || info.espeakLang);
  const ids = mapIpaToPiperIds(ipa, cfg.phoneme_id_map);
  if (ids.length <= 3) {
    throw new Error('PIPER_EMPTY_PHONEMES');
  }

  const session = await getOrCreateSession(
    `piper-custom:${info.id}`,
    ort,
    () => readOpfsArrayBuffer(PIPER_CUSTOM_OPFS_DIR, `${info.id}.onnx`)
  );

  const feeds: Record<string, import('onnxruntime-web').Tensor> = {
    input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor(
      'float32',
      Float32Array.from([
        cfg.inference.noise_scale,
        cfg.inference.length_scale,
        cfg.inference.noise_w
      ]),
      [3]
    )
  };
  if (cfg.speaker_id_map && Object.keys(cfg.speaker_id_map).length > 0) {
    feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
  }

  const outputs = await session.run(feeds);
  const audio = outputs.output?.data as Float32Array | undefined;
  if (!audio || audio.length < 32) {
    throw new Error('PIPER_EMPTY_AUDIO');
  }
  return encodeFloat32PcmToWavBlob(audio, cfg.audio.sample_rate || 22050);
}

export function synthesizeLocalNeuralWav(
  voiceId: string,
  text: string,
  signal?: AbortSignal
): Promise<Blob> {
  if (BROKEN_LOCAL_VOICE_IDS.has(voiceId)) {
    return Promise.reject(new Error('UNSUPPORTED_LOCAL_VOICE'));
  }
  const info = findVoiceInfo(voiceId);
  if (info?.engine === 'kokoro') {
    if (signal?.aborted) {
      return Promise.reject(new DOMException('Aborted', 'AbortError'));
    }
    return runKokoroInference(info, text, signal);
  }

  // Release Kokoro workers when switching to Piper to keep RAM usage minimal.
  disposeKokoroWorkers();
  const job = synthChain
    .catch(() => undefined)
    .then(async () => {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      let wav: Blob;
      if (info?.engine === 'piper-custom') {
        wav = await runPiperCustomInference(info, text);
      } else {
        const ort = await loadOrtModule().catch(() => null);
        if (ort) {
          ort.env.wasm.numThreads = 1;
        }
        const vits = await loadVitsModule();
        if (signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        wav = await vits.predict({
          text,
          voiceId: voiceId as VoiceId
        });
      }
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      return wav;
    });
  synthChain = job;
  return job;
}
