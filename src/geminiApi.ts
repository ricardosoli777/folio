import { getKvValue, setKvValue } from './storage';

/**
 * Google Gemini API client that runs entirely on the user's device.
 * The API key (created for free in Google AI Studio) never leaves the device except to
 * talk to generativelanguage.googleapis.com directly. No Folio server is involved.
 */

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const GEMINI_KEY_IDB_KEY = 'gemini_api_key';

export const GEMINI_CHAT_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'] as const;
export const GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
  'gemini-3.1-flash-tts-preview'
] as const;
export const GEMINI_GENERATE_CONTENT_TTS_MODEL = 'gemini-2.5-flash-preview-tts';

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
  readonly detail?: string;

  constructor(code: GeminiErrorCode, status = 0, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
    this.status = status;
    this.detail = detail;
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

export function extractGoogleErrorMessage(bodyText: string): string {
  const sanitize = (msg: string): string =>
    msg
      .replace(/AIza[0-9A-Za-z_\-]{10,}/g, '[redacted]')
      .replace(/sk-[0-9A-Za-z_\-]{10,}/g, '[redacted]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);

  const trimmed = bodyText.trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    const node = Array.isArray(parsed) ? parsed[0] : parsed;
    if (node && typeof node === 'object') {
      const errObj = (node as { error?: unknown }).error;
      if (errObj && typeof errObj === 'object') {
        const msg = (errObj as { message?: unknown }).message;
        if (typeof msg === 'string' && msg.trim()) {
          return sanitize(msg);
        }
      }
      const msg = (node as { message?: unknown }).message;
      if (typeof msg === 'string' && msg.trim()) {
        return sanitize(msg);
      }
    }
  } catch {
    // not JSON, fall back to plain snippet
  }
  return sanitize(trimmed);
}

function throwForStatus(status: number, bodyText: string): never {
  const lower = bodyText.toLowerCase();
  const detail = extractGoogleErrorMessage(bodyText) || undefined;
  if (
    status === 401 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthenticated') ||
    lower.includes('api key expired')
  ) {
    throw new GeminiApiError('INVALID_API_KEY', status, detail);
  }
  if (status === 403 && !lower.includes('permission_denied') && !lower.includes('billing') && !lower.includes('not enabled')) {
    throw new GeminiApiError('INVALID_API_KEY', status, detail);
  }
  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    throw new GeminiApiError('RATE_LIMITED', status, detail);
  }
  throw new GeminiApiError('REQUEST_FAILED', status, detail);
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

function isTtsFallbackRetryable(err: unknown): boolean {
  if (!(err instanceof GeminiApiError)) return false;
  if (err.code === 'INVALID_API_KEY' || err.code === 'MISSING_API_KEY') return false;
  if (err.code === 'EMPTY_RESPONSE') return true;
  return (
    err.status === 400 ||
    err.status === 403 ||
    err.status === 404 ||
    err.status === 429 ||
    err.status === 500 ||
    err.status === 503
  );
}

function extractGenerateContentAudio(data: unknown): { base64: string; mime: string } | null {
  if (!data || typeof data !== 'object') return null;
  const candidates = (data as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates)) return null;
  for (const cand of candidates) {
    if (!cand || typeof cand !== 'object') continue;
    const content = (cand as { content?: unknown }).content;
    if (!content || typeof content !== 'object') continue;
    const parts = (content as { parts?: unknown }).parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (!part || typeof part !== 'object') continue;
      const inlineData = (part as { inlineData?: unknown; inline_data?: unknown }).inlineData ??
        (part as { inline_data?: unknown }).inline_data;
      if (!inlineData || typeof inlineData !== 'object') continue;
      const rec = inlineData as { data?: unknown; mimeType?: unknown; mime_type?: unknown };
      if (typeof rec.data === 'string' && rec.data.length > 64) {
        const mime =
          typeof rec.mimeType === 'string'
            ? rec.mimeType
            : typeof rec.mime_type === 'string'
              ? rec.mime_type
              : 'audio/l16;rate=24000';
        return { base64: rec.data, mime };
      }
    }
  }
  return null;
}

