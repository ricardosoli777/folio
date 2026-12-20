import { t } from '../i18n';
import type { PdfEngine } from '../pdfEngine';
import type {
  AppearanceSettings,
  BookHighlight,
  HighlightColor,
  ReflowBlock,
  ViewMode,
  ZoomMode
} from '../types';
import { BookPaginator, type BookLeaf } from './bookPaginator';

export interface ReaderControllerOptions {
  engine: PdfEngine;
  getSettings: () => AppearanceSettings;
  onPageChange: (
    page: number,
    numPages: number,
    leafIndex?: number,
    totalLeaves?: number
  ) => void;
  onToggleImmersive: () => void;
  onAdjustFontSize: (delta: number) => void;
  onToggleEngine: () => void;
  onRequestSearch: () => void;
  onRequestMarkStopped: () => void;
  onRequestFullscreen: () => void;
  resolveReflowBlocks?: (
    pageNum: number,
    blocks: ReflowBlock[],
    signal: AbortSignal
  ) => Promise<ReflowBlock[]>;
  isReflowPageInstant?: (pageNum: number) => boolean;
  onAfterReflowPage?: (pageNum: number) => void;
  onManualNavigation?: () => void;
  onZoomChange?: (percent: number, isCustom: boolean) => void;
  getHighlightsForPage?: (page: number) => BookHighlight[];
  onHighlightClick?: (highlight: BookHighlight) => void;
  onQuickHighlightTap?: (text: string, page: number) => void;
}

interface PageSlot {
  page: number;
  sheet: HTMLElement;
  canvas: HTMLCanvasElement;
  textLayer: HTMLElement;
  renderedScale: number | null;
}

type TurnDirection = 'next' | 'prev' | 'none';

export class ReaderController {
  private engine: PdfEngine;
  private getSettings: () => AppearanceSettings;
  private onPageChange: ReaderControllerOptions['onPageChange'];
  private onToggleImmersive: () => void;
  private onAdjustFontSize: (delta: number) => void;
  private onToggleEngine: () => void;
  private onRequestSearch: () => void;
  private onRequestMarkStopped: () => void;
  private onRequestFullscreen: () => void;
  private resolveReflowBlocks?: (
    pageNum: number,
    blocks: ReflowBlock[],
    signal: AbortSignal
  ) => Promise<ReflowBlock[]>;
  private isReflowPageInstant?: (pageNum: number) => boolean;
  private onAfterReflowPage?: (pageNum: number) => void;
  private onManualNavigation?: () => void;
  private onZoomChange?: (percent: number, isCustom: boolean) => void;
  private getHighlightsForPage?: (page: number) => BookHighlight[];
  private onHighlightClick?: (highlight: BookHighlight) => void;
  private onQuickHighlightTap?: (text: string, page: number) => void;
  private highlighterModeActive = false;

  private scrollEl = document.getElementById('reader-scroll')!;
  private containerEl = document.getElementById('pages-container')!;
  private stageEl = document.getElementById('reader-stage')!;

  private paginator = new BookPaginator();
  private docKind: 'pdf' | 'word' = 'pdf';
  private wordBlocks: ReflowBlock[] = [];
  private numPages = 0;
  private currentPage = 1;
  private currentLeafIndex = 0;
  private currentLeaves: BookLeaf[] = [];
  private viewMode: ViewMode = 'single';
  private zoomMode: ZoomMode = 'fit-page';
  private customScale = 1;
  private isCurrentVisualPage = false;
  private activeZoomScrollEl: HTMLElement | null = null;

  private bookStageEl: HTMLElement | null = null;
  private activeLeafEl: HTMLElement | null = null;
  private activeTurnCleanup: (() => void) | null = null;

  private slots = new Map<number, PageSlot>();
  private observer: IntersectionObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private renderGeneration = 0;
  private activeReflowAbort: AbortController | null = null;
  private scrollTrackRaf: number | null = null;
  private resizeDebounce: number | null = null;
  private lastTapTime = 0;
  private pinchStartDist = 0;
  private pinchBaseScale = 1;
  private isPinching = false;

  constructor(options: ReaderControllerOptions) {
    this.engine = options.engine;
    this.getSettings = options.getSettings;
    this.onPageChange = options.onPageChange;
    this.onToggleImmersive = options.onToggleImmersive;
    this.onAdjustFontSize = options.onAdjustFontSize;
    this.onToggleEngine = options.onToggleEngine;
    this.onRequestSearch = options.onRequestSearch;
    this.onRequestMarkStopped = options.onRequestMarkStopped;
    this.onRequestFullscreen = options.onRequestFullscreen;
    this.resolveReflowBlocks = options.resolveReflowBlocks;
    this.isReflowPageInstant = options.isReflowPageInstant;
    this.onAfterReflowPage = options.onAfterReflowPage;
    this.onManualNavigation = options.onManualNavigation;
    this.onZoomChange = options.onZoomChange;
    this.getHighlightsForPage = options.getHighlightsForPage;
    this.onHighlightClick = options.onHighlightClick;
    this.onQuickHighlightTap = options.onQuickHighlightTap;

    this.bindInteractions();
  }

  setHighlighterMode(active: boolean, color: HighlightColor): void {
    this.highlighterModeActive = active;
    this.scrollEl.classList.toggle('is-highlighter-mode', active);
    this.scrollEl.dataset.hlColor = color;
  }

  get page(): number {
    return this.currentPage;
  }

  get total(): number {
    return this.numPages;
  }

  async openDocument(
    numPages: number,
    startPage: number,
    viewMode: ViewMode,
    zoomMode: ZoomMode,
    customScale: number
  ): Promise<void> {
    this.docKind = 'pdf';
    this.wordBlocks = [];
    this.numPages = numPages;
    this.currentPage = Math.max(1, Math.min(numPages, startPage));
    this.currentLeafIndex = 0;
    this.currentLeaves = [];
    this.paginator.clearCache();
    this.viewMode = viewMode;
    this.zoomMode = zoomMode;
    this.customScale = customScale;

    await this.rebuildLayout(this.currentPage, 0, 'none');
  }

  openWordDocument(blocks: ReflowBlock[], startPage = 1): number {
    this.docKind = 'word';
    this.wordBlocks = blocks;
    this.paginator.clearCache();
    this.scrollEl.classList.remove('engine-pdf');
    this.scrollEl.classList.add('book-paginated');
    this.containerEl.className = 'pages-container reflow-mode';

    const stage = this.ensureBookStage();
    const box = this.measureReflowLeafBox(stage);
    const settings = this.getSettings();
    const fontKey = `word:${settings.fontFamily}:${settings.fontSize}:${settings.lineHeight}:${settings.pageMargin}:${settings.textAlign}:${settings.paragraphSpacing}`;

    const leaves = this.paginator.paginate(1, blocks, box.width, box.height, fontKey);
    this.currentLeaves = leaves;
    this.numPages = Math.max(1, leaves.length);
    this.currentPage = Math.max(1, Math.min(this.numPages, startPage));
    this.currentLeafIndex = this.currentPage - 1;

    this.renderWordLeaf(this.currentLeafIndex, 'none');
    return this.numPages;
  }

  clear(): void {
    this.renderGeneration++;
    this.abortActiveReflow();
    this.finishPendingTurn();
    this.observer?.disconnect();
    this.observer = null;
    this.slots.clear();
    this.paginator.clearCache();
    this.bookStageEl = null;
    this.activeLeafEl = null;
    this.containerEl.innerHTML = '';
    this.docKind = 'pdf';
    this.wordBlocks = [];
    this.numPages = 0;
    this.currentPage = 1;
    this.currentLeafIndex = 0;
    this.currentLeaves = [];
    this.scrollEl.classList.remove('book-paginated', 'engine-pdf');
  }

  async refreshForSettingsChange(changedKeys: Array<keyof AppearanceSettings>): Promise<void> {
    if (this.numPages === 0) return;

    const settings = this.getSettings();
    if (this.docKind === 'word') {
      if (
        changedKeys.includes('fontSize') ||
        changedKeys.includes('fontFamily') ||
        changedKeys.includes('lineHeight') ||
        changedKeys.includes('pageMargin') ||
        changedKeys.includes('textAlign') ||
        changedKeys.includes('paragraphSpacing')
      ) {
        this.repaginateWordPreservingRatio();
      }
      return;
    }

    const needsFullRebuild =
      changedKeys.includes('readingEngine') ||
      changedKeys.includes('viewMode') ||
      changedKeys.includes('zoomMode') ||
      changedKeys.includes('customScale');

    if (needsFullRebuild) {
      this.viewMode = settings.viewMode;
      this.zoomMode = settings.zoomMode;
      this.customScale = settings.customScale;
      await this.rebuildLayout(this.currentPage, 0, 'none');
      return;
    }

    if (
      settings.readingEngine === 'reflow' &&
      (changedKeys.includes('fontSize') ||
        changedKeys.includes('fontFamily') ||
        changedKeys.includes('lineHeight') ||
        changedKeys.includes('pageMargin') ||
        changedKeys.includes('textAlign') ||
        changedKeys.includes('paragraphSpacing'))
    ) {
      const ratio =
        this.currentLeaves.length > 1
          ? this.currentLeafIndex / Math.max(1, this.currentLeaves.length)
          : 0;
      this.paginator.clearCache();
      await this.renderReflowPage(this.currentPage, ratio, 'none');
    }
  }

