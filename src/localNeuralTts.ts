import type { VoiceId } from '@diffusionstudio/vits-web';
import {
  applyPiperWarmthEq,
  computePiperLengthScale,
  computePiperNoiseScale,
  computePiperNoiseW,
  concatAudioSegmentsWithPauses,
  encodeFloat32PcmToWavBlob,
  getPiperProsodyMultipliers,
  mapIpaToPiperIds,
  PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER,
  PIPER_DEFAULT_NOISE_SCALE_MULTIPLIER,
  PIPER_DEFAULT_NOISE_W_MULTIPLIER,
  PIPER_EQ_PRESETS,
  PIPER_TARGET_RMS,
  splitPiperSentences,
  type PiperEqBand,
  type PiperEqProfile,
  type PiperProsodyKind
} from './piperUtils';
import type { PiperWorkerRequest, PiperWorkerResponse } from './piperWorker';

export {
  applyPiperWarmthEq,
  computePiperLengthScale,
  computePiperNoiseScale,
  computePiperNoiseW,
  concatAudioSegmentsWithPauses,
  encodeFloat32PcmToWavBlob,
  getPiperProsodyMultipliers,
  mapIpaToPiperIds,
  PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER,
  PIPER_DEFAULT_NOISE_SCALE_MULTIPLIER,
  PIPER_DEFAULT_NOISE_W_MULTIPLIER,
  PIPER_EQ_PRESETS,
  PIPER_TARGET_RMS,
  splitPiperSentences,
  type PiperEqBand,
  type PiperEqProfile,
  type PiperProsodyKind
};

export type LocalNeuralEngine = 'piper-custom' | 'piper-vits';

export interface LocalNeuralVoiceInfo {
  id: string;
  voiceURI: string;
  name: string;
  lang:
    | 'pt-BR'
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
  /** Optional per-voice calm/smooth VITS tuning multipliers */
  lengthScaleMultiplier?: number;
  noiseScaleMultiplier?: number;
  noiseWMultiplier?: number;
  /** Optional Antônio-calibrated warmth biquad EQ preset */
  eqProfile?: PiperEqProfile;
  /** Hugging Face repo hosting the model when engine === 'piper-custom' (default: rhasspy/piper-voices) */
  hfRepo?: string;
  /** Relative path inside hfRepo (default: rhasspy/piper-voices) when engine === 'piper-custom' */
  piperPath?: string;
}

export const BROKEN_LOCAL_VOICE_IDS: ReadonlySet<string> = new Set(['pt_BR-edresson-low']);
export const REMOVED_LOCAL_VOICE_IDS: ReadonlySet<string> = new Set([
  'pt_BR-helena-medium',
  'pt_BR-jeff-medium',
  'pt_PT-tugao-medium'
]);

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

