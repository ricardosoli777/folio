import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { OutlineNode, ReflowBlock, ReflowPageData, SearchMatch } from './types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface RawTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasEOL: boolean;
}

interface VisualLine {
  y: number;
  xStart: number;
  xEnd: number;
  fontSize: number;
  weightedFontSum: number;
  charCount: number;
  text: string;
}

export function buildReflowBlocksFromItems(
  rawItems: RawTextItem[],
  pageWidth: number,
  pageHeight: number
): ReflowBlock[] {
  const sorted = [...rawItems].sort((a, b) => {
    const dy = b.y - a.y;
    if (Math.abs(dy) > Math.min(a.height, b.height) * 0.45) {
      return dy;
    }
    return a.x - b.x;
  });

  const lines: VisualLine[] = [];
  for (const item of sorted) {
    const trimmed = item.str;
    const itemChars = trimmed.replace(/\s+/g, '').length;
    if (!trimmed.trim()) continue;

    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - item.y) <= Math.max(last.fontSize, item.height) * 0.45) {
      const gap = item.x - last.xEnd;
      const needsSpace =
        gap > item.height * 0.16 &&
        !last.text.endsWith(' ') &&
        !trimmed.startsWith(' ') &&
        !/^[,.;:!?)}\]]/.test(trimmed);
      last.text += (needsSpace ? ' ' : '') + trimmed;
      last.xEnd = Math.max(last.xEnd, item.x + item.width);
      last.weightedFontSum += item.height * Math.max(1, itemChars);
      last.charCount += Math.max(1, itemChars);
      last.fontSize = last.weightedFontSum / last.charCount;
    } else {
      const weight = Math.max(1, itemChars);
      lines.push({
        y: item.y,
        xStart: item.x,
        xEnd: item.x + item.width,
        fontSize: item.height,
        weightedFontSum: item.height * weight,
        charCount: weight,
        text: trimmed.trimStart()
      });
    }
  }

  const filteredLines = lines
    .map((l) => ({
      ...l,
      text: l.text
        .replace(/\.{4,}/g, ' · ')
        .replace(/(?:\.\s+){4,}\.?/g, ' · ')
        .replace(/(?:\s*·\s*){2,}/g, ' · ')
        .replace(/\s+/g, ' ')
        .trim()
    }))
    .filter((l) => {
      if (!l.text) return false;
      const atBottom = l.y < pageHeight * 0.065;
      const isPageNum = /^\d{1,4}$/.test(l.text);
      return !(atBottom && isPageNum);
    });

  if (filteredLines.length === 0) {
    return [];
  }

  const sizes = filteredLines.map((l) => l.fontSize).sort((a, b) => a - b);
  const medianSize = sizes[Math.floor(sizes.length / 2)] || 12;

  const gaps: number[] = [];
  for (let i = 1; i < filteredLines.length; i++) {
    const g = filteredLines[i - 1].y - filteredLines[i].y;
    if (g > 2 && g < medianSize * 3) gaps.push(g);
  }
  gaps.sort((a, b) => a - b);
  const medianGap = gaps[Math.floor(gaps.length / 2)] || medianSize * 1.4;

  const xStarts = filteredLines.map((l) => l.xStart).sort((a, b) => a - b);
  const xEnds = filteredLines.map((l) => l.xEnd).sort((a, b) => a - b);
  const textLeft = xStarts[Math.floor(xStarts.length * 0.15)] ?? 0;
  const textRight = xEnds[Math.floor(xEnds.length * 0.85)] ?? pageWidth;
  const columnWidth = Math.max(pageWidth * 0.35, textRight - textLeft);

  const blocks: ReflowBlock[] = [];
  let currentPara = '';
  let prevLine: VisualLine | null = null;

  const flushPara = () => {
    const cleaned = currentPara.replace(/\s+/g, ' ').trim();
    if (cleaned) {
      blocks.push({ kind: 'paragraph', text: cleaned });
    }
    currentPara = '';
  };

  for (const line of filteredLines) {
    const isHeading = line.text.length <= 110 && line.fontSize >= medianSize * 1.24;
    const isSubheading =
      !isHeading &&
      line.text.length <= 110 &&
      (line.fontSize >= medianSize * 1.14 ||
        (line.text.length <= 64 &&
          /^(cap[ií]tulo|chapter|se[cç][aã]o|parte|part|\d+\.\s)/i.test(line.text)));

    if (isHeading || isSubheading) {
      flushPara();
      blocks.push({
        kind: isHeading ? 'heading' : 'subheading',
        text: line.text
      });
      prevLine = line;
      continue;
    }

    if (prevLine) {
      const yGap = prevLine.y - line.y;
      const prevWidth = prevLine.xEnd - prevLine.xStart;
      const prevEndsSentence = /[.!?:»”"'’)]$/.test(prevLine.text);
      const hasFirstLineIndent = line.xStart - textLeft >= medianSize * 0.9 && prevEndsSentence;
      const prevLooksShort =
        prevWidth < columnWidth * 0.72 &&
        prevLine.xEnd < textRight - columnWidth * 0.16 &&
        prevEndsSentence;
      const paragraphBreak = yGap > medianGap * 1.42 || hasFirstLineIndent || prevLooksShort;

      if (paragraphBreak) {
        flushPara();
      }
    }

    if (!currentPara) {
      currentPara = line.text;
    } else if (/[-‐]\s*$/.test(currentPara) && /^[a-záéíóúâêôãõç]/i.test(line.text)) {
      currentPara = currentPara.replace(/[-‐]\s*$/, '') + line.text;
    } else {
      currentPara += ' ' + line.text;
    }

    prevLine = line;
  }

  flushPara();
  return blocks;
}

