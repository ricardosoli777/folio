import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  extractGeminiAudio,
  extractGoogleErrorMessage,
  GeminiApiError,
  GEMINI_GENERATE_CONTENT_TTS_MODEL,
  GEMINI_TTS_MODELS,
  geminiSpeech,
  sanitizeFolderSuggestion,
  suggestBookFolderWithGemini,
  wrapPcm16AsWav
} from '../geminiApi';
import {
  applyPiperWarmthEq,
  BROKEN_LOCAL_VOICE_IDS,
  computePiperLengthScale,
  computePiperNoiseScale,
  computePiperNoiseW,
  concatAudioSegmentsWithPauses,
  encodeFloat32PcmToWavBlob,
  getPiperCustomUrls,
  getPiperProsodyMultipliers,
  LOCAL_NEURAL_VOICES,
  mapIpaToPiperIds,
  PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER,
  PIPER_TARGET_RMS,
  REMOVED_LOCAL_VOICE_IDS,
  splitPiperSentences,
  synthesizeLocalNeuralWav
} from '../localNeuralTts';
import {
  EDGE_NEURAL_VOICES,
  GEMINI_NEURAL_VOICES,
  TtsReaderController,
  type TtsNoticeCode
} from '../ttsReader';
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

describe('localNeuralTts commercial-safe Piper voices (Helena, Jeff, Tugão & Kokoro removed)', () => {
  it('keeps all 14 commercial-safe Piper voices and excludes Helena, Jeff, Tugão, Kokoro, edresson, and non-commercial voices', () => {
    const ids = LOCAL_NEURAL_VOICES.map((v) => v.id);
    expect(LOCAL_NEURAL_VOICES).toHaveLength(14);
    expect(ids.some((id) => id.startsWith('kokoro:'))).toBe(false);
    expect(ids).not.toContain('pt_BR-edresson-low');
    expect(ids).not.toContain('pt_BR-helena-medium');
    expect(ids).not.toContain('pt_BR-jeff-medium');
    expect(ids).not.toContain('pt_PT-tugao-medium');
    expect(ids).not.toContain('en_US-hfc_female-medium');
    expect(ids).not.toContain('en_US-lessac-medium');
    expect(ids).toContain('pt_BR-faber-medium');
    expect(ids).toContain('pt_BR-cadu-medium');
    expect(ids).toContain('en_US-kristin-medium');
    expect(ids).toContain('en_US-joe-medium');
    expect(ids).toContain('en_US-bryce-medium');
    expect(ids).toContain('en_GB-alba-medium');
    expect(ids).toContain('en_GB-cori-medium');
    expect(ids).toContain('es_MX-claude-high');
    expect(ids).toContain('es_MX-ald-medium');
    expect(ids).toContain('es_ES-davefx-medium');
    expect(ids).toContain('de_DE-thorsten-medium');
    expect(ids).toContain('fr_FR-siwis-medium');
    expect(ids).toContain('it_IT-paola-medium');
    expect(ids).toContain('it_IT-riccardo-x_low');
    expect(BROKEN_LOCAL_VOICE_IDS.has('pt_BR-edresson-low')).toBe(true);
    expect(REMOVED_LOCAL_VOICE_IDS.has('pt_BR-helena-medium')).toBe(true);
    expect(REMOVED_LOCAL_VOICE_IDS.has('pt_BR-jeff-medium')).toBe(true);
    expect(REMOVED_LOCAL_VOICE_IDS.has('pt_PT-tugao-medium')).toBe(true);
  });

  it('resolves custom Hugging Face repo URLs cleanly for Cadu, Paola, and vits-web voices', () => {
    const cadu = LOCAL_NEURAL_VOICES.find((v) => v.id === 'pt_BR-cadu-medium')!;
    expect(getPiperCustomUrls(cadu)).toEqual({
      onnxUrl:
        'https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx',
      configUrl:
        'https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx.json'
    });

    const paola = LOCAL_NEURAL_VOICES.find((v) => v.id === 'it_IT-paola-medium')!;
    expect(getPiperCustomUrls(paola)).toEqual({
      onnxUrl:
        'https://huggingface.co/rhasspy/piper-voices/resolve/main/it/it_IT/paola/medium/it_IT-paola-medium.onnx',
      configUrl:
        'https://huggingface.co/rhasspy/piper-voices/resolve/main/it/it_IT/paola/medium/it_IT-paola-medium.onnx.json'
    });

    const faber = LOCAL_NEURAL_VOICES.find((v) => v.id === 'pt_BR-faber-medium')!;
    expect(getPiperCustomUrls(faber)).toBeNull();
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

  it('maps NFD-normalized PT-BR IPA to Piper IDs with BOS, pad, and EOS', () => {
    const idMap = { '^': [1], _: [0], $: [2], a: [14], '̃': [99], o: [27] };
    const ids = mapIpaToPiperIds('ã?o', idMap);
    expect(ids).toEqual([1, 0, 14, 0, 99, 0, 27, 0, 2]);
  });

  it('tunes Faber and Cadu slower and softer with clamped VITS helpers', () => {
    expect(PIPER_DEFAULT_LENGTH_SCALE_MULTIPLIER).toBe(1.24);
    expect(computePiperLengthScale(1.0)).toBeCloseTo(1.24, 5);
    expect(computePiperLengthScale(undefined)).toBeCloseTo(1.24, 5);
    expect(computePiperLengthScale(0.1, 1.0)).toBe(0.5);
    expect(computePiperLengthScale(4.0, 1.0)).toBe(2.5);
    expect(computePiperNoiseScale(0.667, 0.72)).toBeCloseTo(0.48024, 4);
    expect(computePiperNoiseW(0.8, 0.75)).toBeCloseTo(0.6, 5);

    const faber = LOCAL_NEURAL_VOICES.find((v) => v.id === 'pt_BR-faber-medium')!;
    expect(faber.lengthScaleMultiplier).toBe(1.32);
    expect(faber.noiseScaleMultiplier).toBe(0.72);
    expect(faber.noiseWMultiplier).toBe(0.75);
    expect(faber.eqProfile).toBe('faber');

    const cadu = LOCAL_NEURAL_VOICES.find((v) => v.id === 'pt_BR-cadu-medium')!;
    expect(cadu.lengthScaleMultiplier).toBe(1.3);
    expect(cadu.noiseScaleMultiplier).toBe(0.78);
    expect(cadu.noiseWMultiplier).toBe(0.85);
    expect(cadu.eqProfile).toBe('cadu');
  });

  it('splits sentences and clause commas with Antônio-calibrated pauses and distinct prosody kinds', () => {
    const segs = splitPiperSentences(
      'Quando a noite caiu, o silêncio tomou a casa. O que havia ali? Que surpresa! Ainda assim, ele continuou lendo.',
      true
    );
    expect(segs).toEqual([
      { text: 'Quando a noite caiu,', pauseMsAfter: 280, kind: 'comma' },
      { text: 'o silêncio tomou a casa.', pauseMsAfter: 680, kind: 'statement' },
      { text: 'O que havia ali?', pauseMsAfter: 760, kind: 'question' },
      { text: 'Que surpresa!', pauseMsAfter: 720, kind: 'exclamation' },
      { text: 'Ainda assim,', pauseMsAfter: 280, kind: 'comma' },
      { text: 'ele continuou lendo.', pauseMsAfter: 920, kind: 'statement' }
    ]);

    // Does NOT split decimal numbers (19,90) or short comma lists (um, dois, três)
    const noSplit = splitPiperSentences('O preço era R$ 19,90 e contamos um, dois, três.', true);
    expect(noSplit).toEqual([
      {
        text: 'O preço era R$ 19,90 e contamos um, dois, três.',
        pauseMsAfter: 920,
        kind: 'statement'
      }
    ]);

    const qEnd = splitPiperSentences('Será mesmo?', true);
    expect(qEnd).toEqual([{ text: 'Será mesmo?', pauseMsAfter: 980, kind: 'question' }]);

    const mid = splitPiperSentences('Fim da frase.', false);
    expect(mid).toEqual([{ text: 'Fim da frase.', pauseMsAfter: 680, kind: 'statement' }]);

    const qMod = getPiperProsodyMultipliers('question');
    const eMod = getPiperProsodyMultipliers('exclamation');
    const sMod = getPiperProsodyMultipliers('statement');
    const cMod = getPiperProsodyMultipliers('comma');
    expect(qMod.noise).toBeGreaterThan(sMod.noise);
    expect(qMod.length).toBeGreaterThan(sMod.length);
    expect(eMod.noise).toBeGreaterThan(sMod.noise);
    expect(eMod.length).toBeLessThan(sMod.length);
    expect(cMod.noise).toBeLessThan(sMod.noise);
  });

  it('applies Antônio-calibrated warmth biquad EQ and RMS matching without clipping or NaN', () => {
    const sr = 22050;
    const makeSine = (freq: number, amp = 0.1) => {
      const buf = new Float32Array(sr);
      for (let i = 0; i < sr; i++) {
        buf[i] = Math.sin((2 * Math.PI * freq * i) / sr) * amp;
      }
      return buf;
    };
    const rmsOf = (b: Float32Array) => {
      let sq = 0;
      for (let i = 2000; i < b.length; i++) sq += b[i] * b[i];
      return Math.sqrt(sq / (b.length - 2000));
    };

    // Cadu EQ must attenuate 1350 Hz nasal peak relative to 380 Hz warmth band
    const caduLow = rmsOf(applyPiperWarmthEq(makeSine(380), sr, 'cadu', 0));
    const caduMid = rmsOf(applyPiperWarmthEq(makeSine(1350), sr, 'cadu', 0));
    expect(caduLow).toBeGreaterThan(caduMid * 1.6);

    // Faber EQ must boost 420 Hz chest warmth relative to 100 Hz sub-bass boom
    const faberSub = rmsOf(applyPiperWarmthEq(makeSine(100), sr, 'faber', 0));
    const faberWarm = rmsOf(applyPiperWarmthEq(makeSine(420), sr, 'faber', 0));
    expect(faberWarm).toBeGreaterThan(faberSub * 1.6);

    // Normalization toward PIPER_TARGET_RMS stays finite and soft-capped <= 0.89
    for (const profile of ['faber', 'cadu', 'default'] as const) {
      const hot = applyPiperWarmthEq(makeSine(400, 0.95), sr, profile, PIPER_TARGET_RMS);
      let peak = 0;
      for (let i = 0; i < hot.length; i++) {
        expect(Number.isFinite(hot[i])).toBe(true);
        const a = Math.abs(hot[i]);
        if (a > peak) peak = a;
      }
      expect(peak).toBeLessThanOrEqual(0.89);

      const norm = applyPiperWarmthEq(makeSine(400, 0.08), sr, profile, PIPER_TARGET_RMS);
      const r = rmsOf(norm);
      expect(r).toBeGreaterThan(0.05);
      expect(r).toBeLessThan(0.14);
    }
  });

  it('concatenates PCM segments with edge fades and exact silence pauses', () => {
    const segA = new Float32Array(200).fill(0.5);
    const segB = new Float32Array(200).fill(0.5);
    const combined = concatAudioSegmentsWithPauses(
      [
        { samples: segA, pauseMsAfter: 500 },
        { samples: segB, pauseMsAfter: 250 }
      ],
      1000
    );
    expect(combined.length).toBe(200 + 500 + 200 + 250);
    // Edge fade starts at 0 and rises smoothly
    expect(combined[0]).toBe(0);
    expect(combined[50]).toBeCloseTo(0.5, 5);
    // Silence pause between segA and segB is strictly 0
    expect(combined[200]).toBe(0);
    expect(combined[450]).toBe(0);
    expect(combined[699]).toBe(0);
    // Final paragraph pause is strictly 0
    expect(combined[combined.length - 1]).toBe(0);
  });

  it('rejects synthesizing removed Kokoro, Helena, Jeff, Tugão, and edresson voices with a clear error', async () => {
    await expect(synthesizeLocalNeuralWav('pt_BR-edresson-low', 'Olá mundo')).rejects.toThrow(
      'UNSUPPORTED_LOCAL_VOICE'
    );
    await expect(synthesizeLocalNeuralWav('pt_BR-helena-medium', 'Olá mundo')).rejects.toThrow(
      'UNSUPPORTED_LOCAL_VOICE'
    );
    await expect(synthesizeLocalNeuralWav('pt_BR-jeff-medium', 'Olá mundo')).rejects.toThrow(
      'UNSUPPORTED_LOCAL_VOICE'
    );
    await expect(synthesizeLocalNeuralWav('pt_PT-tugao-medium', 'Olá mundo')).rejects.toThrow(
      'UNSUPPORTED_LOCAL_VOICE'
    );
    await expect(synthesizeLocalNeuralWav('kokoro:pf_dora', 'Olá mundo')).rejects.toThrow(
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

  it('keeps only Sulafat, Aoede, Charon, and Achird in GEMINI_NEURAL_VOICES and migrates removed ones', () => {
    setupDomMocks();
    expect(GEMINI_NEURAL_VOICES.map((v) => v.voiceURI)).toEqual([
      'gemini:Sulafat',
      'gemini:Aoede',
      'gemini:Charon',
      'gemini:Achird'
    ]);

    localStorage.setItem(
      'folio.tts.v1',
      JSON.stringify({
        rate: 1.0,
        voiceURI: 'gemini:Puck',
        geminiEnabled: true,
        lastGeminiVoiceURI: 'gemini:Kore',
        bilingualMode: 'off'
      })
    );
    const controller = new TtsReaderController({
      onStateChange: () => undefined,
      onHighlight: () => undefined
    });
    expect(controller.getEffectiveVoiceURI('pt-BR')).toBe('gemini:Sulafat');
  });

  it('includes Francisca, Antônio, and Thalita in EDGE_NEURAL_VOICES', () => {
    const uris = EDGE_NEURAL_VOICES.map((v) => v.voiceURI);
    expect(uris).toContain('edge:pt-BR-FranciscaNeural');
    expect(uris).toContain('edge:pt-BR-AntonioNeural');
    expect(uris).toContain('edge:pt-BR-ThalitaMultilingualNeural');
  });

  it('always obeys exact selected Edge voices in en-to-pt bilingual mode including mid-session switches', async () => {
    setupDomMocks();
    const fakeMp3 = new Uint8Array(256);
    fakeMp3[0] = 0xff;
    fakeMp3[1] = 0xf3;
    fakeMp3[2] = 0x44;
    fakeMp3[3] = 0xc4;
    const sentPayloads: Array<{ voice?: string; text?: string }> = [];
    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      sentPayloads.push(JSON.parse(String(init?.body || '{}')));
      return new Response(fakeMp3.buffer.slice(0), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' }
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const controller = new TtsReaderController({
      onStateChange: () => undefined,
      onHighlight: () => undefined,
      translateSpeechText: async () => 'Olá mundo.'
    });
    controller.setVoice('edge:pt-BR-AntonioNeural');
    controller.setBilingualMode('en-to-pt');

    await controller.togglePlayPause(
      async () => [{ idx: 0, text: 'Hello world.' }],
      async () => false
    );
    await new Promise((resolve) => setTimeout(resolve, 30));

    controller.setVoice('edge:en-US-AvaMultilingualNeural');
    await new Promise((resolve) => setTimeout(resolve, 30));

    controller.setVoice('edge:pt-BR-ThalitaMultilingualNeural');
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(sentPayloads.map((p) => p.voice)).toEqual([
      'pt-BR-AntonioNeural',
      'en-US-AvaMultilingualNeural',
      'pt-BR-ThalitaMultilingualNeural'
    ]);
    expect(sentPayloads.every((p) => p.text === 'Olá mundo.')).toBe(true);
  });

  it('always obeys exact selected Edge voices in pt-to-en bilingual mode including mid-session switches', async () => {
    setupDomMocks();
    const fakeMp3 = new Uint8Array(256);
    fakeMp3[0] = 0xff;
    fakeMp3[1] = 0xf3;
    fakeMp3[2] = 0x44;
    fakeMp3[3] = 0xc4;
    const sentPayloads: Array<{ voice?: string; text?: string }> = [];
    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      sentPayloads.push(JSON.parse(String(init?.body || '{}')));
      return new Response(fakeMp3.buffer.slice(0), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' }
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const controller = new TtsReaderController({
      onStateChange: () => undefined,
      onHighlight: () => undefined,
      translateSpeechText: async () => 'Hello world.'
    });
    controller.setVoice('edge:pt-BR-AntonioNeural');
    controller.setBilingualMode('pt-to-en');

    await controller.togglePlayPause(
      async () => [{ idx: 0, text: 'Olá mundo.' }],
      async () => false
    );
    await new Promise((resolve) => setTimeout(resolve, 30));

    controller.setVoice('edge:pt-BR-ThalitaMultilingualNeural');
    await new Promise((resolve) => setTimeout(resolve, 30));

    controller.setVoice('edge:en-US-BrianMultilingualNeural');
    await new Promise((resolve) => setTimeout(resolve, 30));

    controller.setVoice('edge:en-US-AvaMultilingualNeural');
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(sentPayloads.map((p) => p.voice)).toEqual([
      'pt-BR-AntonioNeural',
      'pt-BR-ThalitaMultilingualNeural',
      'en-US-BrianMultilingualNeural',
      'en-US-AvaMultilingualNeural'
    ]);
    expect(sentPayloads.every((p) => p.text === 'Hello world.')).toBe(true);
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

  it('migrates saved local:pt_BR-helena-medium voice to edge:pt-BR-FranciscaNeural', () => {
    setupDomMocks();
    localStorage.setItem(
      'folio.tts.v1',
      JSON.stringify({
        rate: 1.0,
        voiceURI: 'local:pt_BR-helena-medium',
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
  });

  it('migrates saved local:kokoro: voice to edge:pt-BR-FranciscaNeural', () => {
    setupDomMocks();
    localStorage.setItem(
      'folio.tts.v1',
      JSON.stringify({
        rate: 1.0,
        voiceURI: 'local:kokoro:pf_dora',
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
  });

  it('pauses audio immediately and aborts in-flight prefetch without clearing current src', async () => {
    setupDomMocks();
    const abortedSignals: boolean[] = [];
    let callCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn((_input: string | URL, init?: RequestInit) => {
        callCount++;
        const signal = init?.signal as AbortSignal | undefined;
        if (callCount === 1) {
          return Promise.resolve(
            new Response(new Uint8Array(128).fill(1), {
              status: 200,
              headers: { 'Content-Type': 'audio/mpeg' }
            })
          );
        }
        return new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener(
            'abort',
            () => {
              abortedSignals.push(true);
              reject(new DOMException('Aborted', 'AbortError'));
            },
            { once: true }
          );
        });
      })
    );
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:mock-chunk-1',
      revokeObjectURL: () => undefined
    });

    const controller = new TtsReaderController({
      onStateChange: () => undefined,
      onHighlight: () => undefined
    });
    controller.setVoice('edge:pt-BR-FranciscaNeural');

    await controller.speakStandaloneText(
      'Primeira frase curta para começar rápido. '.repeat(2) +
        'Segunda frase bem longa para disparar prefetch em segundo plano. '.repeat(4)
    );
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(controller.currentState).toBe('playing');
    expect(callCount).toBeGreaterThanOrEqual(2);

    controller.pause();
    expect(controller.currentState).toBe('paused');
    expect(abortedSignals.length).toBeGreaterThanOrEqual(1);
    const audioEl = (controller as unknown as { audioEl: { src: string; paused: boolean } }).audioEl;
    expect(audioEl.paused).toBe(true);
    expect(audioEl.src).toBe('blob:mock-chunk-1');
  });
});

describe('Gemini automatic book folder categorization', () => {
  it('sanitizes prefixes/quotes/punctuation and reuses existing folders case- and accent-insensitively', () => {
    const existing = ['Religiosidade', 'Saúde', 'Copywriting'];
    expect(sanitizeFolderSuggestion('Pasta: "religiosidade".', existing)).toBe('Religiosidade');
    expect(sanitizeFolderSuggestion('- saude', existing)).toBe('Saúde');
    expect(sanitizeFolderSuggestion('  Marketing Digital!  ', existing)).toBe('Marketing Digital');
    expect(sanitizeFolderSuggestion('Sem pasta', existing)).toBeNull();
    expect(sanitizeFolderSuggestion('None', existing)).toBeNull();
    expect(sanitizeFolderSuggestion('N/A', existing)).toBeNull();
    expect(sanitizeFolderSuggestion('   ', existing)).toBeNull();
  });

  it('sends book title and existing folders to Gemini and resolves exact existing or new folder', async () => {
    const sentBodies: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (_url, init) => {
        const bodyStr = String(init?.body || '');
        sentBodies.push(bodyStr);
        const isBible = bodyStr.includes('Bíblia Sagrada');
        const reply = isBible ? 'religiosidade' : '"Copywriting"';
        return new Response(
          JSON.stringify({
            outputs: [{ type: 'text', text: reply }]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );

    const existing = ['Religiosidade', 'Finanças'];
    const bibleFolder = await suggestBookFolderWithGemini({
      apiKey: 'AIzaSyFakeKeyForUnitTest123456',
      title: 'Bíblia Sagrada',
      format: 'pdf',
      existingFolders: existing,
      locale: 'pt-BR'
    });
    expect(bibleFolder).toBe('Religiosidade');
    expect(sentBodies[0]).toContain('Bíblia Sagrada');
    expect(sentBodies[0]).toContain('Religiosidade, Finanças');

    const copyFolder = await suggestBookFolderWithGemini({
      apiKey: 'AIzaSyFakeKeyForUnitTest123456',
      title: 'Breakthrough Advertising',
      format: 'epub',
      subtitle: 'Eugene Schwartz',
      existingFolders: existing,
      locale: 'pt-BR'
    });
    expect(copyFolder).toBe('Copywriting');
    expect(sentBodies[1]).toContain('Breakthrough Advertising');
    expect(sentBodies[1]).toContain('Eugene Schwartz');
  });
});
