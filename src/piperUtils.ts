/**
 * Default neural VITS tuning for Piper TTS models at 1.0x app speed.
 * Piper models default to length_scale = 1.0 which speaks faster than natural
 * audiobook narration. Adjusting length_scale, noise_scale, and noise_w inside
 * Piper's neural model yields calmer, smoother cadence with zero pitch artifacts.
 */
export const PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER = 1.24;
export const PIPER_DEFAULT_NOISE_SCALE_MULTIPLIER = 0.85;
export const PIPER_DEFAULT_NOISE_W_MULTIPLIER = 0.85;

export function computePiperLengthScale(
  baseLengthScale: number | undefined,
  multiplier = PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER
): number {
  const safeBase =
    typeof baseLengthScale === 'number' && Number.isFinite(baseLengthScale) && baseLengthScale > 0
      ? baseLengthScale
      : 1.0;
  const safeMultiplier =
    typeof multiplier === 'number' && Number.isFinite(multiplier) && multiplier > 0
      ? multiplier
      : PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER;
  return Math.max(0.5, Math.min(2.5, safeBase * safeMultiplier));
}

export function computePiperNoiseScale(
  baseNoiseScale: number | undefined,
  multiplier = PIPER_DEFAULT_NOISE_SCALE_MULTIPLIER
): number {
  const safeBase =
    typeof baseNoiseScale === 'number' && Number.isFinite(baseNoiseScale) && baseNoiseScale > 0
      ? baseNoiseScale
      : 0.667;
  const safeMultiplier =
    typeof multiplier === 'number' && Number.isFinite(multiplier) && multiplier > 0
      ? multiplier
      : PIPER_DEFAULT_NOISE_SCALE_MULTIPLIER;
  return Math.max(0.15, Math.min(1.0, safeBase * safeMultiplier));
}

export function computePiperNoiseW(
  baseNoiseW: number | undefined,
  multiplier = PIPER_DEFAULT_NOISE_W_MULTIPLIER
): number {
  const safeBase =
    typeof baseNoiseW === 'number' && Number.isFinite(baseNoiseW) && baseNoiseW > 0
      ? baseNoiseW
      : 0.8;
  const safeMultiplier =
    typeof multiplier === 'number' && Number.isFinite(multiplier) && multiplier > 0
      ? multiplier
      : PIPER_DEFAULT_NOISE_W_MULTIPLIER;
  return Math.max(0.15, Math.min(1.0, safeBase * safeMultiplier));
}

export interface PiperSentenceSegment {
  text: string;
  pauseMsAfter: number;
}

/**
 * Splits a chunk into individual sentences while preserving terminal punctuation
 * ('.', '?', '!', '…', ';') so eSpeak-NG applies proper final intonation per sentence,
 * and computes explicit natural silence pauses after each sentence and paragraph end.
 */
export function splitPiperSentences(text: string, isParagraphEnd = true): PiperSentenceSegment[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const rawMatches = trimmed.match(/[^.!?…;]+(?:[.!?…;]+["'”’)\]]*|\s*$)/g) ?? [trimmed];
  const cleanPieces = rawMatches
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && /[\p{L}\p{N}]/u.test(part));

  if (cleanPieces.length === 0) return [];

  return cleanPieces.map((piece, idx) => {
    const isLast = idx === cleanPieces.length - 1;
    const strippedClosing = piece.replace(/["'”’)\]\s]+$/g, '');
    let pauseMsAfter: number;

    if (strippedClosing.endsWith('?')) {
      pauseMsAfter = isLast && isParagraphEnd ? 640 : 460;
    } else if (strippedClosing.endsWith('!')) {
      pauseMsAfter = isLast && isParagraphEnd ? 600 : 420;
    } else if (strippedClosing.endsWith('.') || strippedClosing.endsWith('…')) {
      pauseMsAfter = isLast && isParagraphEnd ? 580 : 380;
    } else if (strippedClosing.endsWith(';') || strippedClosing.endsWith(':')) {
      pauseMsAfter = 220;
    } else {
      pauseMsAfter = isLast && isParagraphEnd ? 480 : 140;
    }

    return { text: piece, pauseMsAfter };
  });
}

/**
 * Concatenates PCM Float32 sentence segments with a gentle 8 ms edge fade-in/out
 * (preventing clicks) and explicit zero-amplitude silence pauses between sentences.
 */
export function concatAudioSegmentsWithPauses(
  segments: ReadonlyArray<{ samples: Float32Array; pauseMsAfter: number }>,
  sampleRate: number
): Float32Array {
  if (segments.length === 0) return new Float32Array(0);

  const safeRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 22050;
  const maxFade = Math.round(safeRate * 0.008);

  let totalLength = 0;
  const pauseCounts: number[] = [];
  for (const seg of segments) {
    const pauseCount = Math.max(0, Math.round((seg.pauseMsAfter / 1000) * safeRate));
    pauseCounts.push(pauseCount);
    totalLength += seg.samples.length + pauseCount;
  }

  const out = new Float32Array(totalLength);
  let cursor = 0;
  for (let i = 0; i < segments.length; i++) {
    const samples = segments[i].samples;
    const len = samples.length;
    const fade = Math.min(maxFade, Math.floor(len / 4));

    for (let j = 0; j < len; j++) {
      let gain = 1;
      if (fade > 0) {
        if (j < fade) {
          gain = j / fade;
        } else if (j >= len - fade) {
          gain = (len - 1 - j) / fade;
        }
      }
      out[cursor + j] = samples[j] * gain;
    }

    cursor += len + pauseCounts[i];
  }

  return out;
}

export function encodeFloat32PcmToWavArrayBuffer(
  samples: Float32Array,
  sampleRate: number
): ArrayBuffer {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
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
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = samples[i];
    const clamped = s >= 1 ? 1 : s <= -1 ? -1 : s;
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  return buffer;
}

export function encodeFloat32PcmToWavBlob(samples: Float32Array, sampleRate: number): Blob {
  return new Blob([encodeFloat32PcmToWavArrayBuffer(samples, sampleRate)], { type: 'audio/wav' });
}

export function mapIpaToPiperIds(ipa: string, phonemeIdMap: Record<string, number[]>): number[] {
  const normalized = ipa.normalize('NFD');
  const pad = phonemeIdMap['_'] ?? [0];
  const bos = phonemeIdMap['^'] ?? [1];
  const eos = phonemeIdMap['$'] ?? [2];
  const ids: number[] = [...bos, ...pad];
  for (const ch of normalized) {
    const mapped = phonemeIdMap[ch];
    if (Array.isArray(mapped)) {
      ids.push(...mapped, ...pad);
    }
  }
  ids.push(...eos);
  return ids;
}