  async goToPage(page: number, direction: TurnDirection = 'none'): Promise<void> {
    if (this.numPages === 0) return;
    this.onManualNavigation?.();
    const target = Math.max(1, Math.min(this.numPages, Math.round(page)));

    if (this.docKind === 'word') {
      const dir =
        direction !== 'none'
          ? direction
          : target > this.currentPage
            ? 'next'
            : target < this.currentPage
              ? 'prev'
              : 'none';
      this.renderWordLeaf(target - 1, dir);
      return;
    }

    this.currentPage = target;

    const settings = this.getSettings();
    if (settings.readingEngine === 'reflow') {
      await this.renderReflowPage(target, 0, direction);
      return;
    }

    if (this.effectivePdfViewMode() === 'scroll') {
      this.onPageChange(target, this.numPages, 0, 1);
      const slot = this.slots.get(target);
      if (slot) {
        slot.sheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        await this.rebuildLayout(target, 0, 'none');
      }
    } else {
      await this.rebuildLayout(target, 0, direction);
    }
  }

  stepPage(delta: number): void {
    if (this.numPages === 0) return;
    this.onManualNavigation?.();
    const direction: TurnDirection = delta > 0 ? 'next' : 'prev';

    if (this.docKind === 'word') {
      const nextLeaf = this.currentLeafIndex + delta;
      if (nextLeaf >= 0 && nextLeaf < this.numPages) {
        this.renderWordLeaf(nextLeaf, direction);
      }
      return;
    }

    const settings = this.getSettings();
    if (settings.readingEngine === 'reflow') {
      if (delta > 0) {
        if (this.currentLeafIndex + 1 < this.currentLeaves.length) {
          void this.renderReflowPage(
            this.currentPage,
            this.currentLeafIndex + 1,
            'next',
            true
          );
          return;
        }
        if (this.currentPage < this.numPages) {
          void this.renderReflowPage(this.currentPage + 1, 0, 'next', true);
        }
      } else {
        if (this.currentLeafIndex > 0) {
          void this.renderReflowPage(
            this.currentPage,
            this.currentLeafIndex - 1,
            'prev',
            true
          );
          return;
        }
        if (this.currentPage > 1) {
          void this.renderReflowPage(this.currentPage - 1, 1, 'prev', false);
        }
      }
      return;
    }

    if (this.effectivePdfViewMode() === 'spread') {
      const pair = this.getSpreadPages(this.currentPage);
      const next = delta > 0 ? pair[pair.length - 1] + 1 : Math.max(1, pair[0] - 2);
      if (next !== this.currentPage && next >= 1 && next <= this.numPages) {
        void this.goToPage(next, direction);
      }
      return;
    }

    const nextPage = this.currentPage + delta;
    if (nextPage >= 1 && nextPage <= this.numPages) {
      void this.goToPage(nextPage, direction);
    }
  }

  get zoomPercent(): number {
    return Math.round(this.customScale * 100);
  }

  get isVisualReflowPage(): boolean {
    return this.isCurrentVisualPage;
  }

  private emitZoomChange(): void {
    this.onZoomChange?.(Math.round(this.customScale * 100), this.zoomMode === 'custom');
  }

  private isOverflowingZoom(): boolean {
    const el = this.activeZoomScrollEl;
    if (!el || !el.isConnected) return false;
    return el.scrollWidth > el.clientWidth + 4 || el.scrollHeight > el.clientHeight + 4;
  }

  private isHorizontallyOverflowingZoom(): boolean {
    const el = this.activeZoomScrollEl;
    if (!el || !el.isConnected) return false;
    return this.zoomMode === 'custom' && el.scrollWidth > el.clientWidth + 4;
  }

  resetZoom(): void {
    if (this.numPages === 0 || this.docKind !== 'pdf') return;
    this.zoomMode = 'fit-page';
    void this.rebuildLayout(this.currentPage, 0, 'none');
  }

  zoomPdf(factor: number): void {
    if (this.numPages === 0 || this.docKind !== 'pdf') return;
    const base = Number.isFinite(this.customScale) && this.customScale > 0 ? this.customScale : 1;
    const next = Math.max(0.35, Math.min(4.0, Number((base * factor).toFixed(3))));
    this.zoomMode = 'custom';
    this.customScale = next;
    void this.rebuildLayout(this.currentPage, 0, 'none');
  }

  adjustZoom(factor: number): void {
    const settings = this.getSettings();
    if (this.docKind === 'word' || (settings.readingEngine === 'reflow' && !this.isCurrentVisualPage)) {
      this.onAdjustFontSize(factor > 1 ? 1 : -1);
      return;
    }
    this.zoomPdf(factor);
  }

  async reloadCurrentView(): Promise<void> {
    if (this.numPages === 0) return;
    this.paginator.clearCache();
    await this.rebuildLayout(this.currentPage, 0, 'none');
  }

  private hasSpeakableText(text: string): boolean {
    return /[\p{L}\p{N}]/u.test(text);
  }

  async getCurrentPageSpeakableBlocks(): Promise<Array<{ idx: number; text: string }>> {
    if (this.numPages === 0) return [];
    const activeLeaf = this.containerEl.querySelector<HTMLElement>('.reflow-leaf.active-leaf') ??
      this.activeLeafEl;
    if (activeLeaf) {
      if (activeLeaf.querySelector('.reflow-empty-box, .reflow-image-wrap')) {
        return [];
      }
      const domBlocks = Array.from(activeLeaf.querySelectorAll<HTMLElement>('[data-tts-idx]'));
      if (domBlocks.length > 0) {
        return domBlocks
          .map((el) => ({
            idx: Number(el.dataset.ttsIdx || 0),
            text: (el.textContent || '').replace(/\s+/g, ' ').trim()
          }))
          .filter((item) => this.hasSpeakableText(item.text));
      }
    }

    if (this.docKind === 'word') {
      const leaf = this.currentLeaves[this.currentLeafIndex];
      if (!leaf) return [];
      return leaf.blocks
        .map((b, idx) => ({ idx, text: b.text.replace(/\s+/g, ' ').trim() }))
        .filter((item) => this.hasSpeakableText(item.text));
    }

    const data = await this.engine.extractPageFlowBlocks(this.currentPage, true);
    if (data.isImageOnly) return [];
    return data.blocks
      .map((b, idx) => ({ idx, text: b.text.replace(/\s+/g, ' ').trim() }))
      .filter((item) => this.hasSpeakableText(item.text));
  }

  async getCurrentPagePlainText(): Promise<string> {
    const blocks = await this.getCurrentPageSpeakableBlocks();
    return blocks.map((b) => b.text).join('\n\n');
  }

  highlightTtsBlock(idx: number | null): void {
    this.containerEl.querySelectorAll<HTMLElement>('.tts-speaking').forEach((el) => {
      el.classList.remove('tts-speaking');
    });
    if (idx === null) return;
    const scope =
      this.activeLeafEl && this.activeLeafEl.isConnected ? this.activeLeafEl : this.containerEl;
    const target = scope.querySelector<HTMLElement>(`[data-tts-idx="${idx}"]`);
    target?.classList.add('tts-speaking');
  }

  async advanceOneStepForTts(): Promise<boolean> {
    if (this.numPages === 0) return false;

    if (this.docKind === 'word') {
      const nextLeaf = this.currentLeafIndex + 1;
      if (nextLeaf < this.numPages) {
        this.renderWordLeaf(nextLeaf, 'next');
        return true;
      }
      return false;
    }

    const settings = this.getSettings();
    if (settings.readingEngine === 'reflow') {
      if (this.currentLeafIndex + 1 < this.currentLeaves.length) {
        await this.renderReflowPage(this.currentPage, this.currentLeafIndex + 1, 'next', true);
        return true;
      }
      if (this.currentPage < this.numPages) {
        await this.renderReflowPage(this.currentPage + 1, 0, 'next', true);
        return true;
      }
      return false;
    }

    if (this.effectivePdfViewMode() === 'spread') {
      const pair = this.getSpreadPages(this.currentPage);
      const next = pair[pair.length - 1] + 1;
      if (next >= 1 && next <= this.numPages) {
        this.currentPage = next;
        await this.rebuildLayout(next, 0, 'next');
        return true;
      }
      return false;
    }

    if (this.currentPage < this.numPages) {
      const next = this.currentPage + 1;
      this.currentPage = next;
      if (this.effectivePdfViewMode() === 'scroll') {
        this.onPageChange(next, this.numPages, 0, 1);
        const slot = this.slots.get(next);
        if (slot) {
          slot.sheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          await this.rebuildLayout(next, 0, 'none');
        }
      } else {
        await this.rebuildLayout(next, 0, 'next');
      }
      return true;
    }

    return false;
  }

