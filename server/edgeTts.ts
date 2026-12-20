import { isSameOriginRequest, jsonResponse, methodNotAllowed } from './security';

const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const EDGE_ORIGIN = 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold';
const EDGE_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0';
const BING_WSS_HTTPS_URL =
  'https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1';
const MSEDGE_WSS_HTTPS_URL =
  'https://api.msedgeservices.com/tts/cognitiveservices/websocket/v1';
const EDGE_COPYRIGHT = 'Copyright (C) Microsoft Corporation. All rights reserved.';

const SWAP_FIRST_WORD = {
  swappedWord: 0xef0569fb,
  swappedSum: 0x76f50f34,
  swappedProduct: 0xc3efea97
};
const SWAP_SECOND_WORD = {
  swappedWord: 0xc31713db,
  swappedSum: 0x1881ce3c,
  swappedProduct: 0x35bd1ec9
};
const MIX_FIRST_WORD = [0xcf98b111, 0x87085b9f, 0x12ceb96d, 0x257e1d83];
const MIX_SECOND_WORD = [0xa27416f5, 0xd38396ff, 0x7c932b89, 0xbfa49f69];

export const ALLOWED_EDGE_VOICES: ReadonlySet<string> = new Set([
  'pt-BR-FranciscaNeural',
  'pt-BR-AntonioNeural',
  'pt-BR-ThalitaMultilingualNeural',
  'en-US-AvaMultilingualNeural',
  'en-US-BrianMultilingualNeural',
  'es-MX-DaliaNeural',
  'es-ES-ElviraNeural',
  'fr-FR-DeniseNeural',
  'de-DE-KatjaNeural',
  'it-IT-ElsaNeural'
]);

const DEFAULT_EDGE_VOICE = 'pt-BR-FranciscaNeural';
const AUDIO_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';
const AUDIO_DELIM_BYTES = new TextEncoder().encode('Path:audio\r\n');
let clockOffsetMs = 0;

interface CfWebSocket {
  accept(): void;
  send(data: string | ArrayBuffer | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: string, listener: (event: unknown) => void): void;
}

interface TtsRequestBody {
  text?: unknown;
  voice?: unknown;
}

function toUpperHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function swapHalves(value: number): number {
  return ((value << 16) | (value >>> 16)) >>> 0;
}

function swapTerm(
  word: number,
  key: number,
  multipliers: { swappedWord: number; swappedSum: number; swappedProduct: number }
): number {
  const sum = Math.imul(word, key) + Math.imul(swapHalves(word), multipliers.swappedWord);
  const product = Math.imul(swapHalves(sum), multipliers.swappedSum) >>> 0;
  return (Math.imul(swapHalves(product), multipliers.swappedProduct) + product) >>> 0;
}

function swapAndMultiply(value: number, multipliers: readonly number[]): number {
  for (const multiplier of multipliers) {
    value = Math.imul(swapHalves(value), multiplier) >>> 0;
  }
  return value;
}

function cs64(message: Uint8Array, digest: Uint8Array): Uint8Array {
  const digestView = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  const firstKey = (digestView.getUint32(0, true) | 1) >>> 0;
  const secondKey = (digestView.getUint32(4, true) | 1) >>> 0;

  const padded = new Uint8Array(Math.ceil(message.length / 8) * 8);
  padded.set(message);
  const words = new DataView(padded.buffer);

  let swapSum = 0;
  let lastSwap = 0;
  let mix = 0;
  let mixSum = 0;

  for (let offset = 0; offset < padded.length; offset += 8) {
    const firstWord = words.getUint32(offset, true);
    const secondWord = words.getUint32(offset + 4, true);
    const firstSwap = swapTerm(firstWord, firstKey, SWAP_FIRST_WORD);
    lastSwap = swapTerm(secondWord, secondKey, SWAP_SECOND_WORD);
    swapSum = (swapSum + firstSwap + lastSwap) >>> 0;
    mix = swapAndMultiply(Math.imul(mix + firstWord, firstKey), MIX_FIRST_WORD);
    mixSum = (mixSum + mix) >>> 0;
    mix = swapAndMultiply(Math.imul(mix + secondWord, secondKey), MIX_SECOND_WORD);
    mixSum = (mixSum + mix) >>> 0;
  }

  const checksum = new Uint8Array(8);
  const checksumView = new DataView(checksum.buffer);
  checksumView.setUint32(0, lastSwap ^ mix, true);
  checksumView.setUint32(4, swapSum ^ mixSum, true);
  return checksum;
}

