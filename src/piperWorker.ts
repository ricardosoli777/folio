import {
  applyPiperWarmthEq,
  computePiperLengthScale,
  computePiperNoiseScale,
  computePiperNoiseW,
  concatAudioSegmentsWithPauses,
  encodeFloat32PcmToWavArrayBuffer,
  getPiperProsodyMultipliers,
  mapIpaToPiperIds,
  PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER,
  PIPER_DEFAULT_NOISE_SCALE_MULTIPLIER,
  PIPER_DEFAULT_NOISE_W_MULTIPLIER,
  splitPiperSentences,
  type PiperEqProfile
} from './piperUtils';

type PiperOpfsDir = 'piper-custom' | 'piper';

export type PiperWorkerRequest =
  | {
      type: 'synthesize';
      id: number;
      voiceId: string;
      opfsDir: PiperOpfsDir;
      espeakLang: string;
      text: string;
      lengthScaleMultiplier?: number;
      noiseScaleMultiplier?: number;
      noiseWMultiplier?: number;
      eqProfile?: PiperEqProfile;
      isParagraphEnd?: boolean;
    }
  | {
      type: 'release';
      voiceId?: string;
    };

export type PiperWorkerResponse =
  | { type: 'result'; id: number; wavBuffer: ArrayBuffer }
  | { type: 'error'; id: number; message: string };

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
  espeak?: { voice?: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  phoneme_id_map: Record<string, number[]>;
  speaker_id_map?: Record<string, number>;
}

const ORT_WASM_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';
const PIPER_WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';

let ortModulePromise: Promise<OrtModule> | null = null;
let piperPhonemizeFactoryPromise: Promise<CreatePiperPhonemizeFn> | null = null;

// Keep only ONE ONNX session in worker RAM to stay fast and light on mobile devices.
let cachedKey: string | null = null;
let cachedSession: OrtSession | null = null;
const cachedCfgMap = new Map<string, PiperConfigJson>();

let jobChain: Promise<void> = Promise.resolve();

interface WorkerScopeLike {
  postMessage(message: PiperWorkerResponse, transfer?: Transferable[]): void;
  onmessage: ((ev: MessageEvent<PiperWorkerRequest>) => void) | null;
}