  async retreatOneStepForTts(): Promise<boolean> {
    if (this.numPages === 0) return false;

    if (this.docKind === 'word') {
      const prevLeaf = this.currentLeafIndex - 1;
      if (prevLeaf >= 0) {
        this.renderWordLeaf(prevLeaf, 'prev');
        return true;
      }
      return false;
    }

    const settings = this.getSettings();
    if (settings.readingEngine === 'reflow') {
      if (this.currentLeafIndex > 0) {
        await this.renderReflowPage(this.currentPage, this.currentLeafIndex - 1, 'prev', true);
        return true;
      }
      if (this.currentPage > 1) {
        await this.renderReflowPage(this.currentPage - 1, 0, 'prev', true);
        return true;
      }
      return false;
    }

    if (this.effectivePdfViewMode() === 'spread') {
      const pair = this.getSpreadPages(this.currentPage);
      const prev = Math.max(1, pair[0] - 2);
      if (prev !== this.currentPage && prev >= 1) {
        this.currentPage = prev;
        await this.rebuildLayout(prev, 0, 'prev');
        return true;
      }
      return false;
    }

    if (this.currentPage > 1) {
      const prev = this.currentPage - 1;
      this.currentPage = prev;
      if (this.effectivePdfViewMode() === 'scroll') {
        this.onPageChange(prev, this.numPages, 0, 1);
        const slot = this.slots.get(prev);
        if (slot) {
          slot.sheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          await this.rebuildLayout(prev, 0, 'none');
        }
      } else {
        await this.rebuildLayout(prev, 0, 'prev');
      }
      return true;
    }

    return false;
  }

  async peekNextStepSpeakableBlocks(): Promise<Array<{ idx: number; text: string }>> {
    if (this.numPages === 0) return [];

    if (this.docKind === 'word') {
      const nextLeaf = this.currentLeaves[this.currentLeafIndex + 1];
      if (!nextLeaf) return [];
      return nextLeaf.blocks
        .map((b, idx) => ({ idx, text: b.text.replace(/\s+/g, ' ').trim() }))
        .filter((item) => this.hasSpeakableText(item.text));
    }

    const settings = this.getSettings();
    if (settings.readingEngine === 'reflow' && this.currentLeafIndex + 1 < this.currentLeaves.length) {
      const nextLeaf = this.currentLeaves[this.currentLeafIndex + 1];
      return nextLeaf.blocks
        .map((b, idx) => ({ idx, text: b.text.replace(/\s+/g, ' ').trim() }))
        .filter((item) => this.hasSpeakableText(item.text));
    }

    let nextPage = this.currentPage + 1;
    if (this.effectivePdfViewMode() === 'spread') {
      const pair = this.getSpreadPages(this.currentPage);
      nextPage = pair[pair.length - 1] + 1;
    }

    if (nextPage < 1 || nextPage > this.numPages) return [];

    const data = await this.engine.extractPageFlowBlocks(nextPage, true);
    if (data.isImageOnly) return [];
    const blocks =
      settings.readingEngine === 'reflow' && this.resolveReflowBlocks
        ? await this.resolveReflowBlocks(nextPage, data.blocks, new AbortController().signal)
        : data.blocks;

    return blocks
      .map((b, idx) => ({ idx, text: b.text.replace(/\s+/g, ' ').trim() }))
      .filter((item) => this.hasSpeakableText(item.text));
  }

  private repaginateWordPreservingRatio(): void {
    const ratio = this.numPages > 1 ? this.currentLeafIndex / Math.max(1, this.numPages) : 0;
    const stage = this.ensureBookStage();
    const box = this.measureReflowLeafBox(stage);
    const settings = this.getSettings();
    const fontKey = `word:${settings.fontFamily}:${settings.fontSize}:${settings.lineHeight}:${settings.pageMargin}:${settings.textAlign}:${settings.paragraphSpacing}`;
    this.paginator.clearCache();

    const leaves = this.paginator.paginate(1, this.wordBlocks, box.width, box.height, fontKey);
    this.currentLeaves = leaves;
    this.numPages = Math.max(1, leaves.length);
    const targetIdx = Math.max(0, Math.min(this.numPages - 1, Math.round(ratio * this.numPages)));
    this.renderWordLeaf(targetIdx, 'none');
  }