export async function hashSecMsGecV2(ticksAndToken: string): Promise<string> {
  const message = new TextEncoder().encode(EDGE_COPYRIGHT + ticksAndToken);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', message));
  return `${toUpperHex(cs64(message, digest))}-${toUpperHex(digest)}`;
}

export async function generateSecMsGecV1(ticksAndToken: string): Promise<string> {
  const message = new TextEncoder().encode(ticksAndToken);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', message));
  return toUpperHex(digest);
}

function getWindowsTicksAndToken(offsetMs: number): string {
  const ticks = Math.floor((Date.now() + offsetMs) / 1000) + 11644473600;
  const rounded = ticks - (ticks % 300);
  const windowsTicks = rounded * 10000000;
  return `${windowsTicks}${TRUSTED_CLIENT_TOKEN}`;
}

function randomHexId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sanitizeTextForSpeech(raw: string): string {
  if (!raw) return '';
  const text = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00AD\u200B-\u200F\uFEFF\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`+/g, '')
    .replace(/[*∗✱✻]+/g, '')
    .replace(/\[\s*\d+(?:\s*[-–—,]\s*\d+)*\s*\]/g, ' ')
    .replace(/[\[\]{}<>«»‹›]/g, ' ')
    .replace(
      /([^\n.!?;:,])\n+\s*(?:-(?!\d)|[–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧])[-–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧]*\s*/g,
      '$1. '
    )
    .replace(
      /(?:^|\n)\s*(?:-(?!\d)|[–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧])[-–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧]*\s*/g,
      ' '
    )
    .replace(/_+/g, ' ')
    .replace(/={2,}/g, ' ')
    .replace(/(?:^|\s)[-–—―=~^#|\\]{2,}(?=\s|$)/g, ' ')
    .replace(/(\d)\s*[–—―]\s*(\d)/g, '$1-$2')
    .replace(/\s+[-–—―]+\s+/g, ', ')
    .replace(/([\p{L}])\s*[–—―]+\s*([\p{L}])/gu, '$1, $2')
    .replace(/([\p{L}])-{2,}([\p{L}])/gu, '$1, $2')
    .replace(/(^|\s)-+(?!\d)/g, '$1')
    .replace(/([^\s])-+(?=\s|$)/g, '$1')
    .replace(/[–—―]+/g, ', ')
    .replace(/(?:\u2026+|\.(?:\s*\.){1,})(?=\s*$)/g, '.')
    .replace(/(?:\u2026+|\.(?:\s*\.){1,})/g, ', ')
    // Speak only the numeric value for dollar prefixes (US$, U$, U$S, USD, bare $) without touching "R$" or words like "us 5"
    .replace(/(?<![\p{L}\p{N}])(?:US\s*\$|U\s*\$\s*S?|USD\s*\$?|\$)\s*(?=\d)/giu, '')
    .replace(/[•·▪▫◦▸▹►◄▲▼●○■□◆◇★☆✦✧✓✔✕✖✗✘→←↑↓↔⇒⇐⇑⇓#~^|§†‡¶\\]+/g, ' ')
    .replace(/(?<!\d)\/+(?!\d)/g, ' ')
    .replace(/([?!,;:])\1+/g, '$1')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/([.!?;:])\s*,+/g, '$1 ')
    .replace(/,+\s*([.!?;:])/g, '$1')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^(?:[,\s;:–—]|-(?!\d))+/, '')
    .trim();

  if (!/[\p{L}\p{N}]/u.test(text)) {
    return '';
  }
  return text;
}

function escapeXmlForSsml(input: string): string {
  return input
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function findBytes(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function extractAudioChunk(bytes: Uint8Array): Uint8Array | null {
  if (bytes.byteLength < 2) return null;
  const headerLen = (bytes[0] << 8) | bytes[1];
  if (headerLen > 0 && 2 + headerLen <= bytes.byteLength) {
    const header = new TextDecoder().decode(bytes.subarray(2, 2 + headerLen));
    if (header.includes('Path:audio')) {
      return bytes.subarray(2 + headerLen);
    }
    return null;
  }
  const delimIdx = findBytes(bytes, AUDIO_DELIM_BYTES);
  if (delimIdx !== -1) {
    return bytes.subarray(delimIdx + AUDIO_DELIM_BYTES.length);
  }
  return null;
}

function getVoiceLocale(voice: string): string {
  const m = voice.match(/\b([a-z]{2,}-[A-Z]{2})\b/);
  return m ? m[1] : 'pt-BR';
}

async function openCfWebSocket(url: string): Promise<{ ws: CfWebSocket; status: number; date: string | null }> {
  const resp = await fetch(url, {
    headers: {
      Upgrade: 'websocket',
      Origin: EDGE_ORIGIN,
      'User-Agent': EDGE_UA
    }
  });
  const ws = (resp as Response & { webSocket?: CfWebSocket }).webSocket;
  if (!ws) {
    throw Object.assign(new Error(`Edge WS upgrade failed: HTTP ${resp.status}`), {
      statusCode: resp.status,
      serverDate: resp.headers.get('date')
    });
  }
  return { ws, status: resp.status, date: resp.headers.get('date') };
}

async function synthesizeOverWebSocketUrl(url: string, text: string, voice: string): Promise<Uint8Array> {
  const { ws } = await openCfWebSocket(url);
  ws.accept();

  const connId = randomHexId();
  const ts = new Date().toUTCString();
  const locale = getVoiceLocale(voice);
  const safeText = escapeXmlForSsml(text);

  const configMsg =
    `X-Timestamp:${ts}\r\n` +
    `Content-Type:application/json; charset=utf-8\r\n` +
    `Path:speech.config\r\n\r\n` +
    JSON.stringify({
      context: {
        synthesis: {
          audio: {
            metadataoptions: {
              sentenceBoundaryEnabled: 'false',
              wordBoundaryEnabled: 'false'
            },
            outputFormat: AUDIO_FORMAT
          }
        }
      }
    });

  const ssmlMsg =
    `X-RequestId:${connId}\r\n` +
    `Content-Type:application/ssml+xml\r\n` +
    `X-Timestamp:${ts}\r\n` +
    `Path:ssml\r\n\r\n` +
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="${locale}">` +
    `<voice name="${voice}">` +
    `<prosody pitch="-2Hz" rate="-6%" volume="+0%">${safeText}</prosody>` +
    `</voice></speak>`;

  return new Promise<Uint8Array>((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let settled = false;
    let turnEnded = false;

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close(1000, 'done');
      } catch {
        // ignore close errors
      }
      if (err) {
        reject(err);
      } else {
        resolve(concatUint8Arrays(chunks));
      }
    };

    const timer = setTimeout(() => {
      finish(new Error('Edge TTS synthesis timed out'));
    }, 12_000);

    ws.addEventListener('message', (rawEv) => {
      if (settled) return;
      const ev = rawEv as { data?: unknown };
      const data = ev?.data;
      if (typeof data === 'string') {
        if (data.includes('Path:turn.end')) {
          turnEnded = true;
          finish();
        }
        return;
      }
      if (data instanceof ArrayBuffer) {
        const audio = extractAudioChunk(new Uint8Array(data));
        if (audio && audio.byteLength > 0) {
          chunks.push(new Uint8Array(audio));
        }
      } else if (ArrayBuffer.isView(data)) {
        const view = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        const audio = extractAudioChunk(view);
        if (audio && audio.byteLength > 0) {
          chunks.push(new Uint8Array(audio));
        }
      }
    });

    ws.addEventListener('error', () => {
      finish(new Error('Edge TTS WebSocket error'));
    });

    ws.addEventListener('close', () => {
      if (turnEnded || chunks.length > 0) {
        finish();
      } else {
        finish(new Error('Edge TTS WebSocket closed before audio'));
      }
    });

    try {
      ws.send(configMsg);
      ws.send(ssmlMsg);
    } catch (err) {
      finish(err instanceof Error ? err : new Error('Edge TTS send failed'));
    }
  });
}

