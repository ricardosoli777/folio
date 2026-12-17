const TRANSFORMERS_CDN =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/dist/transformers.min.js';

export type WorkerDirection = 'en-to-pt' | 'pt-to-en';
export type WorkerPriority = 'interactive' | 'prefetch';

const DIRECTION_MODELS: Record<WorkerDirection, { model: string; prefix: string }> = {
  'en-to-pt': { model: 'Xenova/opus-mt-en-ROMANCE', prefix: '>>pt<< ' },
  'pt-to-en': { model: 'Xenova/opus-mt-ROMANCE-en', prefix: '' }
};

export type WorkerInMessage =
  | { type: 'init'; id: number; direction?: WorkerDirection }
  | {
      type: 'translate';
      id: number;
      text: string;
      priority: WorkerPriority;
      direction?: WorkerDirection;
    }
  | { type: 'cancel'; id: number };

export type WorkerOutMessage =
  | { type: 'progress'; phase: 'downloading' | 'preparing'; percent: number }
  | { type: 'init-done'; id: number }
  | { type: 'init-error'; id: number; message: string }
  | { type: 'result'; id: number; text: string }
  | { type: 'error'; id: number; message: string }
  | { type: 'cancelled'; id: number };

interface GenerationOpts {
  do_sample?: boolean;
  num_beams?: number;
  max_new_tokens?: number;
  repetition_penalty?: number;
  no_repeat_ngram_size?: number;
}

type TranslationPipelineOutput =
  | Array<{ translation_text?: string }>
  | { translation_text?: string };

type TranslationPipelineFn = (
  input: string | string[],
  opts?: GenerationOpts
) => Promise<TranslationPipelineOutput>;

interface TransformersWorkerModule {
  env: {
    allowLocalModels: boolean;
    useBrowserCache: boolean;
    backends?: {
      onnx?: {
        wasm?: {
          numThreads?: number;
        };
      };
    };
  };
  pipeline: (
    task: 'translation',
    model: string,
    opts?: {
      dtype?: string;
      device?: string;
      progress_callback?: (info: { status?: string; progress?: number }) => void;
    }
  ) => Promise<TranslationPipelineFn>;
}

interface WorkerScopeLike {
  postMessage: (msg: WorkerOutMessage) => void;
  addEventListener: (
    type: 'message',
    listener: (ev: MessageEvent<WorkerInMessage>) => void
  ) => void;
}

interface QueuedTranslateJob {
  id: number;
  text: string;
  priority: WorkerPriority;
  direction: WorkerDirection;
}

const workerScope = globalThis as unknown as WorkerScopeLike;

const pipelinePromises = new Map<WorkerDirection, Promise<TranslationPipelineFn>>();
const loadedPipelines = new Map<WorkerDirection, TranslationPipelineFn>();

const interactiveQueue: QueuedTranslateJob[] = [];
const prefetchQueue: QueuedTranslateJob[] = [];
const cancelledIds = new Set<number>();
let processingQueue = false;
let activeJobId: number | null = null;

function postOut(msg: WorkerOutMessage): void {
  workerScope.postMessage(msg);
}

async function ensurePipeline(direction: WorkerDirection): Promise<TranslationPipelineFn> {
  const existing = loadedPipelines.get(direction);
  if (existing) return existing;
  const inflight = pipelinePromises.get(direction);
  if (inflight) return inflight;

  const task = (async () => {
    postOut({ type: 'progress', phase: 'downloading', percent: 5 });

    const mod = (await import(
      /* @vite-ignore */ TRANSFORMERS_CDN
    )) as unknown as TransformersWorkerModule;

    mod.env.allowLocalModels = false;
    mod.env.useBrowserCache = true;

    try {
      const wasmEnv = mod.env.backends?.onnx?.wasm;
      if (wasmEnv && !globalThis.crossOriginIsolated) {
        wasmEnv.numThreads = 1;
      }
    } catch {
      // Ignore if wasm backend configuration is read-only
    }

    let highestPct = 5;
    const progressCb = (info: { status?: string; progress?: number }) => {
      if (typeof info.progress === 'number') {
        const pct = Math.max(highestPct, Math.min(99, Math.round(info.progress)));
        highestPct = pct;
        postOut({ type: 'progress', phase: 'downloading', percent: pct });
      }
    };

    const spec = DIRECTION_MODELS[direction];
    const pipe = await mod.pipeline('translation', spec.model, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: progressCb
    });

    loadedPipelines.set(direction, pipe);
    postOut({ type: 'progress', phase: 'preparing', percent: 100 });
    return pipe;
  })();

  pipelinePromises.set(direction, task);
  try {
    return await task;
  } catch (err) {
    if (pipelinePromises.get(direction) === task) {
      pipelinePromises.delete(direction);
    }
    throw err;
  }
}

