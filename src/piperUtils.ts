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
    // Split introductory phrases ("Ainda assim,") and clauses while skipping short lists ("um, dois, três")
    if (before.length >= 10 && after.length >= 12) {
      parts.push(before);
      start = i + 1;
    }
  }
  const tail = sentence.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

/**
 * Splits a chunk into individual sentences and clause commas while preserving
 * terminal punctuation ('.', '?', '!', '…', ';', ',') so eSpeak-NG applies proper
 * intonation, and computes Antônio-calibrated silence pauses after each segment.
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
        out.push({ text: piece, pauseMsAfter: 280, kind: 'comma' });
        return;
      }

      const strippedClosing = piece.replace(/["'”’)\]\s]+$/g, '');
      let kind: PiperProsodyKind = 'statement';
      let pauseMsAfter: number;

      if (strippedClosing.endsWith('?')) {
        kind = 'question';
        pauseMsAfter = isLastSentence && isParagraphEnd ? 980 : 760;
      } else if (strippedClosing.endsWith('!')) {
        kind = 'exclamation';
        pauseMsAfter = isLastSentence && isParagraphEnd ? 940 : 720;
      } else if (strippedClosing.endsWith('.') || strippedClosing.endsWith('…')) {
        kind = 'statement';
        pauseMsAfter = isLastSentence && isParagraphEnd ? 920 : 680;
      } else if (strippedClosing.endsWith(';') || strippedClosing.endsWith(':')) {
        kind = 'clause';
        pauseMsAfter = 340;
      } else {
        kind = 'statement';
        pauseMsAfter = isLastSentence && isParagraphEnd ? 620 : 160;
      }

      out.push({ text: piece, pauseMsAfter, kind });
    });
  });

  return out;
}

export type PiperEqProfile = 'faber' | 'cadu' | 'default';

export interface PiperEqBand {
  type: 'lowshelf' | 'peaking' | 'highshelf';
  freqHz: number;
  gainDb: number;
  q?: number;
}

/** Target active RMS loudness measured from pt-BR-AntonioNeural (Edge Neural). */
export const PIPER_TARGET_RMS = 0.084;

export const PIPER_EQ_PRESETS: Record<PiperEqProfile, readonly PiperEqBand[]> = {
  // Cleans Faber's 55% sub-bass boom (<180Hz), lifts 420Hz chest warmth toward Antonio, softens harsh highs
  faber: [
    { type: 'lowshelf', freqHz: 180, gainDb: -3.5, q: 0.7 },
    { type: 'peaking', freqHz: 420, gainDb: 3.5, q: 0.9 },
    { type: 'highshelf', freqHz: 3800, gainDb: -2.5, q: 0.7 }
  ],
  // Lifts Cadu's 380Hz chest warmth, cuts Cadu's 20% nasal upper-mid peak (1350Hz), softens metallic highs
  cadu: [
    { type: 'peaking', freqHz: 380, gainDb: 3.5, q: 0.85 },
    { type: 'peaking', freqHz: 1350, gainDb: -4.5, q: 0.9 },
    { type: 'highshelf', freqHz: 4000, gainDb: -2.5, q: 0.7 }
  ],
  // Gentle warm audiobook polish for all other 12 Piper voices
  default: [
    { type: 'peaking', freqHz: 380, gainDb: 2.0, q: 0.9 },
    { type: 'peaking', freqHz: 1500, gainDb: -2.0, q: 1.0 },
    { type: 'highshelf', freqHz: 4200, gainDb: -2.0, q: 0.7 }
  ]
};

/**
 * Applies a standard Robert Bristow-Johnson Audio EQ Cookbook 2nd-order IIR biquad filter in place.
 */
function applyBiquadInPlace(buf: Float32Array, sampleRate: number, band: PiperEqBand): void {
  if (buf.length === 0 || Math.abs(band.gainDb) < 0.01) return;
  const safeRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 22050;
  const freq = Math.max(20, Math.min(safeRate * 0.45, band.freqHz));
  const q = typeof band.q === 'number' && band.q > 0 ? band.q : 0.707;
  const A = Math.pow(10, band.gainDb / 40);
  const w0 = (2 * Math.PI * freq) / safeRate;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const alpha = sinW0 / (2 * q);

  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a0 = 1;
  let a1 = 0;
  let a2 = 0;

  if (band.type === 'peaking') {
    b0 = 1 + alpha * A;
    b1 = -2 * cosW0;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cosW0;
    a2 = 1 - alpha / A;
  } else {
    const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
    if (band.type === 'lowshelf') {
      b0 = A * (A + 1 - (A - 1) * cosW0 + twoSqrtAAlpha);
      b1 = 2 * A * (A - 1 - (A + 1) * cosW0);
      b2 = A * (A + 1 - (A - 1) * cosW0 - twoSqrtAAlpha);
      a0 = A + 1 + (A - 1) * cosW0 + twoSqrtAAlpha;
      a1 = -2 * (A - 1 + (A + 1) * cosW0);
      a2 = A + 1 + (A - 1) * cosW0 - twoSqrtAAlpha;
    } else {
      // highshelf
      b0 = A * (A + 1 + (A - 1) * cosW0 + twoSqrtAAlpha);
      b1 = -2 * A * (A - 1 + (A + 1) * cosW0);
      b2 = A * (A + 1 + (A - 1) * cosW0 - twoSqrtAAlpha);
      a0 = A + 1 - (A - 1) * cosW0 + twoSqrtAAlpha;
      a1 = 2 * (A - 1 - (A + 1) * cosW0);
      a2 = A + 1 - (A - 1) * cosW0 - twoSqrtAAlpha;
    }
  }

  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = a1 / a0;
  const na2 = a2 / a0;

  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;

  for (let i = 0; i < buf.length; i++) {
    const x0 = Number.isFinite(buf[i]) ? buf[i] : 0;
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    buf[i] = Number.isFinite(y0) ? y0 : 0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = buf[i];
  }
}

/**
 * Applies Antônio-calibrated warmth biquad EQ and gentle RMS loudness matching
 * with a soft ceiling at 0.88 so output never clips or contains NaN/Infinity.
 */
export function applyPiperWarmthEq(
  samples: Float32Array,
  sampleRate: number,
  profile: PiperEqProfile = 'default',
  targetRms = PIPER_TARGET_RMS
): Float32Array {
  const out = new Float32Array(samples);
  if (out.length === 0) return out;

  const bands = PIPER_EQ_PRESETS[profile] ?? PIPER_EQ_PRESETS.default;
  for (const band of bands) {
    applyBiquadInPlace(out, sampleRate, band);
  }

  // Compute active RMS over non-silent samples (fallback to full RMS)
  let activeSq = 0;
  let activeCount = 0;
  let fullSq = 0;
  for (let i = 0; i < out.length; i++) {
    const s = out[i];
    const sq = s * s;
    fullSq += sq;
    if (Math.abs(s) > 0.008) {
      activeSq += sq;
      activeCount++;
    }
  }
  const rms =
    activeCount > 0 ? Math.sqrt(activeSq / activeCount) : Math.sqrt(fullSq / out.length);

  if (rms > 1e-5 && Number.isFinite(targetRms) && targetRms > 0) {
    const gain = Math.max(0.65, Math.min(2.2, targetRms / rms));
    for (let i = 0; i < out.length; i++) {
      out[i] *= gain;
    }
  }

  // Soft ceiling cap at 0.88 to guarantee zero digital clipping
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }
  if (peak > 0.88) {
    const scale = 0.88 / peak;
    for (let i = 0; i < out.length; i++) {
      out[i] *= scale;
    }
  }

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