const workerScope = self as unknown as WorkerScopeLike;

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
  if (!piperPhonemizeFactoryPromise) {
    piperPhonemizeFactoryPromise = (async () => {
      const res = await fetch(`${PIPER_WASM_BASE}.js`);
      if (!res.ok) {
        throw new Error(`PIPER_PHONEMIZE_LOAD_FAILED:${res.status}`);
      }
      const source = await res.text();
      const moduleSource = `${source}\nexport default createPiperPhonemize;\n`;
      const blobUrl = URL.createObjectURL(new Blob([moduleSource], { type: 'text/javascript' }));
      try {
        const mod = (await import(/* @vite-ignore */ blobUrl)) as {
          default?: CreatePiperPhonemizeFn;
        };
        if (typeof mod.default !== 'function') {
          throw new Error('PIPER_PHONEMIZE_MISSING');
        }
        return mod.default;
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    })().catch((err) => {
      piperPhonemizeFactoryPromise = null;
      throw err;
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
    const timer = setTimeout(() => done(new Error('PHONEMIZE_TIMEOUT')), 15_000);
    createPiperPhonemize({
      print: (line) => {
        lines.push(line);
        clearTimeout(timer);
        done();
      },
      printErr: (errText) => {
        clearTimeout(timer);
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
        clearTimeout(timer);
        done(err instanceof Error ? err : new Error(String(err)));
      });
  });

  if (lines.length === 0) return '';
  const parsed = JSON.parse(lines[0]) as { phonemes?: unknown };
  return Array.isArray(parsed.phonemes) ? parsed.phonemes.join('') : '';
}

async function readOpfsFile(opfsDir: PiperOpfsDir, fileName: string): Promise<ArrayBuffer> {
  if (!navigator.storage || typeof navigator.storage.getDirectory !== 'function') {
    throw new Error('OPFS_UNSUPPORTED');
  }
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(opfsDir, { create: false });
    const fh = await dir.getFileHandle(fileName);
    const file = await fh.getFile();
    return await file.arrayBuffer();
  } catch {
    throw new Error('LOCAL_VOICE_NOT_DOWNLOADED');
  }
}

async function releaseCachedSession(matchVoiceId?: string): Promise<void> {
  if (matchVoiceId) {
    for (const key of Array.from(cachedCfgMap.keys())) {
      if (key.endsWith(`:${matchVoiceId}`)) {
        cachedCfgMap.delete(key);
      }
    }
    if (!cachedKey || !cachedKey.endsWith(`:${matchVoiceId}`)) {
      return;
    }
  } else {
    cachedCfgMap.clear();
  }

  const prev = cachedSession;
  cachedSession = null;
  cachedKey = null;
  if (prev) {
    try {
      await prev.release?.();
    } catch {
      // ignore
    }
  }
}

async function getOrCreateSession(
  key: string,
  ort: OrtModule,
  opfsDir: PiperOpfsDir,
  voiceId: string
): Promise<OrtSession> {
  if (cachedKey === key && cachedSession) {
    return cachedSession;
  }
  const prev = cachedSession;
  cachedSession = null;
  cachedKey = null;
  if (prev) {
    try {
      await prev.release?.();
    } catch {
      // ignore
    }
  }
  const bytes = await readOpfsFile(opfsDir, `${voiceId}.onnx`);
  const session = await ort.InferenceSession.create(bytes);
  cachedSession = session;
  cachedKey = key;
  return session;
}

async function handleSynthesize(
  req: Extract<PiperWorkerRequest, { type: 'synthesize' }>
): Promise<void> {
  const key = `${req.opfsDir}:${req.voiceId}`;
  try {
    const ort = await loadOrtModule();

    let cfg = cachedCfgMap.get(key);
    if (!cfg) {
      const cfgBuf = await readOpfsFile(req.opfsDir, `${req.voiceId}.onnx.json`);
      cfg = JSON.parse(new TextDecoder().decode(cfgBuf)) as PiperConfigJson;
      cachedCfgMap.set(key, cfg);
    }

    const session = await getOrCreateSession(key, ort, req.opfsDir, req.voiceId);
    const espeakVoice = cfg.espeak?.voice || req.espeakLang;
    const sampleRate = cfg.audio.sample_rate || 22050;
    const baseLengthScale = computePiperLengthScale(
      cfg.inference.length_scale,
      req.lengthScaleMultiplier ?? PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER
    );
    const baseNoiseScale = computePiperNoiseScale(
      cfg.inference.noise_scale,
      req.noiseScaleMultiplier ?? PIPER_DEFAULT_NOISE_SCALE_MULTIPLIER
    );
    const baseNoiseW = computePiperNoiseW(
      cfg.inference.noise_w,
      req.noiseWMultiplier ?? PIPER_DEFAULT_NOISE_W_MULTIPLIER
    );
    const hasSpeakers = Boolean(cfg.speaker_id_map && Object.keys(cfg.speaker_id_map).length > 0);
    const isParagraphEnd = req.isParagraphEnd ?? true;

    const rawSegments = splitPiperSentences(req.text, isParagraphEnd);
    const segments =
      rawSegments.length > 0
        ? rawSegments
        : [
            {
              text: req.text.trim(),
              pauseMsAfter: isParagraphEnd ? 520 : 140,
              kind: 'statement' as const
            }
          ];

    const renderedSegments: Array<{ samples: Float32Array; pauseMsAfter: number }> = [];

    for (const seg of segments) {
      if (!seg.text) continue;
      const ipa = await phonemizeToIpa(seg.text, espeakVoice);
      const ids = mapIpaToPiperIds(ipa, cfg.phoneme_id_map);
      if (ids.length <= 3) continue;

      const mod = getPiperProsodyMultipliers(seg.kind);
      const segLength = Math.max(0.5, Math.min(2.5, baseLengthScale * mod.length));
      const segNoise = Math.max(0.15, Math.min(1.0, baseNoiseScale * mod.noise));
      const segNoiseW = Math.max(0.15, Math.min(1.0, baseNoiseW * mod.noiseW));

      const feeds: Record<string, import('onnxruntime-web').Tensor> = {
        input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
        input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
        scales: new ort.Tensor('float32', Float32Array.from([segNoise, segLength, segNoiseW]), [3])
      };
      if (hasSpeakers) {
        feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
      }

      const outputs = await session.run(feeds);
      const audio = outputs.output?.data as Float32Array | undefined;
      if (audio && audio.length >= 32) {
        const polished = applyPiperWarmthEq(
          new Float32Array(audio),
          sampleRate,
          req.eqProfile ?? 'default'
        );
        renderedSegments.push({
          samples: polished,
          pauseMsAfter: seg.pauseMsAfter
        });
      }
    }

    if (renderedSegments.length === 0) {
      throw new Error('PIPER_EMPTY_AUDIO');
    }

    const combined = concatAudioSegmentsWithPauses(renderedSegments, sampleRate);
    const wavBuffer = encodeFloat32PcmToWavArrayBuffer(combined, sampleRate);
    workerScope.postMessage({ type: 'result', id: req.id, wavBuffer }, [wavBuffer]);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    workerScope.postMessage({ type: 'error', id: req.id, message });
  }
}

workerScope.onmessage = (ev: MessageEvent<PiperWorkerRequest>) => {
  const msg = ev.data;
  if (!msg) return;

  if (msg.type === 'release') {
    jobChain = jobChain.catch(() => undefined).then(() => releaseCachedSession(msg.voiceId));
    return;
  }

  if (msg.type === 'synthesize') {
    jobChain = jobChain.catch(() => undefined).then(() => handleSynthesize(msg));
  }
};