export class PdfEngine {
  private doc: pdfjsLib.PDFDocumentProxy | null = null;
  private pageDimCache = new Map<number, { width: number; height: number }>();
  private pageTextCache = new Map<number, string>();
  private reflowCache = new Map<number, ReflowPageData>();
  private activeRenderTasks = new Map<HTMLElement, pdfjsLib.RenderTask>();

  get numPages(): number {
    return this.doc?.numPages ?? 0;
  }

  async loadFromBuffer(buffer: ArrayBuffer): Promise<number> {
    await this.destroy();
    const copy = new Uint8Array(buffer.slice(0));
    const loadingTask = pdfjsLib.getDocument({ data: copy });
    this.doc = await loadingTask.promise;
    return this.doc.numPages;
  }

  async destroy(): Promise<void> {
    this.cancelAllRenders();
    this.pageDimCache.clear();
    this.pageTextCache.clear();
    this.reflowCache.clear();
    if (this.doc) {
      await this.doc.destroy();
      this.doc = null;
    }
  }

  cancelAllRenders(): void {
    for (const task of this.activeRenderTasks.values()) {
      try {
        task.cancel();
      } catch {
        // ignore
      }
    }
    this.activeRenderTasks.clear();
  }

  cancelCanvasRender(canvas: HTMLCanvasElement): void {
    const existing = this.activeRenderTasks.get(canvas);
    if (existing) {
      try {
        existing.cancel();
      } catch {
        // ignore
      }
      this.activeRenderTasks.delete(canvas);
    }
  }

  async getPageDimensions(pageNum: number): Promise<{ width: number; height: number }> {
    const cached = this.pageDimCache.get(pageNum);
    if (cached) return cached;
    if (!this.doc) throw new Error('Document not loaded');

    const page = await this.doc.getPage(pageNum);
    const vp = page.getViewport({ scale: 1 });
    const dims = { width: vp.width, height: vp.height };
    this.pageDimCache.set(pageNum, dims);
    return dims;
  }

