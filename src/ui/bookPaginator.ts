import type { ReflowBlock } from '../types';

export interface LeafBlock {
  kind: 'heading' | 'subheading' | 'paragraph';
  text: string;
  continuation?: boolean;
}

export interface BookLeaf {
  pdfPage: number;
  leafIndex: number;
  totalLeavesInPdfPage: number;
  blocks: LeafBlock[];
}

export class BookPaginator {
  private measureEl: HTMLElement | null = null;
  private cache = new Map<string, BookLeaf[]>();

  clearCache(): void {
    this.cache.clear();
  }

  destroy(): void {
    this.cache.clear();
    if (this.measureEl) {
      this.measureEl.remove();
      this.measureEl = null;
    }
  }

  paginate(
    pdfPage: number,
    blocks: ReflowBlock[],
    boxWidth: number,
    boxHeight: number,
    fontKey: string
  ): BookLeaf[] {
    if (blocks.length === 0) {
      return [];
    }

    const w = Math.max(200, Math.floor(boxWidth));
    const h = Math.max(160, Math.floor(boxHeight));
    const cacheKey = `${pdfPage}:${w}x${h}:${fontKey}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const measure = this.ensureMeasureEl();
    measure.style.width = `${w}px`;
    measure.innerHTML = '';

    const maxHeight = Math.max(120, h - 10);
    const leaves: LeafBlock[][] = [];
    let currentBlocks: LeafBlock[] = [];

    const queue: LeafBlock[] = blocks.map((b) => ({
      kind: b.kind,
      text: b.text
    }));

    const pushLeaf = () => {
      if (currentBlocks.length > 0) {
        leaves.push(currentBlocks);
        currentBlocks = [];
      }
      measure.innerHTML = '';
    };

    const appendDom = (block: LeafBlock): HTMLElement => {
      const el =
        block.kind === 'heading'
          ? document.createElement('h2')
          : block.kind === 'subheading'
            ? document.createElement('h3')
            : document.createElement('p');
      el.className =
        block.kind === 'heading'
          ? 'reflow-heading'
          : block.kind === 'subheading'
            ? 'reflow-subheading'
            : block.continuation
              ? 'reflow-para continuation'
              : 'reflow-para';
      el.textContent = block.text;
      measure.appendChild(el);
      return el;
    };

    while (queue.length > 0) {
      const candidate = queue.shift()!;
      const el = appendDom(candidate);

      if (measure.scrollHeight <= maxHeight) {
        currentBlocks.push(candidate);
        continue;
      }

      el.remove();

      // Prevent orphaned headings at bottom of a page when page already has content
      if ((candidate.kind === 'heading' || candidate.kind === 'subheading') && currentBlocks.length > 0) {
        pushLeaf();
        queue.unshift(candidate);
        continue;
      }

      // Split text by words using binary search so it fits cleanly
      const words = candidate.text.trim().split(/\s+/);
      if (words.length <= 1) {
        if (currentBlocks.length > 0) {
          pushLeaf();
          queue.unshift(candidate);
        } else {
          currentBlocks.push(candidate);
          pushLeaf();
        }
        continue;
      }

      let lo = 1;
      let hi = words.length - 1;
      let best = 0;

      const testEl = appendDom({ ...candidate, text: '' });
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        testEl.textContent = words.slice(0, mid).join(' ');
        if (measure.scrollHeight <= maxHeight) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      testEl.remove();

      const minWordsToKeepHere = currentBlocks.length === 0 ? 1 : 4;
      if (best >= minWordsToKeepHere && best < words.length) {
        const headText = words.slice(0, best).join(' ');
        const tailText = words.slice(best).join(' ');
        currentBlocks.push({
          kind: candidate.kind,
          text: headText,
          continuation: candidate.continuation
        });
        pushLeaf();
        queue.unshift({
          kind: candidate.kind,
          text: tailText,
          continuation: candidate.kind === 'paragraph'
        });
      } else if (currentBlocks.length > 0) {
        pushLeaf();
        queue.unshift(candidate);
      } else {
        // Fallback: single block on empty leaf (even if 1 word tall)
        currentBlocks.push(candidate);
        pushLeaf();
      }
    }

    if (currentBlocks.length > 0) {
      leaves.push(currentBlocks);
    }

    const total = leaves.length;
    const result: BookLeaf[] = leaves.map((leafBlocks, idx) => ({
      pdfPage,
      leafIndex: idx,
      totalLeavesInPdfPage: total,
      blocks: leafBlocks
    }));

    this.cache.set(cacheKey, result);
    return result;
  }

  private ensureMeasureEl(): HTMLElement {
    if (this.measureEl && this.measureEl.isConnected) {
      return this.measureEl;
    }

    const el = document.createElement('div');
    el.className = 'reflow-measure-box';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    this.measureEl = el;
    return el;
  }
}
