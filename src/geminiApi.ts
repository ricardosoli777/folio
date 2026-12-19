import { getKvValue, setKvValue } from './storage';

/**
 * Google Gemini API client that runs entirely on the user's device.
 * The API key (created for free in Google AI Studio) never leaves the device except to
 * talk to generativelanguage.googleapis.com directly. No Folio server is involved.
 */

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const GEMINI_KEY_IDB_KEY = 'gemini_api_key';

export const GEMINI_CHAT_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'] as const;
export const GEMINI_TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;

export const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey';

export type GeminiErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'REQUEST_FAILED'
  | 'EMPTY_RESPONSE';

export class GeminiApiError extends Error {
  readonly code: GeminiErrorCode;
  readonly status: number;

  constructor(code: GeminiErrorCode, status = 0) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export interface GeminiChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export async function getSavedGeminiKey(): Promise<string> {
  const val = await getKvValue(GEMINI_KEY_IDB_KEY);
  return val ? val.trim() : '';
}

export async function saveGeminiKey(key: string): Promise<void> {
  await setKvValue(GEMINI_KEY_IDB_KEY, key.trim());
}

export async function clearGeminiKey(): Promise<void> {
  await saveGeminiKey('');
}

export function looksLikeGeminiKey(key: string): boolean {
  const clean = key.trim();
  if (clean.length < 16 || clean.length > 256) return false;
  if (/\s/.test(clean)) return false;
  if (/^sk-(?:proj-|or-v1-|[A-Za-z0-9]{20,})/.test(clean)) return false;
  return /^[0-9A-Za-z._\-+/=]+$/.test(clean);
}

function throwForStatus(status: number, bodyText: string): never {
  const lower = bodyText.toLowerCase();
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthenticated') ||
    lower.includes('api key expired')
  ) {
    throw new GeminiApiError('INVALID_API_KEY', status);
  }
  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    throw new GeminiApiError('RATE_LIMITED', status);
  }
  throw new GeminiApiError('REQUEST_FAILED', status);
}

async function postInteraction(
  apiKey: string,
  payload: Record<string, unknown>,
  signal?: AbortSignal
): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${GEMINI_BASE}/interactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      signal,
      body: JSON.stringify(payload)
    });
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
    throw new GeminiApiError('NETWORK_ERROR');
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throwForStatus(res.status, text);
  }

  return res.json().catch(() => null);
}

function isModelUnavailable(err: unknown): boolean {
  return (
    err instanceof GeminiApiError &&
    (err.status === 404 || err.status === 429 || err.status === 500 || err.status === 503)
  );
}

/** Collects text from either the current `steps` schema or the legacy `outputs` schema. */
export function extractGeminiText(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const root = data as {
    output_text?: unknown;
    steps?: unknown;
    outputs?: unknown;
  };
  if (typeof root.output_text === 'string' && root.output_text.trim()) {
    return root.output_text.trim();
  }

  const parts: string[] = [];
  const collect = (content: unknown) => {
    if (!Array.isArray(content)) return;
    for (const item of content) {
      if (item && typeof item === 'object') {
        const rec = item as { type?: unknown; text?: unknown };
        if ((rec.type === 'text' || rec.type === undefined) && typeof rec.text === 'string') {
          parts.push(rec.text);
        }
      }
    }
  };

  if (Array.isArray(root.steps)) {
    for (const step of root.steps) {
      if (step && typeof step === 'object') {
        const rec = step as { type?: unknown; content?: unknown };
        if (rec.type === 'model_output') collect(rec.content);
      }
    }
  }
  if (parts.length === 0 && Array.isArray(root.outputs)) {
    collect(root.outputs);
  }
  return parts.join('').trim();
}

/** Finds the first base64 audio payload anywhere in an Interactions response. */
export function extractGeminiAudio(data: unknown): { base64: string; mime: string } | null {
  const seen = new Set<unknown>();
  const walk = (node: unknown): { base64: string; mime: string } | null => {
    if (!node || typeof node !== 'object' || seen.has(node)) return null;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = walk(item);
        if (found) return found;
      }
      return null;
    }
    const rec = node as Record<string, unknown>;
    const mime =
      typeof rec.mime_type === 'string'
        ? rec.mime_type
        : typeof rec.mimeType === 'string'
          ? rec.mimeType
          : '';
    if (
      typeof rec.data === 'string' &&
      rec.data.length > 64 &&
      (rec.type === 'audio' || mime.startsWith('audio/'))
    ) {
      return { base64: rec.data, mime: mime || 'audio/wav' };
    }
    for (const value of Object.values(rec)) {
      const found = walk(value);
      if (found) return found;
    }
    return null;
  };
  return walk(data);
}

export async function geminiChat(params: {
  apiKey: string;
  systemInstruction: string;
  history?: GeminiChatTurn[];
  userMessage: string;
  signal?: AbortSignal;
}): Promise<{ text: string; model: string }> {
  const apiKey = params.apiKey.trim();
  if (!apiKey) throw new GeminiApiError('MISSING_API_KEY');

  const input: Array<{ type: string; content: Array<{ type: string; text: string }> }> = [];
  for (const turn of params.history ?? []) {
    input.push({
      type: turn.role === 'user' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text: turn.content }]
    });
  }
  input.push({
    type: 'user_input',
    content: [{ type: 'text', text: params.userMessage }]
  });

  let lastErr: unknown = null;
  for (const model of GEMINI_CHAT_MODELS) {
    try {
      const data = await postInteraction(
        apiKey,
        {
          model,
          system_instruction: params.systemInstruction,
          input,
          store: false
        },
        params.signal
      );
      const text = extractGeminiText(data);
      if (!text) {
        lastErr = new GeminiApiError('EMPTY_RESPONSE');
        continue;
      }
      return { text, model };
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
      lastErr = err;
      if (!isModelUnavailable(err) && !(err instanceof GeminiApiError && err.code === 'EMPTY_RESPONSE')) {
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new GeminiApiError('REQUEST_FAILED');
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function geminiSpeech(params: {
  apiKey: string;
  text: string;
  voice: string;
  signal?: AbortSignal;
}): Promise<Blob> {
  const apiKey = params.apiKey.trim();
  if (!apiKey) throw new GeminiApiError('MISSING_API_KEY');

  let lastErr: unknown = null;
  for (const model of GEMINI_TTS_MODELS) {
    try {
      const data = await postInteraction(
        apiKey,
        {
          model,
          input: [
            {
              type: 'user_input',
              content: [
                {
                  type: 'text',
                  text: params.text,
                  annotations: [
                    {
                      type: 'speech_metadata',
                      style: 'warm, natural audiobook narration at a steady, comfortable pace'
                    }
                  ]
                }
              ]
            }
          ],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice: params.voice }] },
          store: false
        },
        params.signal
      );
      const audio = extractGeminiAudio(data);
      if (!audio) {
        lastErr = new GeminiApiError('EMPTY_RESPONSE');
        continue;
      }
      const blob = base64ToBlob(audio.base64, audio.mime.startsWith('audio/') ? audio.mime : 'audio/wav');
      if (blob.size < 64) {
        lastErr = new GeminiApiError('EMPTY_RESPONSE');
        continue;
      }
      return blob;
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
      lastErr = err;
      if (!isModelUnavailable(err) && !(err instanceof GeminiApiError && err.code === 'EMPTY_RESPONSE')) {
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new GeminiApiError('REQUEST_FAILED');
}