  async renderCoverThumbnail(pageNum = 1, targetWidth = 360): Promise<string | null> {
    if (!this.doc) return null;
    try {
      const page = await this.doc.getPage(pageNum);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = targetWidth / baseVp.width;
      const vp = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));

      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      return canvas.toDataURL('image/jpeg', 0.84);
    } catch {
      return null;
    }
  }

  async renderPageToElements(
    pageNum: number,
    scale: number,
    canvas: HTMLCanvasElement,
    textLayerEl: HTMLElement | null,
    isCurrentRender: () => boolean
  ): Promise<void> {
    if (!this.doc) return;
    this.cancelCanvasRender(canvas);

    const page = await this.doc.getPage(pageNum);
    if (!isCurrentRender()) return;

    const viewport = page.getViewport({ scale });
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
    canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const renderTask = page.render({
      canvasContext: ctx,
      viewport,
      canvas,
      transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined
    });
    this.activeRenderTasks.set(canvas, renderTask);

    try {
      await renderTask.promise;
    } catch (err) {
      if ((err as { name?: string })?.name === 'RenderingCancelledException') {
        return;
      }
      throw err;
    } finally {
      if (this.activeRenderTasks.get(canvas) === renderTask) {
        this.activeRenderTasks.delete(canvas);
      }
    }

    if (!isCurrentRender() || !textLayerEl) return;

    textLayerEl.innerHTML = '';
    textLayerEl.style.width = `${viewport.width}px`;
    textLayerEl.style.height = `${viewport.height}px`;
    textLayerEl.style.setProperty('--scale-factor', String(viewport.scale));

    try {
      const textContent = await page.getTextContent();
      if (!isCurrentRender()) return;
      const textLayer = new pdfjsLib.TextLayer({
        textContentSource: textContent,
        container: textLayerEl,
        viewport
      });
      await textLayer.render();
    } catch {
      // Text layer is optional enhancement; canvas already rendered
    }
  }

  async renderThumbnail(
    pageNum: number,
    canvas: HTMLCanvasElement,
    targetWidth = 140
  ): Promise<void> {
    if (!this.doc) return;
    this.cancelCanvasRender(canvas);

    const page = await this.doc.getPage(pageNum);
    const baseVp = page.getViewport({ scale: 1 });
    const scale = targetWidth / baseVp.width;
    const viewport = page.getViewport({ scale });

    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const task = page.render({ canvasContext: ctx, viewport, canvas });
    this.activeRenderTasks.set(canvas, task);
    try {
      await task.promise;
    } catch (err) {
      if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
        throw err;
      }
    } finally {
      if (this.activeRenderTasks.get(canvas) === task) {
        this.activeRenderTasks.delete(canvas);
      }
    }
  }

  async extractPageFlowBlocks(
    pageNum: number,
    includeShortPages = false
  ): Promise<ReflowPageData> {
    if (!includeShortPages) {
      const cached = this.reflowCache.get(pageNum);
      if (cached) return cached;
    }
    if (!this.doc) {
      return { pageNum, blocks: [], isImageOnly: true };
    }

    const page = await this.doc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();

    const rawItems: RawTextItem[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const str = item.str;
      if (!str && !item.hasEOL) continue;
      const tr = item.transform as number[];
      const fontHeight = Math.max(Math.hypot(tr[0], tr[1]), item.height || 0, 8);
      rawItems.push({
        str,
        x: tr[4],
        y: tr[5],
        width: item.width || 0,
        height: fontHeight,
        hasEOL: Boolean(item.hasEOL)
      });
    }

    const totalChars = rawItems.reduce((sum, i) => sum + i.str.replace(/\s+/g, '').length, 0);
    const minChars = includeShortPages ? 1 : 25;
    if (totalChars < minChars) {
      const result: ReflowPageData = { pageNum, blocks: [], isImageOnly: true };
      if (!includeShortPages) {
        this.reflowCache.set(pageNum, result);
      }
      return result;
    }

    const blocks = buildReflowBlocksFromItems(rawItems, viewport.width, viewport.height);
    if (blocks.length === 0) {
      const result: ReflowPageData = { pageNum, blocks: [], isImageOnly: true };
      this.reflowCache.set(pageNum, result);
      return result;
    }

    const result: ReflowPageData = { pageNum, blocks, isImageOnly: false };
    if (!includeShortPages || totalChars >= 25) {
      this.reflowCache.set(pageNum, result);
    }
    return result;
  }

  async extractOutline(): Promise<OutlineNode[]> {
    if (!this.doc) return [];
    const raw = await this.doc.getOutline();
    if (!raw || raw.length === 0) return [];

    const resolveNode = async (
      item: Awaited<ReturnType<pdfjsLib.PDFDocumentProxy['getOutline']>>[number]
    ): Promise<OutlineNode> => {
      let page: number | null = null;
      try {
        let dest = item.dest;
        if (typeof dest === 'string') {
          dest = await this.doc!.getDestination(dest);
        }
        if (Array.isArray(dest) && dest[0]) {
          const idx = await this.doc!.getPageIndex(dest[0]);
          page = idx + 1;
        }
      } catch {
        page = null;
      }

      const children: OutlineNode[] = item.items?.length
        ? await Promise.all(item.items.map((child) => resolveNode(child)))
        : [];

      return {
        title: item.title || '—',
        page,
        children
      };
    };

    return Promise.all(raw.map((node) => resolveNode(node)));
  }

  async getPageText(pageNum: number): Promise<string> {
    const cached = this.pageTextCache.get(pageNum);
    if (cached !== undefined) return cached;
    if (!this.doc) return '';

    const page = await this.doc.getPage(pageNum);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    this.pageTextCache.set(pageNum, text);
    return text;
  }

  async searchDocument(
    query: string,
    onProgress?: (current: number, total: number) => void,
    signal?: { cancelled: boolean }
  ): Promise<SearchMatch[]> {
    if (!this.doc) return [];
    const normalized = query.trim().toLowerCase();
    if (normalized.length < 2) return [];

    const matches: SearchMatch[] = [];
    const total = this.doc.numPages;

    for (let page = 1; page <= total; page++) {
      if (signal?.cancelled) return matches;
      onProgress?.(page, total);

      const text = await this.getPageText(page);
      const lower = text.toLowerCase();
      let idx = lower.indexOf(normalized);

      while (idx !== -1) {
        const start = Math.max(0, idx - 36);
        const end = Math.min(text.length, idx + normalized.length + 48);
        const prefix = start > 0 ? '…' : '';
        const suffix = end < text.length ? '…' : '';
        matches.push({
          page,
          snippet: prefix + text.slice(start, end) + suffix,
          matchIndex: idx
        });
        if (matches.length >= 150) return matches;
        idx = lower.indexOf(normalized, idx + normalized.length);
      }
    }

    return matches;
  }
}
