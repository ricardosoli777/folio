import type { VoiceId } from '@diffusionstudio/vits-web';

export interface LocalNeuralVoiceInfo {
  id: VoiceId;
  voiceURI: string;
  name: string;
  lang: 'pt-BR' | 'en-US' | 'en-GB' | 'es-MX' | 'es-ES' | 'de-DE' | 'fr-FR' | 'it-IT';
  sizeLabel: string;
}

export const BROKEN_LOCAL_VOICE_IDS: ReadonlySet<string> = new Set(['pt_BR-edresson-low']);

export const LOCAL_NEURAL_VOICES: readonly LocalNeuralVoiceInfo[] = [
  {
    id: 'pt_BR-faber-medium',
    voiceURI: 'local:pt_BR-faber-medium',
    name: 'Faber (PT-BR · Neural Offline)',
    lang: 'pt-BR',
    sizeLabel: '~63 MB'
  },
  {
    id: 'en_US-hfc_female-medium',
    voiceURI: 'local:en_US-hfc_female-medium',
    name: 'Hannah (EN-US · Neural Offline)',
    lang: 'en-US',
    sizeLabel: '~63 MB'
  },
  {
    id: 'en_US-lessac-medium',
    voiceURI: 'local:en_US-lessac-medium',
    name: 'Lessac (EN-US · Neural Offline)',
    lang: 'en-US',
    sizeLabel: '~63 MB'
  },
  {
    id: 'en_GB-alba-medium',
    voiceURI: 'local:en_GB-alba-medium',
    name: 'Alba (EN-GB · Neural Offline)',
    lang: 'en-GB',
    sizeLabel: '~63 MB'
  },
  {
    id: 'es_MX-ald-medium',
    voiceURI: 'local:es_MX-ald-medium',
    name: 'Ald (ES-MX · Neural Offline)',
    lang: 'es-MX',
    sizeLabel: '~63 MB'
  },
  {
    id: 'es_ES-davefx-medium',
    voiceURI: 'local:es_ES-davefx-medium',
    name: 'Davefx (ES-ES · Neural Offline)',
    lang: 'es-ES',
    sizeLabel: '~63 MB'
  },
  {
    id: 'de_DE-thorsten-medium',
    voiceURI: 'local:de_DE-thorsten-medium',
    name: 'Thorsten (DE-DE · Neural Offline)',
    lang: 'de-DE',
    sizeLabel: '~63 MB'
  },
  {
    id: 'fr_FR-siwis-medium',
    voiceURI: 'local:fr_FR-siwis-medium',
    name: 'Siwis (FR-FR · Neural Offline)',
    lang: 'fr-FR',
    sizeLabel: '~63 MB'
  },
  {
    id: 'it_IT-riccardo-x_low',
    voiceURI: 'local:it_IT-riccardo-x_low',
    name: 'Riccardo (IT-IT · Leve Offline)',
    lang: 'it-IT',
    sizeLabel: '~16 MB'
  }
];

const STORED_MIRROR_KEY = 'folio.tts.localStored.v1';
let vitsModulePromise: Promise<typeof import('@diffusionstudio/vits-web')> | null = null;
let synthChain: Promise<unknown> = Promise.resolve();

function loadVitsModule() {
  if (!vitsModulePromise) {
    vitsModulePromise = import('@diffusionstudio/vits-web');
  }
  return vitsModulePromise;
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
          (id): id is string => typeof id === 'string' && Boolean(id) && !BROKEN_LOCAL_VOICE_IDS.has(id)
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

export async function getStoredLocalVoiceIds(): Promise<string[]> {
  if (!isLocalNeuralTtsSupported()) return [];
  try {
    const vits = await loadVitsModule();
    const ids = await vits.stored();
    const list = (Array.isArray(ids) ? [...ids] : []).filter((id) => !BROKEN_LOCAL_VOICE_IDS.has(id));
    saveStoredMirror(list);
    return list;
  } catch {
    return getCachedStoredLocalVoiceIdsSync();
  }
}

export async function downloadLocalVoice(
  voiceId: VoiceId,
  onProgress?: (pct: number) => void
): Promise<void> {
  if (!isLocalNeuralTtsSupported()) {
    throw new Error('OPFS_UNSUPPORTED');
  }
  if (BROKEN_LOCAL_VOICE_IDS.has(voiceId)) {
    throw new Error('UNSUPPORTED_LOCAL_VOICE');
  }
  const vits = await loadVitsModule();
  await vits.download(voiceId, (progress) => {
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
  const next = new Set<string>(storedIds.filter((id) => !BROKEN_LOCAL_VOICE_IDS.has(id)));
  next.add(voiceId);
  saveStoredMirror(Array.from(next));
}

export async function removeLocalVoice(voiceId: VoiceId): Promise<void> {
  if (!isLocalNeuralTtsSupported()) return;
  const vits = await loadVitsModule();
  await vits.remove(voiceId).catch(() => undefined);
  const storedIds = await vits.stored().catch(() => []);
  const next = (Array.isArray(storedIds) ? storedIds : []).filter((id) => id !== voiceId);
  saveStoredMirror(next);
}

export function synthesizeLocalNeuralWav(
  voiceId: string,
  text: string,
  signal?: AbortSignal
): Promise<Blob> {
  if (BROKEN_LOCAL_VOICE_IDS.has(voiceId)) {
    return Promise.reject(new Error('UNSUPPORTED_LOCAL_VOICE'));
  }
  const job = synthChain
    .catch(() => undefined)
    .then(async () => {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const vits = await loadVitsModule();
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const wav = await vits.predict({
        text,
        voiceId: voiceId as VoiceId
      });
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      return wav;
    });
  synthChain = job;
  return job;
}
