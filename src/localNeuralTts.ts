import type { VoiceId } from '@diffusionstudio/vits-web';

export type LocalNeuralEngine = 'piper-custom' | 'piper-vits';

export interface LocalNeuralVoiceInfo {
  id: string;
  voiceURI: string;
  name: string;
  lang:
    | 'pt-BR'
    | 'pt-PT'
    | 'en-US'
    | 'en-GB'
    | 'es-MX'
    | 'es-ES'
    | 'de-DE'
    | 'fr-FR'
    | 'it-IT';
  sizeLabel: string;
  engine: LocalNeuralEngine;
  espeakLang: string;
  /** Hugging Face repo hosting the model when engine === 'piper-custom' (default: rhasspy/piper-voices) */
  hfRepo?: string;
  /** Relative path inside hfRepo (default: rhasspy/piper-voices) when engine === 'piper-custom' */
  piperPath?: string;
}

export const BROKEN_LOCAL_VOICE_IDS: ReadonlySet<string> = new Set(['pt_BR-edresson-low']);

const DEFAULT_PIPER_HF_REPO = 'rhasspy/piper-voices';
const PIPER_CUSTOM_OPFS_DIR = 'piper-custom';

export function getPiperCustomUrls(
  info: LocalNeuralVoiceInfo
): { onnxUrl: string; configUrl: string } | null {
  if (info.engine !== 'piper-custom' || !info.piperPath) return null;
  const repo = info.hfRepo || DEFAULT_PIPER_HF_REPO;
  const onnxUrl = `https://huggingface.co/${repo}/resolve/main/${info.piperPath}`;
  return {
    onnxUrl,
    configUrl: `${onnxUrl}.json`
  };
}

const ORT_WASM_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';
const PIPER_WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';