async function synthesizeWithEdgeWebSocket(text: string, voice: string): Promise<Uint8Array> {
  const tryPrimary = async (allowClockRetry: boolean): Promise<Uint8Array> => {
    const connId = randomHexId();
    const secMsGecV2 = await hashSecMsGecV2(getWindowsTicksAndToken(clockOffsetMs));
    const url =
      `${BING_WSS_HTTPS_URL}?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}` +
      `&Sec-MS-GEC=${secMsGecV2}&Sec-MS-GEC-Version=2-143.0.3650.96&ConnectionId=${connId}`;
    try {
      return await synthesizeOverWebSocketUrl(url, text, voice);
    } catch (err) {
      const e = err as { statusCode?: number; serverDate?: string | null };
      if (allowClockRetry && e.statusCode === 403 && e.serverDate) {
        const parsed = Date.parse(e.serverDate);
        if (Number.isFinite(parsed)) {
          clockOffsetMs = parsed - Date.now();
          return tryPrimary(false);
        }
      }
      throw err;
    }
  };

  let primaryErr: unknown = null;
  try {
    return await tryPrimary(true);
  } catch (err) {
    primaryErr = err;
  }

  // Fallback to api.msedgeservices.com with v1 Sec-MS-GEC token
  const connId = randomHexId();
  const secMsGecV1 = await generateSecMsGecV1(getWindowsTicksAndToken(clockOffsetMs));
  const fallbackUrl =
    `${MSEDGE_WSS_HTTPS_URL}?Ocp-Apim-Subscription-Key=${TRUSTED_CLIENT_TOKEN}` +
    `&Sec-MS-GEC=${secMsGecV1}&Sec-MS-GEC-Version=1-130.0.2849.68&ConnectionId=${connId}`;
  try {
    return await synthesizeOverWebSocketUrl(fallbackUrl, text, voice);
  } catch (fallbackErr) {
    const pMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    const fMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
    throw new Error(`${pMsg} | fallback: ${fMsg}`);
  }
}

