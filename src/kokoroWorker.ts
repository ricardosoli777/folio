type OrtModule = typeof import('onnxruntime-web');
type OrtSession = import('onnxruntime-web').InferenceSession;

export type KokoroWorkerInMessage =
  | { type: 'infer'; id: number; ids: number[]; style: Float32Array; speed: number }
  | { type: 'release' };

export type KokoroWorkerOutMessage =
  | { type: 'result'; id: number; waveform: Float32Array }
  | { type: 'error'; id: number; message: string };

const KOKORO_OPFS_DIR = 'kokoro';
const KOKORO_MODEL_Q8_FILE = 'model_quantized.onnx';
const ORT_WASM_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/';

let ortPromise: Promise<OrtModule> | null = null;
let session: OrtSession | null = null;
let chain: Promise<unknown> = Promise.resolve();

function isValidWaveform(samples: Float32Array): boolean {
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

async function getOrt(): Promise<OrtModule> {
  if (!ortPromise) {
    ortPromise = import('onnxruntime-web');
  }
  const ort = await ortPromise;
  ort.env.allowLocalModels = false;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = ORT_WASM_BASE;
  return ort;
}

async function getSession(ort: OrtModule): Promise<OrtSession> {
  if (session) return session;
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(KOKORO_OPFS_DIR, { create: false });
  const fh = await dir.getFileHandle(KOKORO_MODEL_Q8_FILE);
  const file = await fh.getFile();
  const bytes = await file.arrayBuffer();
  session = await ort.InferenceSession.create(bytes);
  return session;
}

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<KokoroWorkerInMessage>) => void) | null;
  postMessage: (message: KokoroWorkerOutMessage, transfer?: Transferable[]) => void;
};

ctx.onmessage = (ev: MessageEvent<KokoroWorkerInMessage>) => {
  const msg = ev.data;
  if (!msg) return;

  if (msg.type === 'release') {
    chain = chain
      .catch(() => undefined)
      .then(async () => {
        const s = session;
        session = null;
        try {
          await s?.release?.();
        } catch {
          // ignore
        }
      });
    return;
  }

  if (msg.type === 'infer') {
    chain = chain
      .catch(() => undefined)
      .then(async () => {
        try {
          const ort = await getOrt();
          const sess = await getSession(ort);
          const outputs = await sess.run({
            input_ids: new ort.Tensor('int64', BigInt64Array.from(msg.ids.map(BigInt)), [
              1,
              msg.ids.length
            ]),
            style: new ort.Tensor('float32', msg.style, [1, 256]),
            speed: new ort.Tensor('float32', Float32Array.from([msg.speed]), [1])
          });
          const raw = outputs.waveform?.data as Float32Array | undefined;
          if (!raw || !isValidWaveform(raw)) {
            throw new Error('KOKORO_INVALID_WAVEFORM');
          }
          const copy = new Float32Array(raw.length);
          copy.set(raw);
          ctx.postMessage({ type: 'result', id: msg.id, waveform: copy }, [copy.buffer]);
        } catch (err) {
          ctx.postMessage({
            type: 'error',
            id: msg.id,
            message: err instanceof Error ? err.message : String(err)
          });
        }
      });
  }
};
