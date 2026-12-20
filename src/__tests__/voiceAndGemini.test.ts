import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  extractGeminiAudio,
  extractGoogleErrorMessage,
  GeminiApiError,
  GEMINI_GENERATE_CONTENT_TTS_MODEL,
  GEMINI_TTS_MODELS,
  geminiSpeech,
  wrapPcm16AsWav
} from '../geminiApi';
import * as localNeuralTts from '../localNeuralTts';
import {
  BROKEN_LOCAL_VOICE_IDS,
  encodeFloat32PcmToWavBlob,
  LOCAL_NEURAL_VOICES,
  mapIpaToPiperIds,
  mapIpaToVocabIds,
  synthesizeLocalNeuralWav,
  validateWaveformSamples
} from '../localNeuralTts';
import { EDGE_NEURAL_VOICES, TtsReaderController, type TtsNoticeCode } from '../ttsReader';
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

describe('localNeuralTts Kokoro HD and Piper PT-BR voices', () => {
  it('includes Kokoro Dora/Alex/Santa and Piper Faber/Cadu/Jeff while excluding pt_BR-edresson-low', () => {
    const ids = LOCAL_NEURAL_VOICES.map((v) => v.id);
    expect(ids).not.toContain('pt_BR-edresson-low');
    expect(ids).toContain('kokoro:pf_dora');
    expect(ids).toContain('kokoro:pm_alex');
    expect(ids).toContain('kokoro:pm_santa');
    expect(ids).toContain('pt_BR-faber-medium');
    expect(ids).toContain('pt_BR-cadu-medium');
    expect(ids).toContain('pt_BR-jeff-medium');
    expect(BROKEN_LOCAL_VOICE_IDS.has('pt_BR-edresson-low')).toBe(true);
  });

  it('encodes Float32 PCM samples into valid RIFF/WAVE blobs at 24000 Hz and 22050 Hz', async () => {
    const samples = new Float32Array([-1.5, -0.5, 0, 0.5, 1.5]);
    for (const sr of [24000, 22050]) {
      const wav = encodeFloat32PcmToWavBlob(samples, sr);
      expect(wav.type).toBe('audio/wav');
      const buf = new Uint8Array(await wav.arrayBuffer());
      expect(buf.length).toBe(44 + samples.length * 2);
      expect(String.fromCharCode(buf[0], buf[1], buf[2], buf[3])).toBe('RIFF');
      expect(String.fromCharCode(buf[8], buf[9], buf[10], buf[11])).toBe('WAVE');
      const view = new DataView(buf.buffer);
      expect(view.getUint32(24, true)).toBe(sr);
      expect(view.getInt16(44, true)).toBe(-32768);
      expect(view.getInt16(44 + 8, true)).toBe(32767);
    }
  });

  it('maps IPA to Kokoro vocab IDs wrapped in [0, ..., 0] and clamped to maxTokens', () => {
    const vocab = { a: 43, b: 44, ' ': 16 };
    const ids = mapIpaToVocabIds('a?b a b', vocab, 6);
    expect(ids).toEqual([0, 43, 44, 16, 43, 0]);
    expect(ids.length).toBeLessThanOrEqual(6);
  });

  it('maps NFD-normalized PT-BR IPA to Piper IDs with BOS, pad, and EOS', () => {
    const idMap = { '^': [1], _: [0], $: [2], a: [14], '̃': [99], o: [27] };
    const ids = mapIpaToPiperIds('ã?o', idMap);
    expect(ids).toEqual([1, 0, 14, 0, 99, 0, 27, 0, 2]);
  });

  it('rejects synthesizing pt_BR-edresson-low with a clear error', async () => {
    await expect(synthesizeLocalNeuralWav('pt_BR-edresson-low', 'Olá mundo')).rejects.toThrow(
      'UNSUPPORTED_LOCAL_VOICE'
    );
  });
});

