/**
 * Default neural duration multiplier for Piper TTS models at 1.0x app speed.
 * Piper models default to length_scale = 1.0 which speaks ~15% faster than natural
 * audiobook narration. Adjusting length_scale inside Piper's neural duration predictor
 * gives a calmer cadence with zero pitch or time-stretch artifacts.
 */
export const PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER = 1.18;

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