  private appendHighlightedText(el: HTMLElement, text: string, pageNum: number): void {
    const highlights = this.getHighlightsForPage?.(pageNum) ?? [];
    if (!highlights.length || !text) {
      el.textContent = text;
      return;
    }

    const lower = text.toLowerCase();
    interface Span {
      start: number;
      end: number;
      hl: BookHighlight;
    }
    const spans: Span[] = [];
    for (const hl of highlights) {
      const needle = hl.text.replace(/\s+/g, ' ').trim();
      if (needle.length < 2) continue;
      let idx = lower.indexOf(needle.toLowerCase());
      if (idx === -1 && needle.length > 40) {
        idx = lower.indexOf(needle.slice(0, 40).toLowerCase());
        if (idx !== -1) {
          spans.push({ start: idx, end: Math.min(text.length, idx + needle.length), hl });
          continue;
        }
      }
      if (idx !== -1) {
        spans.push({ start: idx, end: Math.min(text.length, idx + needle.length), hl });
      }
    }

    if (!spans.length) {
      el.textContent = text;
      return;
    }

    spans.sort((a, b) => a.start - b.start || b.end - a.end);
    const merged: Span[] = [];
    let cursor = 0;
    for (const s of spans) {
      if (s.start < cursor) continue;
      merged.push(s);
      cursor = s.end;
    }

    el.textContent = '';
    let pos = 0;
    for (const s of merged) {
      if (s.start > pos) {
        el.appendChild(document.createTextNode(text.slice(pos, s.start)));
      }
      const mark = document.createElement('mark');
      mark.className = `folio-hl folio-hl-${s.hl.color}`;
      mark.dataset.hlId = s.hl.id;
      if (s.hl.note) {
        mark.title = s.hl.note;
        mark.classList.add('has-note');
      }
      mark.textContent = text.slice(s.start, s.end);
      mark.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onHighlightClick?.(s.hl);
      });
      el.appendChild(mark);
      pos = s.end;
    }
    if (pos < text.length) {
      el.appendChild(document.createTextNode(text.slice(pos)));
    }
  }

  refreshCurrentReflowHighlights(): void {
    if (this.numPages === 0) return;
    if (this.docKind === 'word') {
      this.renderWordLeaf(this.currentLeafIndex, 'none');
      return;
    }
    if (this.getSettings().readingEngine === 'reflow' && !this.isCurrentVisualPage) {
      const ratio =
        this.currentLeaves.length > 1
          ? this.currentLeafIndex / Math.max(1, this.currentLeaves.length)
          : 0;
      void this.renderReflowPage(this.currentPage, ratio, 'none');
      return;
    }
    // Refresh overlays on all mounted PDF Original / visual sheets
    this.scrollEl.querySelectorAll<HTMLElement>('.page-sheet').forEach((sheet) => {
      const pageNum = Number(sheet.dataset.page || this.currentPage);
      const textLayer = sheet.querySelector<HTMLElement>('.textLayer');
      if (textLayer && pageNum >= 1) {
        this.renderPdfPageHighlights(sheet, textLayer, pageNum);
      }
    });
  }

  private renderPdfPageHighlights(
    sheet: HTMLElement,
    textLayer: HTMLElement,
    pageNum: number
  ): void {
    const hlLayer = sheet.querySelector<HTMLElement>('.pdf-hl-layer');
    if (!hlLayer) return;
    hlLayer.innerHTML = '';

    const highlights = this.getHighlightsForPage?.(pageNum) ?? [];
    if (!highlights.length) return;

    const sheetRect = sheet.getBoundingClientRect();
    if (sheetRect.width < 10 || sheetRect.height < 10) return;

    const walker = document.createTreeWalker(textLayer, NodeFilter.SHOW_TEXT);
    const flatChars: string[] = [];
    const charMap: Array<{ node: Text; offset: number } | null> = [];
    let lastWasSpace = true;

    let currentNode = walker.nextNode();
    while (currentNode) {
      const textNode = currentNode as Text;
      const val = textNode.nodeValue ?? '';
      let emittedInNode = false;
      for (let i = 0; i < val.length; i++) {
        const ch = val[i];
        if (ch === '\u00AD') continue;
        if (/\s/.test(ch)) {
          if (!lastWasSpace) {
            flatChars.push(' ');
            charMap.push({ node: textNode, offset: i });
            lastWasSpace = true;
          }
        } else {
          flatChars.push(ch);
          charMap.push({ node: textNode, offset: i });
          lastWasSpace = false;
          emittedInNode = true;
        }
      }
      if (emittedInNode && !lastWasSpace) {
        flatChars.push(' ');
        charMap.push(null);
        lastWasSpace = true;
      }
      currentNode = walker.nextNode();
    }

    const flatLower = flatChars.join('').toLowerCase();
    if (!flatLower.trim()) return;

    for (const hl of highlights) {
      const needle = hl.text.replace(/\u00AD/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (needle.length < 2) continue;

      let idx = flatLower.indexOf(needle);
      if (idx === -1 && needle.length > 40) {
        idx = flatLower.indexOf(needle.slice(0, 40));
      }
      if (idx === -1) continue;

      let startPos = idx;
      const endLimit = Math.min(charMap.length - 1, idx + needle.length - 1);
      while (startPos <= endLimit && !charMap[startPos]) startPos++;
      let endPos = endLimit;
      while (endPos >= startPos && !charMap[endPos]) endPos--;

      const startEntry = charMap[startPos];
      const endEntry = charMap[endPos];
      if (!startEntry || !endEntry) continue;

      let rects: DOMRect[] = [];
      try {
        const range = document.createRange();
        range.setStart(startEntry.node, startEntry.offset);
        range.setEnd(endEntry.node, Math.min(endEntry.node.length, endEntry.offset + 1));
        rects = Array.from(range.getClientRects());
      } catch {
        continue;
      }

      for (const r of rects) {
        if (r.width < 2 || r.height < 2) continue;
        const rectEl = document.createElement('div');
        rectEl.className = `pdf-hl-rect folio-hl-${hl.color}${hl.note ? ' has-note' : ''}`;
        rectEl.dataset.hlId = hl.id;
        rectEl.dataset.hlPage = String(pageNum);
        rectEl.style.left = `${((r.left - sheetRect.left) / sheetRect.width) * 100}%`;
        rectEl.style.top = `${((r.top - sheetRect.top) / sheetRect.height) * 100}%`;
        rectEl.style.width = `${(r.width / sheetRect.width) * 100}%`;
        rectEl.style.height = `${(r.height / sheetRect.height) * 100}%`;
        hlLayer.appendChild(rectEl);
      }
    }
  }

  private findPdfHighlightAtPoint(x: number, y: number): BookHighlight | null {
    const rects = this.scrollEl.querySelectorAll<HTMLElement>('.pdf-hl-rect');
    for (let i = rects.length - 1; i >= 0; i--) {
      const el = rects[i];
      const r = el.getBoundingClientRect();
      if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2) {
        const hlId = el.dataset.hlId;
        const pageNum = Number(el.dataset.hlPage || this.currentPage);
        if (!hlId) continue;
        const list = this.getHighlightsForPage?.(pageNum) ?? [];
        const match = list.find((h) => h.id === hlId);
        if (match) return match;
      }
    }
    return null;
  }

  private extractSentenceAtPoint(
    x: number,
    y: number,
    target: HTMLElement
  ): { text: string; page: number } | null {
    const sliceSentence = (fullText: string, offset: number): string => {
      const normalized = fullText.replace(/\r\n?/g, '\n');
      if (!normalized.trim()) return '';
      const clamped = Math.max(0, Math.min(normalized.length, offset));

      let start = clamped;
      while (start > 0) {
        const prev = normalized[start - 1];
        if (prev === '\n') break;
        if (
          (prev === '.' || prev === '!' || prev === '?' || prev === '\u2026') &&
          start < normalized.length &&
          /\s/.test(normalized[start])
        ) {
          break;
        }
        start--;
      }

      let end = clamped;
      while (end < normalized.length) {
        const ch = normalized[end];
        if (ch === '\n') break;
        if (ch === '.' || ch === '!' || ch === '?' || ch === '\u2026') {
          end++;
          break;
        }
        end++;
      }

      let slice = normalized.slice(start, end).replace(/\s+/g, ' ').trim();
      if (slice.length > 480) {
        const rel = Math.max(0, clamped - start);
        const wStart = Math.max(0, rel - 200);
        const wEnd = Math.min(normalized.length - start, rel + 220);
        slice = normalized
          .slice(start + wStart, start + wEnd)
          .replace(/^\S*\s+/, '')
          .replace(/\s+\S*$/, '')
          .replace(/\s+/g, ' ')
          .trim();
      }
      return slice;
    };

    const blockEl = target.closest<HTMLElement>(
      '.reflow-para, .reflow-heading, .reflow-quote, .word-page p, .word-page h1, .word-page h2, .word-page h3, .word-page h4, .word-page li, .word-page blockquote'
    );
    if (blockEl) {
      const fullText = blockEl.textContent ?? '';
      let offset = Math.floor(fullText.length / 2);
      try {
        const docAny = document as unknown as {
          caretRangeFromPoint?: (px: number, py: number) => Range | null;
          caretPositionFromPoint?: (
            px: number,
            py: number
          ) => { offsetNode: Node; offset: number } | null;
        };
        let caretNode: Node | null = null;
        let caretOffset = 0;
        if (typeof docAny.caretRangeFromPoint === 'function') {
          const r = docAny.caretRangeFromPoint(x, y);
          if (r && blockEl.contains(r.startContainer)) {
            caretNode = r.startContainer;
            caretOffset = r.startOffset;
          }
        } else if (typeof docAny.caretPositionFromPoint === 'function') {
          const pos = docAny.caretPositionFromPoint(x, y);
          if (pos && blockEl.contains(pos.offsetNode)) {
            caretNode = pos.offsetNode;
            caretOffset = pos.offset;
          }
        }
        if (caretNode) {
          const pre = document.createRange();
          pre.selectNodeContents(blockEl);
          pre.setEnd(caretNode, caretOffset);
          offset = pre.toString().length;
        }
      } catch {
        // use midpoint fallback
      }
      const text = sliceSentence(fullText, offset);
      return text.length >= 2 ? { text, page: this.currentPage } : null;
    }

    const sheet = target.closest<HTMLElement>('.page-sheet');
    const textLayer = sheet?.querySelector<HTMLElement>('.textLayer');
    if (sheet && textLayer) {
      const spans = Array.from(textLayer.querySelectorAll<HTMLElement>('span')).filter((s) =>
        Boolean(s.textContent && s.textContent.trim())
      );
      if (spans.length === 0) return null;

      let clickedSpan: HTMLElement | null = target.closest<HTMLElement>('.textLayer span');
      if (!clickedSpan || !spans.includes(clickedSpan)) {
        let bestDist = 24;
        for (const s of spans) {
          const r = s.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
          const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
          const d = Math.hypot(dx, dy);
          if (d < bestDist) {
            bestDist = d;
            clickedSpan = s;
          }
        }
      }
      if (!clickedSpan) return null;

      let joined = '';
      let targetOffset = 0;
      let targetLen = 0;
      for (const s of spans) {
        const piece = (s.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (!piece) continue;
        if (joined) joined += ' ';
        if (s === clickedSpan) {
          targetOffset = joined.length;
          targetLen = piece.length;
        }
        joined += piece;
      }

      const text = sliceSentence(joined, targetOffset + Math.floor(targetLen / 2));
      const page = Number(sheet.dataset.page || this.currentPage);
      return text.length >= 2 ? { text, page } : null;
    }

    return null;
  }

  async getSurroundingTextForRecap(maxChars = 5500): Promise<string> {
    if (this.numPages === 0) return '';
    const parts: string[] = [];
    let len = 0;

    if (this.docKind === 'word') {
      const startPage = Math.max(0, this.currentLeafIndex - 3);
      for (let i = startPage; i <= this.currentLeafIndex && len < maxChars; i++) {
        const leaf = this.currentLeaves[i];
        if (!leaf) continue;
        const txt = leaf.blocks.map((b) => b.text).join('\n');
        if (txt.trim()) {
          const chunk = `[Pág. ${i + 1}]\n${txt.trim()}`;
          parts.push(chunk);
          len += chunk.length;
        }
      }
      return parts.join('\n\n').slice(0, maxChars);
    }

    const startPage = Math.max(1, this.currentPage - 2);
    for (let p = startPage; p <= this.currentPage && len < maxChars; p++) {
      try {
        const data = await this.engine.extractPageFlowBlocks(p);
        const txt = data.blocks.map((b) => b.text).join('\n').trim();
        if (txt) {
          const chunk = `[Pág. ${p}]\n${txt}`;
          parts.push(chunk);
          len += chunk.length;
        }
      } catch {
        // ignore unreadable page
      }
    }
    return parts.join('\n\n').slice(0, maxChars);
  }

  getWordOutlinePageForBlockIndex(blockIndex: number): number {
    if (!this.wordBlocks.length || !this.currentLeaves.length) return 1;
    const ratio = Math.max(0, Math.min(0.999, blockIndex / Math.max(1, this.wordBlocks.length)));
    return Math.max(1, Math.min(this.numPages, Math.floor(ratio * this.numPages) + 1));
  }

  private renderWordLeaf(leafIdx: number, direction: TurnDirection): void {
    this.ensureBookStage();
    const safeIdx = Math.max(0, Math.min(Math.max(0, this.currentLeaves.length - 1), leafIdx));
    this.currentLeafIndex = safeIdx;
    this.currentPage = safeIdx + 1;

    const leafEl = this.createLeafShell('reflow-leaf');
    const column = document.createElement('div');
    column.className = 'reflow-leaf-column';
    const body = document.createElement('div');
    body.className = 'reflow-leaf-body';

    const leafData = this.currentLeaves[safeIdx];
    if (!leafData || leafData.blocks.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'reflow-empty-box';
      const p = document.createElement('p');
      p.textContent = t('wordEmptyDoc');
      emptyBox.appendChild(p);
      body.appendChild(emptyBox);
    } else {
      for (let blockIdx = 0; blockIdx < leafData.blocks.length; blockIdx++) {
        const block = leafData.blocks[blockIdx];
        if (block.kind === 'heading') {
          const h = document.createElement('h2');
          h.className = 'reflow-heading';
          h.dataset.ttsIdx = String(blockIdx);
          this.appendHighlightedText(h, block.text, this.currentPage);
          body.appendChild(h);
        } else if (block.kind === 'subheading') {
          const h = document.createElement('h3');
          h.className = 'reflow-subheading';
          h.dataset.ttsIdx = String(blockIdx);
          this.appendHighlightedText(h, block.text, this.currentPage);
          body.appendChild(h);
        } else {
          const p = document.createElement('p');
          p.className = block.continuation ? 'reflow-para continuation' : 'reflow-para';
          p.dataset.ttsIdx = String(blockIdx);
          this.appendHighlightedText(p, block.text, this.currentPage);
          body.appendChild(p);
        }
      }
    }

    column.append(body);
    leafEl.appendChild(column);

    this.mountLeafWithTurn(leafEl, direction);
    this.onPageChange(this.currentPage, this.numPages, 0, 1);
  }

  private effectivePdfViewMode(): ViewMode {
    if (this.viewMode === 'spread' && window.innerWidth < 900) {
      return 'single';
    }
    return this.viewMode;
  }

  private ensureBookStage(): HTMLElement {
    if (this.bookStageEl && this.bookStageEl.isConnected) {
      return this.bookStageEl;
    }

    this.containerEl.innerHTML = '';
    const stage = document.createElement('div');
    stage.className = 'book-stage';
    this.containerEl.appendChild(stage);

    this.bookStageEl = stage;
    this.activeLeafEl = null;
    return stage;
  }

  private finishPendingTurn(): void {
    if (this.activeTurnCleanup) {
      const cleanup = this.activeTurnCleanup;
      this.activeTurnCleanup = null;
      cleanup();
    }
  }

  private mountLeafWithTurn(nextLeaf: HTMLElement, direction: TurnDirection): void {
    const stage = this.bookStageEl;
    if (!stage) return;

    this.finishPendingTurn();
    const prevLeaf = this.activeLeafEl;

    if (!prevLeaf || !prevLeaf.isConnected || direction === 'none') {
      if (prevLeaf) prevLeaf.remove();
      nextLeaf.classList.add('active-leaf');
      stage.appendChild(nextLeaf);
      this.activeLeafEl = nextLeaf;
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      prevLeaf.remove();
      nextLeaf.classList.add('active-leaf');
      stage.appendChild(nextLeaf);
      this.activeLeafEl = nextLeaf;
      return;
    }

    const curlOverlay = document.createElement('div');
    curlOverlay.className = `page-curl-overlay ${direction === 'next' ? 'curl-next' : 'curl-prev'}`;
    const curlFold = document.createElement('div');
    curlFold.className = 'page-curl-fold';
    curlOverlay.appendChild(curlFold);

    if (direction === 'next') {
      nextLeaf.classList.add('under-leaf');
      stage.appendChild(nextLeaf);

      prevLeaf.classList.remove('active-leaf', 'under-leaf');
      prevLeaf.classList.add('peeling-next');
      stage.appendChild(prevLeaf);
      stage.appendChild(curlOverlay);

      this.activeLeafEl = nextLeaf;

      const finish = () => {
        if (this.activeTurnCleanup === finish) {
          this.activeTurnCleanup = null;
        }
        window.clearTimeout(fallbackTimer);
        prevLeaf.removeEventListener('animationend', finish);
        prevLeaf.remove();
        curlOverlay.remove();
        nextLeaf.classList.remove('under-leaf');
        nextLeaf.classList.add('active-leaf');
      };

      const fallbackTimer = window.setTimeout(finish, 520);
      prevLeaf.addEventListener('animationend', finish, { once: true });
      this.activeTurnCleanup = finish;
    } else {
      prevLeaf.classList.remove('active-leaf');
      prevLeaf.classList.add('under-leaf');

      nextLeaf.classList.add('peeling-prev');
      stage.appendChild(nextLeaf);
      stage.appendChild(curlOverlay);

      this.activeLeafEl = nextLeaf;

      const finish = () => {
        if (this.activeTurnCleanup === finish) {
          this.activeTurnCleanup = null;
        }
        window.clearTimeout(fallbackTimer);
        nextLeaf.removeEventListener('animationend', finish);
        prevLeaf.remove();
        curlOverlay.remove();
        nextLeaf.classList.remove('peeling-prev');
        nextLeaf.classList.add('active-leaf');
      };

      const fallbackTimer = window.setTimeout(finish, 500);
      nextLeaf.addEventListener('animationend', finish, { once: true });
      this.activeTurnCleanup = finish;
    }
  }

  private abortActiveReflow(): void {
    if (this.activeReflowAbort) {
      this.activeReflowAbort.abort();
      this.activeReflowAbort = null;
    }
  }

  private async rebuildLayout(
    targetPage: number,
    targetLeafOrRatio = 0,
    direction: TurnDirection = 'none'
  ): Promise<void> {
    const gen = ++this.renderGeneration;
    this.abortActiveReflow();
    this.observer?.disconnect();
    this.observer = null;
    this.slots.clear();

    if (this.numPages === 0) {
      this.containerEl.innerHTML = '';
      return;
    }

    const settings = this.getSettings();
    if (settings.readingEngine === 'reflow') {
      this.scrollEl.classList.remove('engine-pdf');
      this.scrollEl.classList.add('book-paginated');
      this.containerEl.className = 'pages-container reflow-mode';
      this.ensureBookStage();
      await this.renderReflowPage(targetPage, targetLeafOrRatio, direction, false, gen);
      return;
    }

    this.scrollEl.classList.add('engine-pdf');
    const mode = this.effectivePdfViewMode();
    if (mode === 'scroll') {
      this.finishPendingTurn();
      this.bookStageEl = null;
      this.activeLeafEl = null;
      this.containerEl.innerHTML = '';
      this.scrollEl.classList.remove('book-paginated');
      this.containerEl.className = 'pages-container pdf-mode mode-scroll';
      await this.buildScrollLayout(targetPage, gen);
    } else {
      this.scrollEl.classList.add('book-paginated');
      this.containerEl.className = `pages-container pdf-mode mode-${mode}`;
      const isSpread = mode === 'spread';
      this.ensureBookStage();
      const pages = isSpread ? this.getSpreadPages(targetPage) : [targetPage];
      await this.buildPaginatedPdfLeaf(pages, isSpread, direction, gen);
    }
  }

  private measureReflowLeafBox(stage: HTMLElement): { width: number; height: number } {
    const stageW = stage.clientWidth || window.innerWidth;
    const stageH = stage.clientHeight || window.innerHeight;

    const probeCol = document.createElement('div');
    probeCol.className = 'reflow-leaf-column';
    probeCol.style.position = 'fixed';
    probeCol.style.visibility = 'hidden';
    probeCol.style.pointerEvents = 'none';
    probeCol.style.width = `${stageW}px`;
    probeCol.style.height = `${stageH}px`;

    const probeBody = document.createElement('div');
    probeBody.className = 'reflow-leaf-body';
    probeCol.append(probeBody);
    document.body.appendChild(probeCol);

    const bodyRect = probeBody.getBoundingClientRect();
    probeCol.remove();

    return {
      width: Math.max(200, Math.floor(bodyRect.width)),
      height: Math.max(160, Math.floor(bodyRect.height))
    };
  }

  private createLeafShell(extraClass = ''): HTMLElement {
    const leaf = document.createElement('div');
    leaf.className = `book-leaf ${extraClass}`.trim();

    const warmth = document.createElement('div');
    warmth.className = 'paper-warmth-overlay';

    const grain = document.createElement('div');
    grain.className = 'paper-grain-overlay';

    leaf.append(warmth, grain);
    return leaf;
  }

  private async renderReflowPage(
    pageNum: number,
    leafIndexOrRatio = 0,
    direction: TurnDirection = 'none',
    isExactLeafIndex = false,
    genOverride?: number
  ): Promise<void> {
    const gen = genOverride ?? ++this.renderGeneration;
    this.abortActiveReflow();
    const abortController = new AbortController();
    this.activeReflowAbort = abortController;
    this.scrollEl.scrollTop = 0;

    const stage = this.ensureBookStage();
    const data = await this.engine.extractPageFlowBlocks(pageNum);
    if (gen !== this.renderGeneration || abortController.signal.aborted) return;

    this.currentPage = pageNum;
    const settings = this.getSettings();
    const box = this.measureReflowLeafBox(stage);
    const fontKey = `${settings.fontFamily}:${settings.fontSize}:${settings.lineHeight}:${settings.pageMargin}:${settings.textAlign}:${settings.paragraphSpacing}`;

    const leafEl = this.createLeafShell('reflow-leaf');
    const column = document.createElement('div');
    column.className = 'reflow-leaf-column';
    const body = document.createElement('div');
    body.className = 'reflow-leaf-body';

    if (data.isImageOnly) {
      this.isCurrentVisualPage = true;
      this.currentLeaves = [];
      this.currentLeafIndex = 0;

      column.className = 'reflow-leaf-column is-visual-page';
      const wrap = document.createElement('div');
      wrap.className = 'reflow-image-wrap';

      const dims = await this.engine.getPageDimensions(pageNum);
      if (gen !== this.renderGeneration || abortController.signal.aborted) return;

      const stageW = Math.max(220, (stage.clientWidth || window.innerWidth) - 36);
      const stageH = Math.max(200, (stage.clientHeight || window.innerHeight) - 44);
      const wScale = stageW / dims.width;
      const hScale = stageH / dims.height;
      const fitScale = Math.max(0.28, Math.min(wScale, hScale, 2.2));
      const scale = this.zoomMode === 'custom' ? this.customScale : fitScale;
      this.customScale = scale;
      wrap.classList.toggle('is-zoomed', this.zoomMode === 'custom' && scale > fitScale * 1.02);
      this.activeZoomScrollEl = wrap;

      const sheet = this.createPageSheet(
        pageNum,
        dims.width * scale,
        dims.height * scale,
        'visual-photo-sheet'
      );
      const canvas = sheet.querySelector('canvas')!;
      const textLayer = sheet.querySelector<HTMLElement>('.textLayer');

      wrap.appendChild(sheet);

      body.appendChild(wrap);
      column.append(body);
      leafEl.appendChild(column);

      this.mountLeafWithTurn(leafEl, direction);
      this.onPageChange(pageNum, this.numPages, 0, 1);
      this.emitZoomChange();

      await this.engine.renderPageToElements(
        pageNum,
        scale,
        canvas,
        textLayer,
        () => gen === this.renderGeneration
      );
      if (textLayer && gen === this.renderGeneration) {
        this.renderPdfPageHighlights(sheet, textLayer, pageNum);
      }
    } else if (data.blocks.length === 0) {
      this.isCurrentVisualPage = false;
      this.activeZoomScrollEl = null;
      this.currentLeaves = [];
      this.currentLeafIndex = 0;

      const emptyBox = document.createElement('div');
      emptyBox.className = 'reflow-empty-box';
      const p = document.createElement('p');
      p.textContent = t('emptyPageText');
      const switchBtn = document.createElement('button');
      switchBtn.type = 'button';
      switchBtn.className = 'secondary-btn small';
      switchBtn.textContent = t('switchToPdfBtn');
      switchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onToggleEngine();
      });
      emptyBox.append(p, switchBtn);
      body.appendChild(emptyBox);

      column.append(body);
      leafEl.appendChild(column);

      this.mountLeafWithTurn(leafEl, direction);
      this.onPageChange(pageNum, this.numPages, 0, 1);
    } else {
      this.isCurrentVisualPage = false;
      this.activeZoomScrollEl = null;
      const needsAsyncResolve =
        Boolean(this.resolveReflowBlocks) && !(this.isReflowPageInstant?.(pageNum) ?? true);

      if (needsAsyncResolve) {
        this.currentLeaves = [];
        this.currentLeafIndex = 0;
        const placeholderBody = document.createElement('div');
        placeholderBody.className = 'reflow-leaf-body';
        const statusBox = document.createElement('div');
        statusBox.className = 'reflow-translating-box';
        const dot = document.createElement('span');
        dot.className = 'reflow-translating-dot';
        dot.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.textContent = t('translateLivePageToast', { page: pageNum });
        statusBox.append(dot, label);
        placeholderBody.appendChild(statusBox);
        const placeholderCol = document.createElement('div');
        placeholderCol.className = 'reflow-leaf-column';
        placeholderCol.appendChild(placeholderBody);
        const placeholderLeaf = this.createLeafShell('reflow-leaf');
        placeholderLeaf.appendChild(placeholderCol);
        this.mountLeafWithTurn(placeholderLeaf, direction);
        this.onPageChange(pageNum, this.numPages, 0, 1);
      }

      const blocksToRender = this.resolveReflowBlocks
        ? await this.resolveReflowBlocks(pageNum, data.blocks, abortController.signal)
        : data.blocks;
      if (gen !== this.renderGeneration || abortController.signal.aborted) return;

      const freshLeafEl = needsAsyncResolve ? this.createLeafShell('reflow-leaf') : leafEl;
      const freshColumn = document.createElement('div');
      freshColumn.className = 'reflow-leaf-column';
      const freshBody = document.createElement('div');
      freshBody.className = 'reflow-leaf-body';

      const cacheTag =
        blocksToRender !== data.blocks
          ? `${fontKey}:tr:${blocksToRender.length}:${blocksToRender[0]?.text.slice(0, 12) ?? ''}`
          : fontKey;
      const leaves = this.paginator.paginate(pageNum, blocksToRender, box.width, box.height, cacheTag);
      this.currentLeaves = leaves;

      let targetLeafIdx = 0;
      if (isExactLeafIndex) {
        targetLeafIdx = Math.max(0, Math.min(leaves.length - 1, Math.round(leafIndexOrRatio)));
      } else if (leafIndexOrRatio >= 1) {
        targetLeafIdx = leaves.length - 1;
      } else if (leafIndexOrRatio > 0) {
        targetLeafIdx = Math.min(leaves.length - 1, Math.round(leafIndexOrRatio * leaves.length));
      }

      this.currentLeafIndex = targetLeafIdx;
      const chosenLeaf = leaves[targetLeafIdx];

      for (let blockIdx = 0; blockIdx < chosenLeaf.blocks.length; blockIdx++) {
        const block = chosenLeaf.blocks[blockIdx];
        if (block.kind === 'heading') {
          const h = document.createElement('h2');
          h.className = 'reflow-heading';
          h.dataset.ttsIdx = String(blockIdx);
          this.appendHighlightedText(h, block.text, pageNum);
          freshBody.appendChild(h);
        } else if (block.kind === 'subheading') {
          const h = document.createElement('h3');
          h.className = 'reflow-subheading';
          h.dataset.ttsIdx = String(blockIdx);
          this.appendHighlightedText(h, block.text, pageNum);
          freshBody.appendChild(h);
        } else {
          const p = document.createElement('p');
          p.className = block.continuation ? 'reflow-para continuation' : 'reflow-para';
          p.dataset.ttsIdx = String(blockIdx);
          this.appendHighlightedText(p, block.text, pageNum);
          freshBody.appendChild(p);
        }
      }

      freshColumn.append(freshBody);
      freshLeafEl.appendChild(freshColumn);

      this.mountLeafWithTurn(freshLeafEl, needsAsyncResolve ? 'none' : direction);
      this.onPageChange(pageNum, this.numPages, targetLeafIdx, leaves.length);
      this.onAfterReflowPage?.(pageNum);
    }

    if (pageNum < this.numPages) {
      void this.engine.extractPageFlowBlocks(pageNum + 1);
    }
  }

  private async computeScaleForPage(
    pageNum: number,
    spreadCount = 1,
    fitBox?: { width: number; height: number }
  ): Promise<number> {
    if (this.zoomMode === 'custom') {
      return this.customScale;
    }

    const dims = await this.engine.getPageDimensions(pageNum);
    const stageWidth = fitBox
      ? fitBox.width
      : Math.max(260, (this.scrollEl.clientWidth || window.innerWidth) - 28);
    const stageHeight = fitBox
      ? fitBox.height
      : Math.max(260, (this.scrollEl.clientHeight || window.innerHeight) - 36);

    if (this.zoomMode === 'fit-page') {
      const wScale = stageWidth / spreadCount / dims.width;
      const hScale = stageHeight / dims.height;
      return Math.max(0.28, Math.min(wScale, hScale, 2.3));
    }

    const maxReadableWidth = spreadCount === 2 ? stageWidth : Math.min(stageWidth, 940);
    return Math.max(0.28, Math.min(maxReadableWidth / spreadCount / dims.width, 2.5));
  }

  private createPageSheet(
    pageNum: number,
    width: number,
    height: number,
    extraClass = ''
  ): HTMLElement {
    const sheet = document.createElement('div');
    sheet.className = `page-sheet ${extraClass}`.trim();
    sheet.dataset.page = String(pageNum);
    sheet.style.width = `${width}px`;
    sheet.style.height = `${height}px`;

    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-canvas';
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const warmth = document.createElement('div');
    warmth.className = 'paper-warmth-overlay';

    const grain = document.createElement('div');
    grain.className = 'paper-grain-overlay';

    const hlLayer = document.createElement('div');
    hlLayer.className = 'pdf-hl-layer';

    const textLayer = document.createElement('div');
    textLayer.className = 'textLayer';

    sheet.append(canvas, warmth, grain, hlLayer, textLayer);
    return sheet;
  }

  private async buildPaginatedPdfLeaf(
    pages: number[],
    isSpread: boolean,
    direction: TurnDirection,
    gen: number
  ): Promise<void> {
    const stage = this.ensureBookStage();
    const stageW = stage.clientWidth || window.innerWidth;
    const stageH = stage.clientHeight || window.innerHeight;
    const fitBox = {
      width: Math.max(240, stageW - 24),
      height: Math.max(240, stageH - 36)
    };

    this.isCurrentVisualPage = false;
    const scale = await this.computeScaleForPage(pages[0], pages.length, fitBox);
    if (gen !== this.renderGeneration) return;
    this.customScale = scale;

    const firstDims = await this.engine.getPageDimensions(pages[0]);
    if (gen !== this.renderGeneration) return;

    const leaf = this.createLeafShell(isSpread ? 'pdf-leaf is-spread' : 'pdf-leaf');
    const inner = document.createElement('div');
    inner.className = 'pdf-leaf-inner';
    const isOverflowing =
      firstDims.width * scale * pages.length > fitBox.width + 2 ||
      firstDims.height * scale > fitBox.height + 2;
    inner.classList.toggle('is-zoomed', this.zoomMode === 'custom' && isOverflowing);
    this.activeZoomScrollEl = inner;

    const row = document.createElement('div');
    row.className = isSpread && pages.length === 2 ? 'spread-row' : 'single-row';

    const slotsToRender: PageSlot[] = [];
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      const dims = await this.engine.getPageDimensions(p);
      if (gen !== this.renderGeneration) return;

      const extraClass =
        isSpread && pages.length === 2 ? (i === 0 ? 'left-page' : 'right-page') : '';
      const sheet = this.createPageSheet(p, dims.width * scale, dims.height * scale, extraClass);
      const canvas = sheet.querySelector('canvas')!;
      const textLayer = sheet.querySelector<HTMLElement>('.textLayer')!;
      const slot: PageSlot = { page: p, sheet, canvas, textLayer, renderedScale: null };
      this.slots.set(p, slot);
      slotsToRender.push(slot);
      row.appendChild(sheet);
    }

    inner.appendChild(row);
    leaf.appendChild(inner);

    this.mountLeafWithTurn(leaf, direction);
    this.onPageChange(this.currentPage, this.numPages, 0, 1);
    this.emitZoomChange();

    for (const slot of slotsToRender) {
      await this.ensureSlotRendered(slot, scale, gen);
    }
  }

  private async buildScrollLayout(targetPage: number, gen: number): Promise<void> {
    this.isCurrentVisualPage = false;
    this.activeZoomScrollEl = this.scrollEl;
    const scale = await this.computeScaleForPage(1, 1);
    if (gen !== this.renderGeneration) return;
    this.customScale = scale;
    this.emitZoomChange();

    const baseDims = await this.engine.getPageDimensions(1);
    if (gen !== this.renderGeneration) return;

    const fragment = document.createDocumentFragment();
    for (let page = 1; page <= this.numPages; page++) {
      const sheet = this.createPageSheet(page, baseDims.width * scale, baseDims.height * scale);
      const canvas = sheet.querySelector('canvas')!;
      const textLayer = sheet.querySelector<HTMLElement>('.textLayer')!;
      this.slots.set(page, { page, sheet, canvas, textLayer, renderedScale: null });
      fragment.appendChild(sheet);
    }

    this.containerEl.appendChild(fragment);

    const targetSlot = this.slots.get(targetPage);
    if (targetSlot) {
      targetSlot.sheet.scrollIntoView({ block: 'start' });
    }

    this.observer = new IntersectionObserver(
      (entries) => {
        if (gen !== this.renderGeneration) return;
        for (const entry of entries) {
          const sheet = entry.target as HTMLElement;
          const pageNum = Number(sheet.dataset.page);
          const slot = this.slots.get(pageNum);
          if (!slot) continue;

          if (entry.isIntersecting) {
            void this.ensureSlotRendered(slot, scale, gen);
          }
        }
        this.releaseFarCanvases();
      },
      { root: this.scrollEl, rootMargin: '700px 0px' }
    );

    for (const slot of this.slots.values()) {
      this.observer.observe(slot.sheet);
    }

    this.onPageChange(targetPage, this.numPages, 0, 1);
  }

  private async ensureSlotRendered(slot: PageSlot, scale: number, gen: number): Promise<void> {
    if (slot.renderedScale === scale) return;
    slot.renderedScale = scale;

    const dims = await this.engine.getPageDimensions(slot.page);
    if (gen !== this.renderGeneration) return;

    const w = dims.width * scale;
    const h = dims.height * scale;
    slot.sheet.style.width = `${w}px`;
    slot.sheet.style.height = `${h}px`;

    await this.engine.renderPageToElements(
      slot.page,
      scale,
      slot.canvas,
      slot.textLayer,
      () => gen === this.renderGeneration && slot.renderedScale === scale
    );
    if (gen === this.renderGeneration && slot.renderedScale === scale) {
      this.renderPdfPageHighlights(slot.sheet, slot.textLayer, slot.page);
    }
  }

  private releaseFarCanvases(): void {
    for (const slot of this.slots.values()) {
      if (Math.abs(slot.page - this.currentPage) > 6 && slot.renderedScale !== null) {
        this.engine.cancelCanvasRender(slot.canvas);
        slot.canvas.width = 0;
        slot.canvas.height = 0;
        slot.textLayer.innerHTML = '';
        slot.renderedScale = null;
      }
    }
  }

  private getSpreadPages(page: number): number[] {
    if (page <= 1) return [1];
    const left = page % 2 === 0 ? page : page - 1;
    const pages = [left];
    if (left + 1 <= this.numPages) pages.push(left + 1);
    return pages;
  }

  private bindInteractions(): void {
    this.scrollEl.addEventListener('scroll', () => {
      if (
        this.docKind !== 'pdf' ||
        this.getSettings().readingEngine !== 'pdf' ||
        this.effectivePdfViewMode() !== 'scroll'
      ) {
        return;
      }
      if (this.scrollTrackRaf !== null) return;
      this.scrollTrackRaf = window.requestAnimationFrame(() => {
        this.scrollTrackRaf = null;
        this.detectVisiblePage();
      });
    });

    this.resizeObserver = new ResizeObserver(() => {
      if (this.numPages === 0) return;
      if (this.resizeDebounce !== null) window.clearTimeout(this.resizeDebounce);
      this.resizeDebounce = window.setTimeout(() => {
        if (this.docKind === 'word') {
          this.repaginateWordPreservingRatio();
          return;
        }
        const settings = this.getSettings();
        if (settings.readingEngine === 'reflow') {
          const ratio =
            this.currentLeaves.length > 1
              ? this.currentLeafIndex / Math.max(1, this.currentLeaves.length)
              : 0;
          void this.renderReflowPage(this.currentPage, ratio, 'none');
        } else if (this.zoomMode !== 'custom') {
          void this.rebuildLayout(this.currentPage, 0, 'none');
        }
      }, 120);
    });
    this.resizeObserver.observe(this.scrollEl);

    let downX = 0;
    let downY = 0;
    let downPointerType = '';
    let panningEl: HTMLElement | null = null;
    let panStartX = 0;
    let panStartY = 0;
    let panScrollLeft = 0;
    let panScrollTop = 0;
    let panMoved = false;

    this.scrollEl.addEventListener('pointerdown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
      downPointerType = e.pointerType;
      panMoved = false;
      if (
        e.pointerType === 'mouse' &&
        e.button === 0 &&
        this.zoomMode === 'custom' &&
        this.isOverflowingZoom() &&
        this.activeZoomScrollEl &&
        this.activeZoomScrollEl !== this.scrollEl
      ) {
        const target = e.target as HTMLElement;
        if (!target.closest('button, a, input, .textLayer span')) {
          panningEl = this.activeZoomScrollEl;
          panStartX = e.clientX;
          panStartY = e.clientY;
          panScrollLeft = panningEl.scrollLeft;
          panScrollTop = panningEl.scrollTop;
          panningEl.classList.add('is-panning');
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!panningEl) return;
      const dx = e.clientX - panStartX;
      const dy = e.clientY - panStartY;
      if (Math.hypot(dx, dy) > 3) {
        panMoved = true;
      }
      panningEl.scrollLeft = panScrollLeft - dx;
      panningEl.scrollTop = panScrollTop - dy;
    });

    const endPan = () => {
      if (panningEl) {
        panningEl.classList.remove('is-panning');
        panningEl = null;
      }
    };
    window.addEventListener('pointerup', endPan);
    window.addEventListener('pointercancel', endPan);

    this.scrollEl.addEventListener('click', (e) => {
      if (this.numPages === 0 || this.isPinching) return;
      if (panMoved) {
        panMoved = false;
        return;
      }
      const target = e.target as HTMLElement;
      if (target.closest('button, a, input')) return;
      const maxMove = downPointerType === 'touch' ? 16 : 10;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > maxMove) return;

      const sel = window.getSelection();
      if (sel && sel.toString().trim().length > 0) return;

      const hitPdfHl = this.findPdfHighlightAtPoint(e.clientX, e.clientY);
      if (hitPdfHl) {
        this.onHighlightClick?.(hitPdfHl);
        return;
      }

      if (this.highlighterModeActive) {
        const extracted = this.extractSentenceAtPoint(e.clientX, e.clientY, target);
        if (extracted && extracted.text.length >= 2) {
          this.onQuickHighlightTap?.(extracted.text, extracted.page);
        }
        return;
      }

      const settings = this.getSettings();
      const isPaginated =
        this.docKind === 'word' ||
        settings.readingEngine === 'reflow' ||
        this.effectivePdfViewMode() !== 'scroll';

      if (this.docKind === 'pdf' && settings.readingEngine === 'pdf') {
        const now = Date.now();
        if (downPointerType === 'touch' && now - this.lastTapTime < 280) {
          this.lastTapTime = 0;
          if (this.zoomMode === 'custom') {
            this.zoomMode = 'fit-page';
          } else {
            this.zoomMode = 'custom';
            this.customScale = Math.min(2.4, this.customScale * 1.55);
          }
          void this.rebuildLayout(this.currentPage, 0, 'none');
          return;
        }
        this.lastTapTime = now;
      }

      if (isPaginated) {
        const rect = this.scrollEl.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        if (relX <= 0.3) {
          this.stepPage(-1);
          return;
        }
        if (relX >= 0.7) {
          this.stepPage(1);
          return;
        }
      }
    });

    let swipeStartX = 0;
    let swipeStartY = 0;
    let swipeTracking = false;

    this.scrollEl.addEventListener(
      'touchstart',
      (e) => {
        if (
          e.touches.length === 2 &&
          this.docKind === 'pdf' &&
          this.getSettings().readingEngine === 'pdf'
        ) {
          this.isPinching = true;
          this.pinchStartDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          this.pinchBaseScale = this.customScale;
          swipeTracking = false;
        } else if (e.touches.length === 1) {
          swipeStartX = e.touches[0].clientX;
          swipeStartY = e.touches[0].clientY;
          swipeTracking = true;
        }
      },
      { passive: true }
    );

    this.scrollEl.addEventListener(
      'touchmove',
      (e) => {
        if (this.isPinching && e.touches.length === 2) {
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (this.pinchStartDist > 0) {
            const ratio = dist / this.pinchStartDist;
            this.containerEl.style.transform = `scale(${Math.max(0.6, Math.min(2.2, ratio))})`;
            this.containerEl.style.transformOrigin = 'center center';
          }
        }
      },
      { passive: true }
    );

    this.scrollEl.addEventListener(
      'touchend',
      (e) => {
        if (this.isPinching && e.touches.length < 2) {
          const match = /scale\(([^)]+)\)/.exec(this.containerEl.style.transform);
          this.containerEl.style.transform = '';
          this.isPinching = false;
          if (match) {
            const ratio = Number(match[1]);
            if (Number.isFinite(ratio) && Math.abs(ratio - 1) > 0.08) {
              this.zoomMode = 'custom';
              this.customScale = Math.max(0.45, Math.min(3.5, this.pinchBaseScale * ratio));
              void this.rebuildLayout(this.currentPage, 0, 'none');
            }
          }
          return;
        }

        if (swipeTracking && e.changedTouches.length === 1) {
          swipeTracking = false;
          const dx = e.changedTouches[0].clientX - swipeStartX;
          const dy = e.changedTouches[0].clientY - swipeStartY;
          const settings = this.getSettings();
          const allowSwipe =
            (this.docKind === 'word' ||
              settings.readingEngine === 'reflow' ||
              this.effectivePdfViewMode() !== 'scroll') &&
            !this.isHorizontallyOverflowingZoom();
          if (allowSwipe && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
            const sel = window.getSelection();
            if (!sel || sel.toString().length === 0) {
              this.stepPage(dx < 0 ? 1 : -1);
            }
          }
        }
      },
      { passive: true }
    );

    this.scrollEl.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.15 : 0.87;
          if (this.docKind === 'pdf' && (this.getSettings().readingEngine === 'pdf' || this.isCurrentVisualPage)) {
            this.zoomPdf(factor);
          } else {
            this.adjustZoom(factor);
          }
        }
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (this.numPages === 0) return;
      const active = document.activeElement;
      const inInput =
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          (active as HTMLElement).isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (this.docKind === 'pdf') {
          e.preventDefault();
          this.onRequestSearch();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && this.docKind === 'pdf') {
        if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          this.zoomPdf(1.18);
          return;
        }
        if (e.key === '-' || e.key === '_') {
          e.preventDefault();
          this.zoomPdf(0.85);
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          this.resetZoom();
          return;
        }
      }

      if (inInput) return;

      switch (e.key) {
        case '0':
          if (this.docKind === 'pdf') {
            e.preventDefault();
            this.resetZoom();
          }
          break;
        case 'ArrowRight':
        case 'PageDown':
          e.preventDefault();
          this.stepPage(1);
          break;
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault();
          this.stepPage(-1);
          break;
        case ' ':
          e.preventDefault();
          this.stepPage(e.shiftKey ? -1 : 1);
          break;
        case '+':
        case '=':
          e.preventDefault();
          this.adjustZoom(1.12);
          break;
        case '-':
        case '_':
          e.preventDefault();
          this.adjustZoom(0.89);
          break;
        case 'h':
        case 'H':
        case 'm':
        case 'M':
          e.preventDefault();
          this.onToggleImmersive();
          break;
        case 'b':
        case 'B':
          e.preventDefault();
          this.onRequestMarkStopped();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          this.onRequestFullscreen();
          break;
        default:
          break;
      }
    });

    this.stageEl.setAttribute('aria-live', 'off');
  }

  private detectVisiblePage(): void {
    const viewMid = this.scrollEl.scrollTop + this.scrollEl.clientHeight * 0.35;
    let bestPage = this.currentPage;
    let bestDist = Infinity;

    for (const slot of this.slots.values()) {
      const top = slot.sheet.offsetTop;
      const bottom = top + slot.sheet.offsetHeight;
      if (viewMid >= top && viewMid <= bottom) {
        bestPage = slot.page;
        break;
      }
      const dist = Math.abs(top - viewMid);
      if (dist < bestDist) {
        bestDist = dist;
        bestPage = slot.page;
      }
    }

    if (bestPage !== this.currentPage) {
      this.currentPage = bestPage;
      this.onPageChange(bestPage, this.numPages, 0, 1);
    }
  }
}
