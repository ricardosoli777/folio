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

export type PiperProsodyKind = 'statement' | 'question' | 'exclamation' | 'comma' | 'clause';

export interface PiperSentenceSegment {
  text: string;
  pauseMsAfter: number;
  kind: PiperProsodyKind;
}

/**
 * Per-punctuation expressive VITS modulation multipliers.
 * Applied on top of each voice's base calm tuning to differentiate questions,
 * exclamations, statements, commas, and clause breaks naturally.
 */
export function getPiperProsodyMultipliers(kind: PiperProsodyKind): {
  length: number;
  noise: number;
  noiseW: number;
} {
  switch (kind) {
    case 'question':
      return { length: 1.04, noise: 1.15, noiseW: 1.12 };
    case 'exclamation':
      return { length: 0.96, noise: 1.18, noiseW: 1.15 };
    case 'comma':
      return { length: 1.0, noise: 0.92, noiseW: 0.92 };
    case 'clause':
      return { length: 1.0, noise: 0.94, noiseW: 0.94 };
    default:
      return { length: 1.0, noise: 0.95, noiseW: 0.95 };
  }
}

function splitLongClauseCommas(sentence: string): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < sentence.length; i++) {
    if (sentence[i] !== ',') continue;
    // Skip decimal commas like 19,90 or 3,14
    const nextChar = sentence[i + 1] ?? '';
    if (!/\s/.test(nextChar)) continue;
    const before = sentence.slice(start, i + 1).trim();
    const after = sentence.slice(i + 1).trim();
    // Only split at meaningful clause boundaries (skip short lists like "um, dois, três")
    if (before.length >= 18 && after.length >= 14) {
      parts.push(before);
      start = i + 1;
    }
  }
  const tail = sentence.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

/**
 * Splits a chunk into individual sentences and long comma clauses while preserving
 * terminal punctuation ('.', '?', '!', '…', ';', ',') so eSpeak-NG applies proper
 * intonation, and computes explicit natural silence pauses after each segment.
 */
export function splitPiperSentences(text: string, isParagraphEnd = true): PiperSentenceSegment[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const rawMatches = trimmed.match(/[^.!?…;]+(?:[.!?…;]+["'”’)\]]*|\s*$)/g) ?? [trimmed];
  const cleanSentences = rawMatches
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && /[\p{L}\p{N}]/u.test(part));

  if (cleanSentences.length === 0) return [];

  const out: PiperSentenceSegment[] = [];
  cleanSentences.forEach((sentence, sIdx) => {
    const isLastSentence = sIdx === cleanSentences.length - 1;
    const clauseParts = splitLongClauseCommas(sentence);

    clauseParts.forEach((piece, cIdx) => {
      const isLastClause = cIdx === clauseParts.length - 1;
      if (!isLastClause) {
        out.push({ text: piece, pauseMsAfter: 180, kind: 'comma' });
        return;
      }

      const strippedClosing = piece.replace(/["'”’)\]\s]+$/g, '');
      let kind: PiperProsodyKind = 'statement';
      let pauseMsAfter: number;

      if (strippedClosing.endsWith('?')) {
        kind = 'question';
        pauseMsAfter = isLastSentence && isParagraphEnd ? 700 : 520;
      } else if (strippedClosing.endsWith('!')) {
        kind = 'exclamation';
        pauseMsAfter = isLastSentence && isParagraphEnd ? 660 : 460;
      } else if (strippedClosing.endsWith('.') || strippedClosing.endsWith('…')) {
        kind = 'statement';
        pauseMsAfter = isLastSentence && isParagraphEnd ? 640 : 400;
      } else if (strippedClosing.endsWith(';') || strippedClosing.endsWith(':')) {
        kind = 'clause';
        pauseMsAfter = 240;
      } else {
        kind = 'statement';
        pauseMsAfter = isLastSentence && isParagraphEnd ? 520 : 140;
      }

      out.push({ text: piece, pauseMsAfter, kind });
    });
  });

  return out;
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