export async function handleTts(
  request: Request,
  synthesizeOverride?: (text: string, voice: string) => Promise<Uint8Array>
): Promise<Response> {
  if (request.method !== 'POST') {
    return methodNotAllowed(['POST']);
  }

  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'FORBIDDEN_ORIGIN' }, 403);
  }

  let body: TtsRequestBody;
  try {
    body = (await request.json()) as TtsRequestBody;
  } catch {
    return jsonResponse({ error: 'INVALID_JSON' }, 400);
  }

  const rawText = typeof body.text === 'string' ? body.text.slice(0, 2200) : '';
  if (!rawText.trim()) {
    return jsonResponse({ error: 'MISSING_TEXT' }, 400);
  }

  const text = sanitizeTextForSpeech(rawText).slice(0, 1400);
  if (!text || !/[\p{L}\p{N}]/u.test(text)) {
    return jsonResponse({ error: 'EMPTY_AUDIO' }, 400);
  }

  const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : '';
  const effectiveVoice = ALLOWED_EDGE_VOICES.has(requestedVoice)
    ? requestedVoice
    : DEFAULT_EDGE_VOICE;

  const synthesize = synthesizeOverride ?? synthesizeWithEdgeWebSocket;

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const audioBytes = await synthesize(text, effectiveVoice);
      if (audioBytes.byteLength >= 64) {
        const bodyCopy = new Uint8Array(audioBytes.byteLength);
        bodyCopy.set(audioBytes);
        return new Response(bodyCopy.buffer, {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'X-Tts-Provider': 'edge',
            'X-Tts-Voice': effectiveVoice
          }
        });
      }
      lastErr = new Error('EMPTY_AUDIO');
    } catch (err) {
      lastErr = err;
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 180));
    }
  }

  const isEmpty = lastErr instanceof Error && lastErr.message === 'EMPTY_AUDIO';
  const detail =
    !isEmpty && lastErr instanceof Error && lastErr.message
      ? lastErr.message.replace(/\s+/g, ' ').trim().slice(0, 160)
      : '';
  const payload: Record<string, string> = {
    error: isEmpty ? 'EMPTY_AUDIO' : 'EDGE_TTS_FAILED'
  };
  if (detail) {
    payload.detail = detail;
  }
  return jsonResponse(payload, 502);
}
