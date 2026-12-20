import { describe, expect, it, vi } from 'vitest';
import { extractGeminiAudio, wrapPcm16AsWav } from '../geminiApi';
import { VoiceInputController } from '../voiceInput';

describe('geminiApi audio extraction and PCM-to-WAV wrapping', () => {
  it('extracts top-level output_audio payloads even without mime_type', () => {
    const fakeBase64 = 'A'.repeat(96);
    const extracted = extractGeminiAudio({
      output_audio: {
        data: fakeBase64
      }
    });
    expect(extracted).toEqual({
      base64: fakeBase64,
      mime: 'audio/wav'
    });
  });

  it('wraps raw 16-bit PCM bytes into a valid RIFF/WAVE Blob', async () => {
    const pcm = new Uint8Array([1, 0, 2, 0, 3, 0, 4, 0]);
    const wav = wrapPcm16AsWav(pcm, 24000);
    expect(wav.type).toBe('audio/wav');
    const buf = new Uint8Array(await wav.arrayBuffer());
    expect(buf.length).toBe(44 + pcm.length);
    const riff = String.fromCharCode(buf[0], buf[1], buf[2], buf[3]);
    const wave = String.fromCharCode(buf[8], buf[9], buf[10], buf[11]);
    expect(riff).toBe('RIFF');
    expect(wave).toBe('WAVE');
    const view = new DataView(buf.buffer);
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint32(40, true)).toBe(pcm.length);
  });
});

describe('VoiceInputController autoStopSilenceMs', () => {
  it('calls onEnd automatically after silence once speech is captured', () => {
    vi.useFakeTimers();

    class FakeSpeechRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onresult: ((ev: unknown) => void) | null = null;
      onerror: ((ev: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        this.onstart?.();
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }

    const origWindow = globalThis.window;
    let instance: FakeSpeechRecognition | null = null;
    class CapturingRecognition extends FakeSpeechRecognition {
      constructor() {
        super();
        instance = this;
      }
    }

    (globalThis as unknown as { window: unknown }).window = {
      SpeechRecognition: CapturingRecognition,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis)
    };

    try {
      const controller = new VoiceInputController();
      const onEnd = vi.fn();
      const onTranscript = vi.fn();

      controller.start(
        'pt-BR',
        '',
        { onEnd, onTranscript },
        { autoStopSilenceMs: 1200 }
      );

      expect(instance).not.toBeNull();
      instance!.onresult?.({
        resultIndex: 0,
        results: {
          length: 1,
          0: { isFinal: true, length: 1, 0: { transcript: 'o que significa isso' } }
        }
      });

      expect(onTranscript).toHaveBeenCalledWith('o que significa isso');
      expect(onEnd).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1250);
      expect(onEnd).toHaveBeenCalledTimes(1);
    } finally {
      (globalThis as unknown as { window: unknown }).window = origWindow;
      vi.useRealTimers();
    }
  });
});