describe('geminiApi error details and TTS fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('extracts Google error messages and redacts API keys', () => {
    const raw = JSON.stringify([
      {
        error: {
          code: 400,
          message: 'Model unavailable for key AIzaSySecretKey1234567890abcd on this tier.'
        }
      }
    ]);
    const detail = extractGoogleErrorMessage(raw);
    expect(detail).toContain('Model unavailable for key [redacted]');
    expect(detail).not.toContain('AIzaSySecretKey');
  });

  it('preserves detail in GeminiApiError on HTTP 400/401/429 without leaking keys', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 401,
            message: 'API key not valid: AIzaSyLeakedTestKey0000000000'
          }
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      await geminiSpeech({ apiKey: 'test-key', text: 'Olá', voice: 'Sulafat' });
      expect.fail('Expected geminiSpeech to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(GeminiApiError);
      const apiErr = err as GeminiApiError;
      expect(apiErr.code).toBe('INVALID_API_KEY');
      expect(apiErr.status).toBe(401);
      expect(apiErr.detail).toContain('API key not valid');
      expect(apiErr.detail).not.toContain('AIzaSyLeakedTestKey');
    }
    // Should not retry INVALID_API_KEY across other models
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back from interactions TTS models to generateContent and returns a valid WAV Blob', async () => {
    const pcmBytes = new Uint8Array(128).fill(7);
    const base64Pcm = btoa(String.fromCharCode(...pcmBytes));
    const calledUrls: string[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = String(input);
        calledUrls.push(url);
        if (url.endsWith('/interactions')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as { store?: unknown };
          expect(body.store).toBeUndefined();
          const status = calledUrls.length === 1 ? 400 : calledUrls.length === 2 ? 404 : 429;
          return new Response(
            JSON.stringify({ error: { message: `Failed with ${status}` } }),
            { status, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: 'audio/l16;rate=24000',
                        data: base64Pcm
                      }
                    }
                  ]
                }
              }
            ]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );

    const blob = await geminiSpeech({ apiKey: 'valid-key', text: 'Olá mundo', voice: 'Sulafat' });
    expect(calledUrls.filter((u) => u.endsWith('/interactions'))).toHaveLength(
      GEMINI_TTS_MODELS.length
    );
    expect(calledUrls[calledUrls.length - 1]).toContain(
      `/models/${GEMINI_GENERATE_CONTENT_TTS_MODEL}:generateContent`
    );
    expect(blob.type).toBe('audio/wav');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])).toBe('RIFF');
    expect(bytes.length).toBe(44 + pcmBytes.length);
  });
});