function dequeueNextJob(): QueuedTranslateJob | undefined {
  while (interactiveQueue.length > 0) {
    const job = interactiveQueue.shift()!;
    if (!cancelledIds.has(job.id)) return job;
    cancelledIds.delete(job.id);
    postOut({ type: 'cancelled', id: job.id });
  }
  while (prefetchQueue.length > 0) {
    const job = prefetchQueue.shift()!;
    if (!cancelledIds.has(job.id)) return job;
    cancelledIds.delete(job.id);
    postOut({ type: 'cancelled', id: job.id });
  }
  return undefined;
}

function extractSingleText(output: TranslationPipelineOutput, fallback: string): string {
  if (Array.isArray(output)) {
    return output[0]?.translation_text?.trim() || fallback;
  }
  return output?.translation_text?.trim() || fallback;
}

async function pumpQueue(): Promise<void> {
  if (processingQueue) return;
  processingQueue = true;

  try {
    while (true) {
      const job = dequeueNextJob();
      if (!job) break;

      activeJobId = job.id;
      try {
        const pipe = await ensurePipeline(job.direction);
        if (cancelledIds.has(job.id)) {
          cancelledIds.delete(job.id);
          postOut({ type: 'cancelled', id: job.id });
          continue;
        }

        const spec = DIRECTION_MODELS[job.direction];
        const maxNew = Math.min(256, Math.max(48, Math.ceil(job.text.length * 0.9)));
        const out = await pipe(`${spec.prefix}${job.text}`, {
          do_sample: false,
          num_beams: 1,
          max_new_tokens: maxNew,
          repetition_penalty: 1.18,
          no_repeat_ngram_size: 3
        });

        if (cancelledIds.has(job.id)) {
          cancelledIds.delete(job.id);
          postOut({ type: 'cancelled', id: job.id });
          continue;
        }

        postOut({
          type: 'result',
          id: job.id,
          text: extractSingleText(out, job.text)
        });
      } catch (err) {
        if (cancelledIds.has(job.id)) {
          cancelledIds.delete(job.id);
          postOut({ type: 'cancelled', id: job.id });
        } else {
          postOut({
            type: 'error',
            id: job.id,
            message: err instanceof Error ? err.message : 'Translation failed'
          });
        }
      } finally {
        activeJobId = null;
      }
    }
  } finally {
    processingQueue = false;
  }
}

function removeFromQueue(queue: QueuedTranslateJob[], id: number): boolean {
  const idx = queue.findIndex((item) => item.id === id);
  if (idx >= 0) {
    queue.splice(idx, 1);
    return true;
  }
  return false;
}

workerScope.addEventListener('message', (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'init') {
    const dir: WorkerDirection = msg.direction === 'pt-to-en' ? 'pt-to-en' : 'en-to-pt';
    void ensurePipeline(dir)
      .then(() => {
        postOut({ type: 'init-done', id: msg.id });
      })
      .catch((err) => {
        postOut({
          type: 'init-error',
          id: msg.id,
          message: err instanceof Error ? err.message : 'Worker init failed'
        });
      });
    return;
  }

  if (msg.type === 'cancel') {
    if (removeFromQueue(interactiveQueue, msg.id) || removeFromQueue(prefetchQueue, msg.id)) {
      postOut({ type: 'cancelled', id: msg.id });
      return;
    }
    if (activeJobId === msg.id) {
      cancelledIds.add(msg.id);
    }
    return;
  }

  if (msg.type === 'translate') {
    const dir: WorkerDirection = msg.direction === 'pt-to-en' ? 'pt-to-en' : 'en-to-pt';
    const job: QueuedTranslateJob = {
      id: msg.id,
      text: msg.text,
      priority: msg.priority,
      direction: dir
    };
    if (msg.priority === 'interactive') {
      interactiveQueue.push(job);
    } else {
      prefetchQueue.push(job);
    }
    void pumpQueue();
  }
});
