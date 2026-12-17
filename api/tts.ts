import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

interface TtsRequestBody {
  text?: unknown;
  provider?: unknown;
  voice?: unknown;
  userApiKey?: unknown;
}

const ALLOWED_EDGE_VOICES = new Set<string>([
  'pt-BR-FranciscaNeural',
  'pt-BR-AntonioNeural',
  'pt-BR-ThalitaMultilingualNeural',
  'en-US-AndrewMultilingualNeural',
  'en-US-AvaMultilingualNeural',
  'en-US-BrianMultilingualNeural'
]);

const EDGE_VOICE_FALLBACKS: Record<string, string[]> = {
  'pt-BR-FranciscaNeural': ['pt-BR-ThalitaMultilingualNeural', 'pt-BR-AntonioNeural'],
  'pt-BR-AntonioNeural': ['pt-BR-FranciscaNeural', 'pt-BR-ThalitaMultilingualNeural'],
  'pt-BR-ThalitaMultilingualNeural': ['pt-BR-FranciscaNeural', 'pt-BR-AntonioNeural'],
  'en-US-AndrewMultilingualNeural': ['en-US-BrianMultilingualNeural', 'en-US-AvaMultilingualNeural'],
  'en-US-AvaMultilingualNeural': ['en-US-BrianMultilingualNeural'],
  'en-US-BrianMultilingualNeural': ['en-US-AvaMultilingualNeural']
};

const ALLOWED_OPENAI_VOICES = new Set<string>([
  'coral',
  'nova',
  'onyx',
  'sage',
  'alloy',
  'echo',
  'shimmer'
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

async function callOpenAiSpeech(
  apiKey: string,
  model: 'gpt-4o-mini-tts' | 'tts-1',
  voice: string,
  text: string
): Promise<Response> {
  const payload: Record<string, unknown> = {
    model,
    voice,
    input: text,
    response_format: 'mp3'
  };

  if (model === 'gpt-4o-mini-tts') {
    payload.instructions =
      'Read smoothly and naturally like an attentive human audiobook narrator with clear pronunciation and natural pauses.';
  }

  return fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(payload)
  });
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

  const text =
    typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim().slice(0, 1400) : '';
  if (!text) {
    return jsonResponse({ error: 'MISSING_TEXT' }, 400);
  }

  const provider = body.provider === 'openai' ? 'openai' : 'edge';
  const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : '';

  if (provider === 'openai') {
    const runtimeEnv = (
      globalThis as { process?: { env?: Record<string, string | undefined> } }
    ).process?.env;
    const serverKey = runtimeEnv?.OPENAI_API_KEY?.trim() || '';
    const userKey = typeof body.userApiKey === 'string' ? body.userApiKey.trim() : '';
    const apiKey = userKey || serverKey;

    if (!apiKey) {
      return jsonResponse({ error: 'MISSING_API_KEY' }, 400);
    }

    const voice = ALLOWED_OPENAI_VOICES.has(requestedVoice) ? requestedVoice : 'coral';

    try {
      let res = await callOpenAiSpeech(apiKey, 'gpt-4o-mini-tts', voice, text);

      if (res.status === 401 || res.status === 403) {
        return jsonResponse({ error: 'INVALID_API_KEY' }, 401);
      }

      if (res.status === 400 || res.status === 404) {
        res = await callOpenAiSpeech(apiKey, 'tts-1', voice, text);
        if (res.status === 401 || res.status === 403) {
          return jsonResponse({ error: 'INVALID_API_KEY' }, 401);
        }
      }

      if (!res.ok) {
        return jsonResponse({ error: 'OPENAI_TTS_FAILED' }, 502);
      }

      const ab = await res.arrayBuffer();
      if (ab.byteLength < 64) {
        return jsonResponse({ error: 'EMPTY_AUDIO' }, 502);
      }

      return new Response(ab, {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'no-store',
          'X-Tts-Provider': 'openai'
        }
      });
    } catch {
      return jsonResponse({ error: 'OPENAI_TTS_FAILED' }, 502);
    }
  }

  const edgeVoice = ALLOWED_EDGE_VOICES.has(requestedVoice)
    ? requestedVoice
    : 'pt-BR-FranciscaNeural';

  const fallbacks = EDGE_VOICE_FALLBACKS[edgeVoice] ?? [];
  const candidateVoices =
    edgeVoice === 'en-US-AndrewMultilingualNeural'
      ? ['en-US-BrianMultilingualNeural', 'en-US-AvaMultilingualNeural', 'en-US-AndrewMultilingualNeural']
      : Array.from(new Set([edgeVoice, ...fallbacks]));
  const attemptVoices =
    candidateVoices.length >= 3
      ? candidateVoices.slice(0, 3)
      : [edgeVoice, ...candidateVoices].slice(0, 3);

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < attemptVoices.length; attempt++) {
    const candidateVoice = attemptVoices[attempt];
    try {
      const audioBytes = await synthesizeWithEdgeTts(text, candidateVoice);
      if (audioBytes.byteLength >= 64) {
        const bodyCopy = new Uint8Array(audioBytes.byteLength);
        bodyCopy.set(audioBytes);
        return new Response(bodyCopy.buffer, {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Cache-Control': 'no-store',
            'X-Tts-Provider': 'edge',
            'X-Tts-Voice': candidateVoice
          }
        });
      }
      lastErr = new Error('EMPTY_AUDIO');
    } catch (err) {
      lastErr = err;
    }
    if (attempt < attemptVoices.length - 1) {
      await new Promise((r) => setTimeout(r, attempt === 0 ? 200 : 450));
    }
  }

  return jsonResponse(
    { error: lastErr instanceof Error && lastErr.message === 'EMPTY_AUDIO' ? 'EMPTY_AUDIO' : 'EDGE_TTS_FAILED' },
    502
  );
}
