import { t } from '../i18n';
import { buildSingleImagePdf, decodeJpegDataUrl } from '../pdfBuilder';
import type { PdfEngine } from '../pdfEngine';

export interface CropControllerOptions {
  engine: PdfEngine;
  onToast: (msg: string) => void;
}

interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type DragMode =
  | { kind: 'draw'; startX: number; startY: number }
  | { kind: 'move'; startX: number; startY: number; orig: NormalizedRect }
  | {
      kind: 'resize';
      handle: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      orig: NormalizedRect;
    };

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function buildSafeBaseName(bookName: string): string {
  const withoutExt = bookName.replace(/\.[^.]+$/, '').trim() || 'documento';
  const cleaned = withoutExt.replace(/[\\/:*?"<>|\r\n]+/g, '-').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 80) || 'documento';
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1800);
}

export class CropController {
  private engine: PdfEngine;
  private onToast: (msg: string) => void;

  private overlay = document.getElementById('crop-overlay')!;
  private stage = document.getElementById('crop-stage')!;
  private loadingEl = document.getElementById('crop-loading')!;
  private frameEl = document.getElementById('crop-canvas-frame')!;
  private displayCanvas = document.getElementById('crop-source-canvas') as HTMLCanvasElement;
  private selectionBox = document.getElementById('crop-selection-box')!;
  private sizeBadge = document.getElementById('crop-size-badge')!;
  private hintEl = document.getElementById('crop-hint')!;
  private pageLabel = document.getElementById('crop-page-label')!;

  private btnClose = document.getElementById('btn-crop-close') as HTMLButtonElement;
  private btnPrev = document.getElementById('btn-crop-prev') as HTMLButtonElement;
  private btnNext = document.getElementById('btn-crop-next') as HTMLButtonElement;
  private btnFull = document.getElementById('btn-crop-full') as HTMLButtonElement;
  private btnCopy = document.getElementById('btn-crop-copy') as HTMLButtonElement;
  private btnSavePdf = document.getElementById('btn-crop-save-pdf') as HTMLButtonElement;
  private btnSavePng = document.getElementById('btn-crop-save-png') as HTMLButtonElement;

  private sourceCanvas: HTMLCanvasElement | null = null;
  private currentPage = 1;
  private totalPages = 1;
  private bookName = 'documento';
  private renderToken = 0;
  private selection: NormalizedRect | null = null;
  private drag: DragMode | null = null;
  private activePointerId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(options: CropControllerOptions) {
    this.engine = options.engine;
    this.onToast = options.onToast;
    this.bindEvents();
  }

  isOpen(): boolean {
    return !this.overlay.hidden;
  }

  async open(initialPage: number, totalPages: number, bookName: string): Promise<void> {
    this.totalPages = Math.max(1, totalPages);
    this.currentPage = Math.max(1, Math.min(this.totalPages, initialPage || 1));
    this.bookName = bookName || 'documento';
    this.selection = null;
    this.drag = null;
    this.overlay.hidden = false;

    if (typeof ResizeObserver !== 'undefined' && !this.resizeObserver) {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.isOpen() && this.sourceCanvas) {
          this.fitDisplayCanvas();
        }
      });
      this.resizeObserver.observe(this.stage);
    }

    await this.loadPage(this.currentPage);
  }

  close(): void {
    if (this.overlay.hidden) return;
    this.renderToken++;
    this.drag = null;
    this.activePointerId = null;
    this.selection = null;
    this.sourceCanvas = null;
    this.displayCanvas.width = 0;
    this.displayCanvas.height = 0;
    this.overlay.hidden = true;
  }

  private bindEvents(): void {
    this.btnClose.addEventListener('click', () => this.close());

    this.btnPrev.addEventListener('click', () => {
      if (this.currentPage > 1) {
        void this.loadPage(this.currentPage - 1);
      }
    });

    this.btnNext.addEventListener('click', () => {
      if (this.currentPage < this.totalPages) {
        void this.loadPage(this.currentPage + 1);
      }
    });

    this.btnFull.addEventListener('click', () => {
      if (!this.sourceCanvas) return;
      this.selection = { x: 0, y: 0, w: 1, h: 1 };
      this.syncSelectionUi();
    });

    this.btnSavePng.addEventListener('click', () => {
      void this.exportPng();
    });

    this.btnSavePdf.addEventListener('click', () => {
      void this.exportPdf();
    });

    this.btnCopy.addEventListener('click', () => {
      void this.copyToClipboard();
    });

    this.frameEl.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
    this.frameEl.addEventListener('pointermove', (e) => this.handlePointerMove(e));
    this.frameEl.addEventListener('pointerup', (e) => this.handlePointerUp(e));
    this.frameEl.addEventListener('pointercancel', (e) => this.handlePointerUp(e));

    window.addEventListener('resize', () => {
      if (this.isOpen() && this.sourceCanvas) {
        this.fitDisplayCanvas();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'ArrowLeft' && this.currentPage > 1) {
        e.preventDefault();
        void this.loadPage(this.currentPage - 1);
      } else if (e.key === 'ArrowRight' && this.currentPage < this.totalPages) {
        e.preventDefault();
        void this.loadPage(this.currentPage + 1);
      } else if (
        e.key === 'Enter' &&
        this.selection &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        void this.exportPng();
      }
    });
  }

  private async loadPage(pageNum: number): Promise<void> {
    const token = ++this.renderToken;
    this.currentPage = pageNum;
    this.selection = null;
    this.drag = null;
    this.sourceCanvas = null;

    this.syncPageNavUi();
    this.syncSelectionUi();
    this.frameEl.hidden = true;
    this.loadingEl.hidden = false;

    const rendered = await this.engine.renderPageToStandaloneCanvas(pageNum, 2600);
    if (token !== this.renderToken || !this.isOpen()) return;

    this.loadingEl.hidden = true;
    if (!rendered) {
      this.onToast(t('loadError'));
      this.close();
      return;
    }

    this.sourceCanvas = rendered;
    this.frameEl.hidden = false;
    this.fitDisplayCanvas();
    this.syncSelectionUi();
  }

  private syncPageNavUi(): void {
    this.pageLabel.textContent = `${this.currentPage} / ${this.totalPages}`;
    this.btnPrev.disabled = this.currentPage <= 1;
    this.btnNext.disabled = this.currentPage >= this.totalPages;
  }

  private fitDisplayCanvas(): void {
    if (!this.sourceCanvas) return;
    const stageW = Math.max(220, this.stage.clientWidth - 32);
    const stageH = Math.max(220, this.stage.clientHeight - 32);
    const srcW = Math.max(1, this.sourceCanvas.width);
    const srcH = Math.max(1, this.sourceCanvas.height);

    const cssScale = Math.min(stageW / srcW, stageH / srcH, 1.5);
    const cssW = Math.max(120, Math.floor(srcW * cssScale));
    const cssH = Math.max(120, Math.floor(srcH * cssScale));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.frameEl.style.width = `${cssW}px`;
    this.frameEl.style.height = `${cssH}px`;

    this.displayCanvas.width = Math.max(1, Math.floor(cssW * dpr));
    this.displayCanvas.height = Math.max(1, Math.floor(cssH * dpr));
    this.displayCanvas.style.width = `${cssW}px`;
    this.displayCanvas.style.height = `${cssH}px`;

    const ctx = this.displayCanvas.getContext('2d', { alpha: false });
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, this.displayCanvas.width, this.displayCanvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        this.sourceCanvas,
        0,
        0,
        this.displayCanvas.width,
        this.displayCanvas.height
      );
    }
  }

  private getPointerNormalized(e: PointerEvent): { nx: number; ny: number } {
    const rect = this.frameEl.getBoundingClientRect();
    const nx = rect.width > 0 ? clamp01((e.clientX - rect.left) / rect.width) : 0;
    const ny = rect.height > 0 ? clamp01((e.clientY - rect.top) / rect.height) : 0;
    return { nx, ny };
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!this.sourceCanvas) return;

    e.preventDefault();
    const { nx, ny } = this.getPointerNormalized(e);
    const target = e.target as HTMLElement | null;
    const handleAttr = target?.closest<HTMLElement>('[data-handle]')?.dataset.handle as
      | 'nw'
      | 'ne'
      | 'sw'
      | 'se'
      | undefined;

    if (handleAttr && this.selection) {
      this.drag = {
        kind: 'resize',
        handle: handleAttr,
        startX: nx,
        startY: ny,
        orig: { ...this.selection }
      };
    } else if (
      this.selection &&
      target?.closest('#crop-selection-box')
    ) {
      this.drag = {
        kind: 'move',
        startX: nx,
        startY: ny,
        orig: { ...this.selection }
      };
    } else {
      this.selection = { x: nx, y: ny, w: 0, h: 0 };
      this.drag = { kind: 'draw', startX: nx, startY: ny };
    }

    this.activePointerId = e.pointerId;
    try {
      this.frameEl.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    this.syncSelectionUi();
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.drag || (this.activePointerId !== null && e.pointerId !== this.activePointerId)) {
      return;
    }

    const { nx, ny } = this.getPointerNormalized(e);
    const minSize = 0.02;

    if (this.drag.kind === 'draw') {
      const left = Math.min(this.drag.startX, nx);
      const top = Math.min(this.drag.startY, ny);
      const right = Math.max(this.drag.startX, nx);
      const bottom = Math.max(this.drag.startY, ny);
      this.selection = {
        x: left,
        y: top,
        w: right - left,
        h: bottom - top
      };
    } else if (this.drag.kind === 'move') {
      const dx = nx - this.drag.startX;
      const dy = ny - this.drag.startY;
      const nextX = Math.max(0, Math.min(1 - this.drag.orig.w, this.drag.orig.x + dx));
      const nextY = Math.max(0, Math.min(1 - this.drag.orig.h, this.drag.orig.y + dy));
      this.selection = {
        x: nextX,
        y: nextY,
        w: this.drag.orig.w,
        h: this.drag.orig.h
      };
    } else if (this.drag.kind === 'resize') {
      const orig = this.drag.orig;
      let left = orig.x;
      let top = orig.y;
      let right = orig.x + orig.w;
      let bottom = orig.y + orig.h;

      if (this.drag.handle === 'nw' || this.drag.handle === 'sw') {
        left = Math.min(nx, right - minSize);
      }
      if (this.drag.handle === 'ne' || this.drag.handle === 'se') {
        right = Math.max(nx, left + minSize);
      }
      if (this.drag.handle === 'nw' || this.drag.handle === 'ne') {
        top = Math.min(ny, bottom - minSize);
      }
      if (this.drag.handle === 'sw' || this.drag.handle === 'se') {
        bottom = Math.max(ny, top + minSize);
      }

      left = clamp01(left);
      top = clamp01(top);
      right = clamp01(right);
      bottom = clamp01(bottom);

      this.selection = {
        x: left,
        y: top,
        w: Math.max(minSize, right - left),
        h: Math.max(minSize, bottom - top)
      };
    }

    this.syncSelectionUi();
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.drag || (this.activePointerId !== null && e.pointerId !== this.activePointerId)) {
      return;
    }

    const dragKind = this.drag.kind;
    this.drag = null;
    this.activePointerId = null;

    try {
      if (this.frameEl.hasPointerCapture(e.pointerId)) {
        this.frameEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (dragKind === 'draw' && this.selection) {
      if (this.selection.w < 0.015 || this.selection.h < 0.015) {
        this.selection = null;
      }
    }
    this.syncSelectionUi();
  }

  private syncSelectionUi(): void {
    const sel = this.selection;
    const hasUsable = Boolean(sel && sel.w >= 0.015 && sel.h >= 0.015);

    this.selectionBox.hidden = !sel;
    if (sel) {
      this.selectionBox.style.left = `${(sel.x * 100).toFixed(3)}%`;
      this.selectionBox.style.top = `${(sel.y * 100).toFixed(3)}%`;
      this.selectionBox.style.width = `${(sel.w * 100).toFixed(3)}%`;
      this.selectionBox.style.height = `${(sel.h * 100).toFixed(3)}%`;

      if (this.sourceCanvas) {
        const sw = Math.max(1, Math.round(sel.w * this.sourceCanvas.width));
        const sh = Math.max(1, Math.round(sel.h * this.sourceCanvas.height));
        this.sizeBadge.textContent = `${sw} × ${sh} px`;
        this.sizeBadge.hidden = sw < 4 || sh < 4;
      }
    } else {
      this.sizeBadge.hidden = true;
    }

    this.hintEl.hidden = Boolean(sel) || !this.sourceCanvas;
    this.btnCopy.disabled = !hasUsable;
    this.btnSavePdf.disabled = !hasUsable;
    this.btnSavePng.disabled = !hasUsable;
  }

  private renderSelectionToCanvas(): HTMLCanvasElement | null {
    if (!this.sourceCanvas || !this.selection) return null;
    const srcW = this.sourceCanvas.width;
    const srcH = this.sourceCanvas.height;

    const sx = Math.max(0, Math.min(srcW - 1, Math.round(this.selection.x * srcW)));
    const sy = Math.max(0, Math.min(srcH - 1, Math.round(this.selection.y * srcH)));
    const sw = Math.max(1, Math.min(srcW - sx, Math.round(this.selection.w * srcW)));
    const sh = Math.max(1, Math.min(srcH - sy, Math.round(this.selection.h * srcH)));

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const ctx = out.getContext('2d', { alpha: false });
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, sw, sh);
    ctx.drawImage(this.sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return out;
  }

  private async exportPng(): Promise<void> {
    const out = this.renderSelectionToCanvas();
    if (!out) return;

    const blob = await new Promise<Blob | null>((resolve) =>
      out.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) return;

    const fileName = `${buildSafeBaseName(this.bookName)}-p${this.currentPage}-recorte.png`;
    triggerBlobDownload(blob, fileName);
    this.onToast(t('cropSavedPngToast'));
  }

  private async exportPdf(): Promise<void> {
    const out = this.renderSelectionToCanvas();
    if (!out) return;

    const jpegBytes = decodeJpegDataUrl(out.toDataURL('image/jpeg', 0.94));
    if (!jpegBytes) return;

    const pdfBytes = buildSingleImagePdf({
      jpegBytes,
      width: out.width,
      height: out.height
    });

    const blob = new Blob([pdfBytes.slice().buffer], { type: 'application/pdf' });
    const fileName = `${buildSafeBaseName(this.bookName)}-p${this.currentPage}-recorte.pdf`;
    triggerBlobDownload(blob, fileName);
    this.onToast(t('cropSavedPdfToast'));
  }

  private async copyToClipboard(): Promise<void> {
    const out = this.renderSelectionToCanvas();
    if (!out) return;

    const blob = await new Promise<Blob | null>((resolve) =>
      out.toBlob((b) => resolve(b), 'image/png')
    );
    if (
      !blob ||
      typeof ClipboardItem === 'undefined' ||
      typeof navigator.clipboard?.write !== 'function'
    ) {
      this.onToast(t('cropCopyErrorToast'));
      return;
    }

    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      this.onToast(t('cropCopiedToast'));
    } catch {
      this.onToast(t('cropCopyErrorToast'));
    }
  }
}
