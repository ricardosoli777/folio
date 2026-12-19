import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

interface TtsRequestBody {
  text?: unknown;
  voice?: unknown;
}

const ALLOWED_EDGE_VOICES = new Set<string>([
  'pt-BR-FranciscaNeural',
  'pt-BR-AntonioNeural',
  'pt-BR-ThalitaMultilingualNeural',
  'en-US-AndrewMultilingualNeural',
  'en-US-AvaMultilingualNeural',
  'en-US-BrianMultilingualNeural'
]);

function jsonResponse(body: Record<string, string>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function sanitizeTextForSpeech(raw: string): string {
  if (!raw) return '';
  const text = raw
    .replace(/\r\n?/g, '\n')
    // Remove soft hyphens and zero-width / invisible characters (common in PDFs)
    .replace(/[\u00AD\u200B-\u200F\uFEFF\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    // Unwrap Markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove inline/fenced code backticks and asterisks (Markdown bold/italic/dividers)
    .replace(/`+/g, '')
    .replace(/[*∗✱✻]+/g, '')
    // Remove numeric footnote brackets like [1], [12-14], [1, 2]
    .replace(/\[\s*\d+(?:\s*[-–—,]\s*\d+)*\s*\]/g, ' ')
    // Remove stray square/curly/angle brackets and guillemets
    .replace(/[\[\]{}<>«»‹›]/g, ' ')
    // Turn newline bullet/dialogue markers into clean sentence pauses (preserve negative numbers like -5°C)
    .replace(
      /([^\n.!?;:,])\n+\s*(?:-(?!\d)|[–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧])[-–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧]*\s*/g,
      '$1. '
    )
    .replace(
      /(?:^|\n)\s*(?:-(?!\d)|[–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧])[-–—―•·▪▫◦▸▹►●○■□◆◇★☆✦✧]*\s*/g,
      ' '
    )
    // Remove underscores and decorative divider runs (---, ===, ~~~, ###, etc.)
    .replace(/_+/g, ' ')
    .replace(/={2,}/g, ' ')
    .replace(/(?:^|\s)[-–—―=~^#|\\]{2,}(?=\s|$)/g, ' ')
    // Convert spaced dashes/em-dashes and glued em-dashes/double-hyphens into natural pauses
    .replace(/(\d)\s*[–—―]\s*(\d)/g, '$1-$2')
    .replace(/\s+[-–—―]+\s+/g, ', ')
    .replace(/([\p{L}])\s*[–—―]+\s*([\p{L}])/gu, '$1, $2')
    .replace(/([\p{L}])-{2,}([\p{L}])/gu, '$1, $2')
    // Remove stray leading/trailing hyphens (preserving negative numbers like -5 and intra-word hyphens like bem-estar)
    .replace(/(^|\s)-+(?!\d)/g, '$1')
    .replace(/([^\s])-+(?=\s|$)/g, '$1')
    .replace(/[–—―]+/g, ', ')
    // Replace repeated dots, spaced dot leaders (TOC "......"), and ellipses:
    // at end of text -> single period; elsewhere -> natural comma pause (single dots in decimals/emails stay intact)
    .replace(/(?:\u2026+|\.(?:\s*\.){1,})(?=\s*$)/g, '.')
    .replace(/(?:\u2026+|\.(?:\s*\.){1,})/g, ', ')
    // Strip remaining bullets, arrows, markdown hashes/tildes/carets/pipes/section symbols
    // Explicitly PRESERVES @ (emails), © (copyright), $, €, £, %, °, +, =, (), and normal punctuation
    .replace(/[•·▪▫◦▸▹►◄▲▼●○■□◆◇★☆✦✧✓✔✕✖✗✘→←↑↓↔⇒⇐⇑⇓#~^|§†‡¶\\]+/g, ' ')
    // Strip slashes NOT separating digits (keeps dates like 19/12/2026 intact, removes "sim/não" slash readout)
    .replace(/(?<!\d)\/+(?!\d)/g, ' ')
    // Collapse repeated punctuation (!!!, ???, ,,, etc.)
    .replace(/([?!,;:])\1+/g, '$1')
    // Clean punctuation spacing and collisions created by replacements
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/([.!?;:])\s*,+/g, '$1 ')
    .replace(/,+\s*([.!?;:])/g, '$1')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^(?:[,\s;:–—]|-(?!\d))+/, '')
    .trim();

  // If only lone punctuation remains (no letters or digits), return empty string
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

async function synthesizeWithEdgeTts(text: string, voice: string): Promise<Uint8Array> {
  const safeText = escapeXmlForSsml(text);
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 5500,
    synthesisTimeoutMs: 12000
  });

  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(safeText);
    const chunks: Uint8Array[] = [];
    for await (const chunk of audioStream) {
      if (chunk instanceof Uint8Array) {
        chunks.push(chunk);
      } else if (typeof chunk === 'string') {
        chunks.push(new TextEncoder().encode(chunk));
      } else {
        chunks.push(new Uint8Array(chunk as ArrayBufferLike));
      }
    }
    return concatUint8Arrays(chunks);
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

export async function GET(): Promise<Response> {
  return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);
}

export async function POST(request: Request): Promise<Response> {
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

  const requestedEdgeVoice = ALLOWED_EDGE_VOICES.has(requestedVoice)
    ? requestedVoice
    : 'pt-BR-FranciscaNeural';
  const effectiveVoice =
    requestedEdgeVoice === 'en-US-AndrewMultilingualNeural'
      ? 'en-US-BrianMultilingualNeural'
      : requestedEdgeVoice;

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const audioBytes = await synthesizeWithEdgeTts(text, effectiveVoice);
      if (audioBytes.byteLength >= 64) {
        const bodyCopy = new Uint8Array(audioBytes.byteLength);
        bodyCopy.set(audioBytes);
        return new Response(bodyCopy.buffer, {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Cache-Control': 'no-store',
            'X-Tts-Provider': 'edge',
            'X-Tts-Voice': effectiveVoice
          }
        });
      }
      lastErr = new Error('EMPTY_AUDIO');
    } catch (err) {
      lastErr = err;
    }
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, attempt === 0 ? 200 : 450));
    }
  }

  return jsonResponse(
    { error: lastErr instanceof Error && lastErr.message === 'EMPTY_AUDIO' ? 'EMPTY_AUDIO' : 'EDGE_TTS_FAILED' },
    502
  );
}