export const LOCAL_NEURAL_VOICES: readonly LocalNeuralVoiceInfo[] = [
  // --- Piper Offline PT-BR (MIT / CC0 · ~60 MB each · ultra fast on CPU) ---
  {
    id: 'pt_BR-helena-medium',
    voiceURI: 'local:pt_BR-helena-medium',
    name: 'Helena (PT-BR · Feminina · Piper Offline)',
    lang: 'pt-BR',
    sizeLabel: '~61 MB',
    engine: 'piper-custom',
    espeakLang: 'pt-br',
    hfRepo: 'brunodbarros/piper-tts-pt_BR-helena-medium',
    piperPath: 'pt_BR-helena-medium.onnx'
  },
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
  // --- Piper Offline PT-PT (CC0) ---
  {
    id: 'pt_PT-tugao-medium',
    voiceURI: 'local:pt_PT-tugao-medium',
    name: 'Tugão (PT-PT · Piper Offline)',
    lang: 'pt-PT',
    sizeLabel: '~60 MB',
    engine: 'piper-custom',
    espeakLang: 'pt',
    piperPath: 'pt/pt_PT/tug%C3%A3o/medium/pt_PT-tug%C3%A3o-medium.onnx'
  },
  // --- Piper Offline EN-US / EN-GB (Public Domain / CC0 / CC BY 4.0) ---
  {
    id: 'en_US-kristin-medium',
    voiceURI: 'local:en_US-kristin-medium',
    name: 'Kristin (EN-US · Feminina · Piper Offline)',
    lang: 'en-US',
    sizeLabel: '~60 MB',
    engine: 'piper-vits',
    espeakLang: 'en'
  },
  {
    id: 'en_US-joe-medium',
    voiceURI: 'local:en_US-joe-medium',
    name: 'Joe (EN-US · Masculina · Piper Offline)',
    lang: 'en-US',
    sizeLabel: '~60 MB',
    engine: 'piper-vits',
    espeakLang: 'en-us'
  },
  {
    id: 'en_US-bryce-medium',
    voiceURI: 'local:en_US-bryce-medium',
    name: 'Bryce (EN-US · Masculina · Piper Offline)',
    lang: 'en-US',
    sizeLabel: '~61 MB',
    engine: 'piper-custom',
    espeakLang: 'en',
    piperPath: 'en/en_US/bryce/medium/en_US-bryce-medium.onnx'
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
    id: 'en_GB-cori-medium',
    voiceURI: 'local:en_GB-cori-medium',
    name: 'Cori (EN-GB · Feminina · Piper Offline)',
    lang: 'en-GB',
    sizeLabel: '~60 MB',
    engine: 'piper-vits',
    espeakLang: 'en-gb-x-rp'
  },
  // --- Piper Offline ES-MX / ES-ES (Apache 2.0 / Unlicense / CC0) ---
  {
    id: 'es_MX-claude-high',
    voiceURI: 'local:es_MX-claude-high',
    name: 'Claude (ES-MX · Alta · Piper Offline)',
    lang: 'es-MX',
    sizeLabel: '~60 MB',
    engine: 'piper-vits',
    espeakLang: 'es-419'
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
  // --- Piper Offline DE / FR / IT (CC0 / CC BY 4.0) ---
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
    id: 'it_IT-paola-medium',
    voiceURI: 'local:it_IT-paola-medium',
    name: 'Paola (IT-IT · Feminina · Piper Offline)',
    lang: 'it-IT',
    sizeLabel: '~60 MB',
    engine: 'piper-custom',
    espeakLang: 'it',
    piperPath: 'it/it_IT/paola/medium/it_IT-paola-medium.onnx'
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
let legacyKokoroCleanupDone = false;

// Keep only ONE neural ONNX session in RAM at a time to stay light on mobile devices.
let cachedSessionKey: string | null = null;
let cachedSession: OrtSession | null = null;
const cachedPiperCfgMap = new Map<string, PiperConfigJson>();

function findVoiceInfo(voiceId: string): LocalNeuralVoiceInfo | undefined {
  return LOCAL_NEURAL_VOICES.find((v) => v.id === voiceId);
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
        'script[data-folio-piper-wasm="1"]'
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

function isUsableLocalVoiceId(id: string): boolean {
  return Boolean(id) && !BROKEN_LOCAL_VOICE_IDS.has(id) && !id.startsWith('kokoro:');
}

function saveStoredMirror(ids: string[]): void {
  try {
    const clean = Array.from(new Set(ids.filter(isUsableLocalVoiceId)));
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
      ? parsed.filter((id): id is string => typeof id === 'string' && isUsableLocalVoiceId(id))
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

async function cleanupLegacyKokoroOpfs(): Promise<void> {
  if (legacyKokoroCleanupDone || !isLocalNeuralTtsSupported()) return;
  legacyKokoroCleanupDone = true;
  try {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry('kokoro', { recursive: true });
  } catch {
    // Directory did not exist or could not be removed
  }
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
  loadBytes: () => Promise<ArrayBuffer>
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
  const session = await ort.InferenceSession.create(bytes);
  cachedSession = session;
  cachedSessionKey = key;
  return session;
}

export async function getStoredLocalVoiceIds(): Promise<string[]> {
  if (!isLocalNeuralTtsSupported()) return [];
  void cleanupLegacyKokoroOpfs();
  try {
    const ids = new Set<string>();

    // 1. Existing @diffusionstudio/vits-web Piper voices
    try {
      const vits = await loadVitsModule();
      const vitsIds = await vits.stored();
      if (Array.isArray(vitsIds)) {
        for (const id of vitsIds) {
          if (isUsableLocalVoiceId(id)) ids.add(id);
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
  if (!isUsableLocalVoiceId(voiceId)) {
    throw new Error('UNSUPPORTED_LOCAL_VOICE');
  }

  const info = findVoiceInfo(voiceId);
  const customUrls = info ? getPiperCustomUrls(info) : null;
  if (info && customUrls) {
    onProgress?.(2);
    await downloadToOpfsWithProgress(
      PIPER_CUSTOM_OPFS_DIR,
      `${info.id}.onnx.json`,
      customUrls.configUrl
    );
    await downloadToOpfsWithProgress(
      PIPER_CUSTOM_OPFS_DIR,
      `${info.id}.onnx`,
      customUrls.onnxUrl,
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
    if (isUsableLocalVoiceId(id)) next.add(id);
  }
  next.add(voiceId);
  saveStoredMirror(Array.from(next));
}

export async function removeLocalVoice(voiceId: string): Promise<void> {
  if (!isLocalNeuralTtsSupported()) return;
  const info = findVoiceInfo(voiceId);

  if (info?.engine === 'piper-custom') {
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

  const session = await getOrCreateSession(`piper-custom:${info.id}`, ort, () =>
    readOpfsArrayBuffer(PIPER_CUSTOM_OPFS_DIR, `${info.id}.onnx`)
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
  if (!isUsableLocalVoiceId(voiceId)) {
    return Promise.reject(new Error('UNSUPPORTED_LOCAL_VOICE'));
  }
  const job = synthChain
    .catch(() => undefined)
    .then(async () => {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const info = findVoiceInfo(voiceId);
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
