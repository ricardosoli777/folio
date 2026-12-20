import { describe, expect, it, vi } from 'vitest';
import { TtsReaderController } from '../ttsReader';

function createController() {
  const onStateChange = vi.fn();
  const onHighlight = vi.fn();
  const controller = new TtsReaderController({
    onStateChange,
    onHighlight
  });
  return { controller, onStateChange, onHighlight };
}

describe('TtsReaderController snapshot, context, and resume', () => {
  it('returns null context and snapshot when idle', () => {
    const { controller } = createController();
    expect(controller.getCurrentContext()).toBeNull();
    expect(controller.captureBookSession()).toBeNull();
  });

  it('captures current sentence and surrounding context and restores paused session cleanly', () => {
    const { controller, onStateChange, onHighlight } = createController();
    const getBlocksFn = vi.fn(async () => []);
    const advancePageFn = vi.fn(async () => true);

    const internal = controller as unknown as {
      queue: Array<{ blockIdx: number; text: string }>;
      cursor: number;
      getBlocksFn: (() => Promise<Array<{ idx: number; text: string }>>) | null;
      advancePageFn: (() => Promise<boolean>) | null;
      retreatPageFn: (() => Promise<boolean>) | null;
      peekNextBlocksFn: (() => Promise<Array<{ idx: number; text: string }>>) | null;
    };

    internal.queue = [
      { blockIdx: 0, text: 'First sentence of chapter.' },
      { blockIdx: 1, text: 'Second sentence with nuance.' },
      { blockIdx: 2, text: 'Third sentence right here.' },
      { blockIdx: 3, text: 'Fourth sentence after it.' }
    ];
    internal.cursor = 2;
    internal.getBlocksFn = getBlocksFn;
    internal.advancePageFn = advancePageFn;
    internal.retreatPageFn = null;
    internal.peekNextBlocksFn = null;

    const ctx = controller.getCurrentContext();
    expect(ctx?.currentSentence).toBe('Third sentence right here.');
    expect(ctx?.surroundingContext).toContain('First sentence of chapter.');
    expect(ctx?.surroundingContext).toContain('Third sentence right here.');
    expect(ctx?.surroundingContext).toContain('Fourth sentence after it.');

    const snap = controller.captureBookSession();
    expect(snap).not.toBeNull();
    expect(snap?.cursor).toBe(2);

    // Simulate queue overwrite by standalone AI answer
    internal.queue = [{ blockIdx: -1, text: 'AI answer text.' }];
    internal.cursor = 0;
    internal.getBlocksFn = null;
    internal.advancePageFn = null;

    controller.restoreBookSessionPaused(snap!);
    expect(controller.currentState).toBe('paused');
    expect(onStateChange).toHaveBeenCalledWith('paused');
    expect(onHighlight).toHaveBeenCalledWith(2);

    const restoredCtx = controller.getCurrentContext();
    expect(restoredCtx?.currentSentence).toBe('Third sentence right here.');
    expect(controller.captureBookSession()?.cursor).toBe(2);
  });

  it('clears pending standalone completion callback on stop()', () => {
    const { controller } = createController();
    const doneSpy = vi.fn();
    const internal = controller as unknown as {
      standaloneOnDone: (() => void) | null;
    };
    internal.standaloneOnDone = doneSpy;
    controller.stop();
    expect(internal.standaloneOnDone).toBeNull();
    expect(doneSpy).not.toHaveBeenCalled();
  });
});