export const LOCAL_NEURAL_VOICES: readonly LocalNeuralVoiceInfo[] = [
  // --- Piper Offline PT-BR (CC0 · ~60 MB each · tuned calm & smooth) ---
  {
    id: 'pt_BR-faber-medium',
    voiceURI: 'local:pt_BR-faber-medium',
    name: 'Faber (PT-BR · Suave · Piper Offline)',
    lang: 'pt-BR',
    sizeLabel: '~60 MB',
    engine: 'piper-vits',
    espeakLang: 'pt-br',
    lengthScaleMultiplier: 1.32,
    noiseScaleMultiplier: 0.72,
    noiseWMultiplier: 0.75,
    eqProfile: 'faber'
  },
  {
    id: 'pt_BR-cadu-medium',
    voiceURI: 'local:pt_BR-cadu-medium',
    name: 'Cadu (PT-BR · Suave · Piper Offline)',
    lang: 'pt-BR',
    sizeLabel: '~60 MB',
    engine: 'piper-custom',
    espeakLang: 'pt-br',
    piperPath: 'pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx',
    lengthScaleMultiplier: 1.3,
    noiseScaleMultiplier: 0.78,
    noiseWMultiplier: 0.85,
    eqProfile: 'cadu'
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

let vitsModulePromise: Promise<typeof import('@diffusionstudio/vits-web')> | null = null;
let legacyCleanupDone = false;

interface PendingPiperJob {
  id: number;
  voiceId: string;
  opfsDir: 'piper-custom' | 'piper';
  espeakLang: string;
  text: string;
  lengthScaleMultiplier: number;
  noiseScaleMultiplier: number;
  noiseWMultiplier: number;
  eqProfile: PiperEqProfile;
  isParagraphEnd: boolean;
  signal?: AbortSignal;
  aborted: boolean;
  cleanupAbort?: () => void;
  resolve: (wav: Blob) => void;
  reject: (err: unknown) => void;
}

let piperWorker: Worker | null = null;
let nextPiperJobId = 1;
let activePiperJob: PendingPiperJob | null = null;
const pendingPiperJobs: PendingPiperJob[] = [];

function createAbortError(): Error {
  return typeof DOMException !== 'undefined'
    ? new DOMException('Aborted', 'AbortError')
    : Object.assign(new Error('Aborted'), { name: 'AbortError' });
}

function finalizeJob(job: PendingPiperJob): void {
  job.cleanupAbort?.();
  job.cleanupAbort = undefined;
}

function failAllPiperJobs(err: unknown): void {
  if (activePiperJob) {
    const job = activePiperJob;
    activePiperJob = null;
    finalizeJob(job);
    if (!job.aborted) {
      job.reject(err);
    }
  }
  while (pendingPiperJobs.length > 0) {
    const job = pendingPiperJobs.shift()!;
    finalizeJob(job);
    if (!job.aborted) {
      job.reject(err);
    }
  }
}

function pumpPiperQueue(): void {
  if (activePiperJob) return;
  while (pendingPiperJobs.length > 0) {
    const next = pendingPiperJobs.shift()!;
    if (next.aborted || next.signal?.aborted) {
      next.aborted = true;
      finalizeJob(next);
      next.reject(createAbortError());
      continue;
    }
    const worker = ensurePiperWorker();
    activePiperJob = next;
    const payload: PiperWorkerRequest = {
      type: 'synthesize',
      id: next.id,
      voiceId: next.voiceId,
      opfsDir: next.opfsDir,
      espeakLang: next.espeakLang,
      text: next.text,
      lengthScaleMultiplier: next.lengthScaleMultiplier,
      noiseScaleMultiplier: next.noiseScaleMultiplier,
      noiseWMultiplier: next.noiseWMultiplier,
      eqProfile: next.eqProfile,
      isParagraphEnd: next.isParagraphEnd
    };
    worker.postMessage(payload);
    return;
  }
}

function ensurePiperWorker(): Worker {
  if (piperWorker) return piperWorker;
  if (typeof Worker === 'undefined') {
    throw new Error('WEB_WORKER_UNSUPPORTED');
  }
  const worker = new Worker(new URL('./piperWorker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (ev: MessageEvent<PiperWorkerResponse>) => {
    const msg = ev.data;
    if (!msg) return;
    if (!activePiperJob || activePiperJob.id !== msg.id) return;

    const job = activePiperJob;
    activePiperJob = null;
    finalizeJob(job);

    if (!job.aborted && !job.signal?.aborted) {
      if (msg.type === 'result') {
        job.resolve(new Blob([msg.wavBuffer], { type: 'audio/wav' }));
      } else {
        job.reject(new Error(msg.message || 'PIPER_WORKER_FAILED'));
      }
    }
    pumpPiperQueue();
  };
  worker.onerror = (ev) => {
    if (piperWorker === worker) {
      piperWorker = null;
    }
    try {
      worker.terminate();
    } catch {
      // ignore
    }
    failAllPiperJobs(new Error(ev.message || 'PIPER_WORKER_ERROR'));
  };
  piperWorker = worker;
  return worker;
}

function releaseWorkerVoice(voiceId?: string): void {
  if (!piperWorker) return;
  try {
    const payload: PiperWorkerRequest = { type: 'release', voiceId };
    piperWorker.postMessage(payload);
  } catch {
    // ignore
  }
}

function findVoiceInfo(voiceId: string): LocalNeuralVoiceInfo | undefined {
  return LOCAL_NEURAL_VOICES.find((v) => v.id === voiceId);
}

function loadVitsModule() {
  if (!vitsModulePromise) {
    vitsModulePromise = import('@diffusionstudio/vits-web');
  }
  return vitsModulePromise;
}

function isUsableLocalVoiceId(id: string): boolean {
  return (
    Boolean(id) &&
    !BROKEN_LOCAL_VOICE_IDS.has(id) &&
    !REMOVED_LOCAL_VOICE_IDS.has(id) &&
    !id.startsWith('kokoro:')
  );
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

async function cleanupLegacyLocalOpfs(): Promise<void> {
  if (legacyCleanupDone || !isLocalNeuralTtsSupported()) return;
  legacyCleanupDone = true;
  try {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry('kokoro', { recursive: true });
  } catch {
    // Directory did not exist or could not be removed
  }
  for (const removedId of REMOVED_LOCAL_VOICE_IDS) {
    await deleteOpfsFile(PIPER_CUSTOM_OPFS_DIR, `${removedId}.onnx`);
    await deleteOpfsFile(PIPER_CUSTOM_OPFS_DIR, `${removedId}.onnx.json`);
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

export async function getStoredLocalVoiceIds(): Promise<string[]> {
  if (!isLocalNeuralTtsSupported()) return [];
  void cleanupLegacyLocalOpfs();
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
    releaseWorkerVoice(info.id);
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

  releaseWorkerVoice(voiceId);
  if (info?.engine === 'piper-custom') {
    await deleteOpfsFile(PIPER_CUSTOM_OPFS_DIR, `${info.id}.onnx`);
    await deleteOpfsFile(PIPER_CUSTOM_OPFS_DIR, `${info.id}.onnx.json`);
  } else {
    const vits = await loadVitsModule();
    await vits.remove(voiceId as VoiceId).catch(() => undefined);
  }

  const next = (await getStoredLocalVoiceIds()).filter((id) => id !== voiceId);
  saveStoredMirror(next);
}

export function synthesizeLocalNeuralWav(
  voiceId: string,
  text: string,
  signal?: AbortSignal,
  options?: { isParagraphEnd?: boolean }
): Promise<Blob> {
  if (!isUsableLocalVoiceId(voiceId)) {
    return Promise.reject(new Error('UNSUPPORTED_LOCAL_VOICE'));
  }
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  const info = findVoiceInfo(voiceId);
  const opfsDir: 'piper-custom' | 'piper' =
    info?.engine === 'piper-custom' ? PIPER_CUSTOM_OPFS_DIR : 'piper';
  const espeakLang = info?.espeakLang ?? 'pt-br';

  return new Promise<Blob>((resolve, reject) => {
    const job: PendingPiperJob = {
      id: nextPiperJobId++,
      voiceId,
      opfsDir,
      espeakLang,
      text,
      lengthScaleMultiplier: info?.lengthScaleMultiplier ?? PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER,
      noiseScaleMultiplier: info?.noiseScaleMultiplier ?? PIPER_DEFAULT_NOISE_SCALE_MULTIPLIER,
      noiseWMultiplier: info?.noiseWMultiplier ?? PIPER_DEFAULT_NOISE_W_MULTIPLIER,
      eqProfile: info?.eqProfile ?? 'default',
      isParagraphEnd: options?.isParagraphEnd ?? true,
      signal,
      aborted: false,
      resolve,
      reject
    };

    if (signal) {
      const onAbort = () => {
        if (job.aborted) return;
        job.aborted = true;
        finalizeJob(job);
        const idx = pendingPiperJobs.indexOf(job);
        if (idx >= 0) {
          pendingPiperJobs.splice(idx, 1);
        }
        job.reject(createAbortError());
      };
      signal.addEventListener('abort', onAbort, { once: true });
      job.cleanupAbort = () => signal.removeEventListener('abort', onAbort);
    }

    pendingPiperJobs.push(job);
    try {
      pumpPiperQueue();
    } catch (err) {
      const idx = pendingPiperJobs.indexOf(job);
      if (idx >= 0) pendingPiperJobs.splice(idx, 1);
      finalizeJob(job);
      reject(err);
    }
  });
}