async function postGenerateContentTts(params: {
  apiKey: string;
  text: string;
  voice: string;
  signal?: AbortSignal;
}): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(
      `${GEMINI_BASE}/models/${GEMINI_GENERATE_CONTENT_TTS_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': params.apiKey
        },
        signal: params.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: params.text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: params.voice }
              }
            }
          }
        })
      }
    );
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
    throw new GeminiApiError('NETWORK_ERROR');
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throwForStatus(res.status, text);
  }

  const data = await res.json().catch(() => null);
  const audio = extractGenerateContentAudio(data) ?? extractGeminiAudio(data);
  if (!audio) {
    throw new GeminiApiError('EMPTY_RESPONSE');
  }
  const blob = base64ToBlob(audio.base64, audio.mime || 'audio/l16;rate=24000');
  if (blob.size < 64) {
    throw new GeminiApiError('EMPTY_RESPONSE');
  }
  return blob;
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
  if (data && typeof data === 'object') {
    const top = data as {
      output_audio?: { data?: unknown; mime_type?: unknown; mimeType?: unknown };
    };
    const oa = top.output_audio;
    if (oa && typeof oa.data === 'string' && oa.data.length > 64) {
      const mime =
        typeof oa.mime_type === 'string'
          ? oa.mime_type
          : typeof oa.mimeType === 'string'
            ? oa.mimeType
            : '';
      return { base64: oa.data, mime: mime || 'audio/wav' };
    }
  }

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

export function wrapPcm16AsWav(pcmBytes: Uint8Array, sampleRate = 24000): Blob {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.byteLength, true);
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
  view.setUint32(40, pcmBytes.byteLength, true);
  const out = new Uint8Array(44 + pcmBytes.byteLength);
  out.set(new Uint8Array(header), 0);
  out.set(pcmBytes, 44);
  return new Blob([out], { type: 'audio/wav' });
}

function hasAudioContainerHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // RIFF (WAV), OggS, fLaC, ID3 (MP3), or MPEG frame sync (0xFF 0xFB/F3/F2)
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return true;
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return true;
  if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) return true;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return true;
  return false;
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const lower = mime.toLowerCase();
  const isRawPcm =
    lower.includes('l16') ||
    lower.includes('pcm') ||
    (!hasAudioContainerHeader(bytes) && (!lower || lower === 'audio/wav'));
  if (isRawPcm) {
    const rateMatch = lower.match(/rate=(\d{4,6})/);
    const rate = rateMatch ? Number(rateMatch[1]) : 24000;
    return wrapPcm16AsWav(bytes, rate);
  }
  return new Blob([bytes], { type: mime.startsWith('audio/') ? mime : 'audio/wav' });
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
                      style:
                        'Warm, calm, expressive audiobook narration with a rich, gentle tone and comfortable unhurried pace. Clearly respect punctuation: brief natural breath at commas, steady downward cadence and pause at periods, rising curious intonation on questions (?), lively emphasis on exclamations (!), and a clear pause at paragraph endings.'
                    }
                  ]
                }
              ]
            }
          ],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice: params.voice }] }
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
      if (!isTtsFallbackRetryable(err)) {
        throw err;
      }
    }
  }

  if (isTtsFallbackRetryable(lastErr)) {
    try {
      return await postGenerateContentTts({
        apiKey,
        text: params.text,
        voice: params.voice,
        signal: params.signal
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
      if (err instanceof GeminiApiError && err.code === 'INVALID_API_KEY') {
        throw err;
      }
      if (err instanceof GeminiApiError && err.detail) {
        lastErr = err;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new GeminiApiError('REQUEST_FAILED');
}

const FOLDER_PLACEHOLDER_KEYS = new Set([
  'none',
  'null',
  'n/a',
  'n a',
  'na',
  'sem pasta',
  'nenhuma',
  'no folder',
  'unknown',
  'desconhecido'
]);

function normalizeFolderKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeFolderSuggestion(
  raw: string,
  existingFolders: readonly string[]
): string | null {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^```[a-z]*\s*/i, '').replace(/```$/i, '').trim())
    .filter(Boolean);
  if (lines.length === 0) return null;

  let clean = lines[0]
    .replace(/^[\-*•\d.)]+\s+/, '')
    .replace(/^(?:pasta|folder|categoria|category|nicho|niche)\s*[:\-–—]\s*/i, '')
    .replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '')
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[.,;:!?]+$/g, '')
    .trim();

  if (clean.length > 36) {
    clean = clean.slice(0, 36).trim();
  }
  if (clean.length < 2) return null;

  const key = normalizeFolderKey(clean);
  if (!key || FOLDER_PLACEHOLDER_KEYS.has(key)) return null;

  for (const existing of existingFolders) {
    if (normalizeFolderKey(existing) === key) {
      return existing;
    }
  }

  return clean;
}

export async function suggestBookFolderWithGemini(params: {
  apiKey: string;
  title: string;
  format: string;
  subtitle?: string;
  excerpt?: string;
  isNfe?: boolean;
  existingFolders: readonly string[];
  locale: 'pt-BR' | 'en';
  signal?: AbortSignal;
}): Promise<string | null> {
  const targetLang = params.locale === 'en' ? 'English' : 'Brazilian Portuguese';
  const examples =
    params.locale === 'en'
      ? 'Religion, Copywriting, Digital Marketing, Self-Help, Health, Finance, Literature, Technology, Quotes, Invoices, Business, Study'
      : 'Religiosidade, Copywriting, Marketing Digital, Autoajuda, Saúde, Finanças, Literatura, Tecnologia, Orçamentos, Notas Fiscais, Negócios, Estudos';

  const systemInstruction = [
    `Classify a book or document into ONE broad, clean library folder name (1 to 3 words, Title Case) in ${targetLang}.`,
    'Rule 1: If ANY folder in "Existing folders" fits the document topic or niche (including close synonyms, e.g., Bible -> Religiosidade if Religiosidade exists), return that EXACT existing folder name verbatim.',
    `Rule 2: Otherwise create ONE clean broad category name (examples: ${examples}).`,
    'Rule 3: Output ONLY the folder name — no explanation, no quotes, no punctuation.'
  ].join('\n');

  const formatLabel = params.isNfe ? `${params.format.toUpperCase()} (NF-e)` : params.format.toUpperCase();
  const existingList =
    params.existingFolders.length > 0 ? params.existingFolders.join(', ') : '(none)';
  const parts = [`Title: ${params.title.trim()}`, `Format: ${formatLabel}`];
  if (params.subtitle?.trim()) {
    parts.push(`Subtitle: ${params.subtitle.trim().slice(0, 100)}`);
  }
  if (params.excerpt?.trim()) {
    parts.push(`Excerpt: ${params.excerpt.trim().slice(0, 180)}`);
  }
  parts.push(`Existing folders: ${existingList}`);

  const result = await geminiChat({
    apiKey: params.apiKey,
    systemInstruction,
    userMessage: parts.join('\n'),
    signal: params.signal
  });

  return sanitizeFolderSuggestion(result.text, params.existingFolders);
}