describe('TtsReaderController stops instead of falling back to robotic speechSynthesis', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function setupDomMocks() {
    const speak = vi.fn();
    const cancel = vi.fn();
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k)
    });
    vi.stubGlobal('document', {
      documentElement: { lang: 'pt-BR' }
    });
    vi.stubGlobal('window', {
      speechSynthesis: {
        speaking: false,
        pending: false,
        getVoices: () => [{ voiceURI: 'maria', name: 'Microsoft Maria', lang: 'pt-BR', localService: true }],
        speak,
        cancel,
        addEventListener: () => undefined
      },
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis)
    });
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      text: string;
      constructor(text: string) {
        this.text = text;
      }
    });
    vi.stubGlobal('Audio', class {
      src = '';
      preload = 'auto';
      paused = true;
      ended = false;
      muted = false;
      volume = 1;
      loop = false;
      playbackRate = 1;
      duration = 1;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      addEventListener() {}
      getAttribute(name: string) {
        return name === 'src' ? this.src || null : null;
      }
      removeAttribute(name: string) {
        if (name === 'src') this.src = '';
      }
      load() {}
      pause() {
        this.paused = true;
      }
      play() {
        this.paused = false;
        return Promise.resolve();
      }
    });
    return { speak, cancel };
  }

  it('calls onNotice(gemini_key_invalid) and stops without invoking speechSynthesis', async () => {
    const { speak } = setupDomMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ error: { code: 401, message: 'API key not valid' } }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const notices: Array<{ code: TtsNoticeCode; detail?: string }> = [];

    const controller = new TtsReaderController({
      onStateChange: () => undefined,
      onHighlight: () => undefined,
      getGeminiApiKey: async () => 'AIzaSyFakeKeyForUnitTest123456',
      onNotice: (code, detail) => notices.push({ code, detail })
    });
    controller.setVoice('gemini:Sulafat');

    await controller.speakStandaloneText('Teste de leitura neural.');
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(consoleErrorSpy).toHaveBeenCalled();
    expect(speak).not.toHaveBeenCalled();
    expect(controller.currentState).toBe('idle');
    expect(notices).toHaveLength(1);
    expect(notices[0].code).toBe('gemini_key_invalid');
    expect(notices[0].detail).toContain('API key not valid');
  });

  it('calls onNotice(local_failed) and stops without invoking speechSynthesis when Piper fails', async () => {
    const { speak } = setupDomMocks();
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const notices: Array<{ code: TtsNoticeCode; detail?: string }> = [];

    const controller = new TtsReaderController({
      onStateChange: () => undefined,
      onHighlight: () => undefined,
      onNotice: (code, detail) => notices.push({ code, detail })
    });
    controller.setVoice('local:pt_BR-edresson-low');

    await controller.speakStandaloneText('Teste de leitura offline.');
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(consoleErrorSpy).toHaveBeenCalled();
    expect(speak).not.toHaveBeenCalled();
    expect(controller.currentState).toBe('idle');
    expect(notices).toHaveLength(1);
    expect(notices[0].code).toBe('local_failed');
  });

  it('includes Francisca, Antônio, and Thalita in EDGE_NEURAL_VOICES', () => {
    const uris = EDGE_NEURAL_VOICES.map((v) => v.voiceURI);
    expect(uris).toContain('edge:pt-BR-FranciscaNeural');
    expect(uris).toContain('edge:pt-BR-AntonioNeural');
    expect(uris).toContain('edge:pt-BR-ThalitaMultilingualNeural');
  });

  it('migrates saved browser: voice to edge:pt-BR-FranciscaNeural and never invokes speechSynthesis', () => {
    const { speak } = setupDomMocks();
    localStorage.setItem(
      'folio.tts.v1',
      JSON.stringify({
        rate: 1.0,
        voiceURI: 'browser:Microsoft Maria',
        geminiEnabled: false,
        lastGeminiVoiceURI: 'gemini:Sulafat',
        bilingualMode: 'off'
      })
    );
    const controller = new TtsReaderController({
      onStateChange: () => undefined,
      onHighlight: () => undefined
    });
    expect(controller.getEffectiveVoiceURI('pt-BR')).toBe('edge:pt-BR-FranciscaNeural');
    expect(speak).not.toHaveBeenCalled();
  });

  it('calls onNotice(edge_failed) and stops cleanly when /api/tts fails', async () => {
    const { speak } = setupDomMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ error: 'EDGE_TTS_FAILED', detail: 'HTTP 502 upstream' }),
          { status: 502, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const notices: Array<{ code: TtsNoticeCode; detail?: string }> = [];

    const controller = new TtsReaderController({
      onStateChange: () => undefined,
      onHighlight: () => undefined,
      onNotice: (code, detail) => notices.push({ code, detail })
    });
    controller.setVoice('edge:pt-BR-FranciscaNeural');

    await controller.speakStandaloneText('Teste de leitura Edge.');
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(consoleErrorSpy).toHaveBeenCalled();
    expect(speak).not.toHaveBeenCalled();
    expect(controller.currentState).toBe('idle');
    expect(notices).toHaveLength(1);
    expect(notices[0].code).toBe('edge_failed');
    expect(notices[0].detail).toBe('HTTP 502 upstream');
  });

  it('validates Kokoro waveform samples and rejects NaN, silence, or exploded amplitudes', () => {
    const good = new Float32Array(64).fill(0.25);
    expect(validateWaveformSamples(good)).toBe(true);

    const tooShort = new Float32Array(10).fill(0.25);
    expect(validateWaveformSamples(tooShort)).toBe(false);

    const withNaN = new Float32Array(64).fill(0.25);
    withNaN[12] = Number.NaN;
    expect(validateWaveformSamples(withNaN)).toBe(false);

    const silent = new Float32Array(64).fill(0);
    expect(validateWaveformSamples(silent)).toBe(false);

    const exploded = new Float32Array(64).fill(0.25);
    exploded[3] = 818822784;
    expect(validateWaveformSamples(exploded)).toBe(false);
  });

  it('splits Kokoro text into <= 135 char chunks (first <= 100) and eagerly prefetches 2 chunks ahead', async () => {
    setupDomMocks();
    const calls: string[] = [];
    vi.spyOn(localNeuralTts, 'synthesizeLocalNeuralWav').mockImplementation(
      async (_voiceId, text) => {
        calls.push(text);
        return new Blob([new Uint8Array(128)], { type: 'audio/wav' });
      }
    );

    const longText = [
      'A leitura silenciosa abre portas para mundos novos e acalma a mente após um dia longo.',
      'Com o Folio Paper você acompanha cada página com conforto visual de papel real em qualquer dispositivo.',
      'A narração com Kokoro roda em paralelo fora da tela para fluir continuamente sem pausas ou engasgos.',
      'Enquanto um parágrafo toca nos fones, os dois próximos trechos já ficam prontos na fila de reprodução.'
    ].join(' ');

    const controller = new TtsReaderController({
      onStateChange: () => undefined,
      onHighlight: () => undefined
    });
    controller.setVoice('local:kokoro:pf_dora');

    await controller.speakStandaloneText(longText);
    await new Promise((resolve) => setTimeout(resolve, 40));

    // Chunk 0 + eagerly prefetched chunks 1 and 2 = >= 3 calls
    expect(calls.length).toBeGreaterThanOrEqual(3);
    expect(calls[0].length).toBeLessThanOrEqual(100);
    for (const chunk of calls) {
      expect(chunk.length).toBeLessThanOrEqual(135);
    }
  });
});
