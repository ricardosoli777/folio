import { t } from '../i18n';
import type { PdfEngine } from '../pdfEngine';
import { getSavedSignatureDataUrl, saveSignatureDataUrl } from '../storage';

export interface PdfSignerOptions {
  engine: PdfEngine;
  getPdfBytes: () => Promise<ArrayBuffer | null>;
  onSaveAs: (bytes: Uint8Array, suggestedFileName: string) => Promise<void>;
  onSaveToFolio: (bytes: Uint8Array, suggestedFileName: string) => Promise<void>;
  onToast: (msg: string) => void;
}

interface PlacedItem {
  id: string;
  page: number;
  kind: 'signature' | 'text';
  // Normalized coordinates relative to the rendered PDF page sheet (0..1)
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl?: string;
  text?: string;
  color?: string;
}

type DragState =
  | {
      kind: 'move';
      itemId: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
    }
  | {
      kind: 'resize';
      itemId: string;
      startX: number;
      startY: number;
      origW: number;
      origH: number;
    };

function buildSignedFileName(originalName: string): string {
  const base = originalName.replace(/\.pdf$/i, '').trim() || 'documento';
  if (/assinado/i.test(base)) return `${base}.pdf`;
  return `${base}-assinado.pdf`;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class PdfSignerController {
  private engine: PdfEngine;
  private getPdfBytes: () => Promise<ArrayBuffer | null>;
  private onSaveAs: (bytes: Uint8Array, suggestedFileName: string) => Promise<void>;
  private onSaveToFolio: (bytes: Uint8Array, suggestedFileName: string) => Promise<void>;
  private onToast: (msg: string) => void;

  private overlay = document.getElementById('sign-overlay')!;
  private stageEl = document.getElementById('sign-stage')!;
  private frameEl = document.getElementById('sign-canvas-frame')!;
  private canvasEl = document.getElementById('sign-page-canvas') as HTMLCanvasElement;
  private itemsLayer = document.getElementById('sign-items-layer')!;
  private loadingEl = document.getElementById('sign-loading')!;
  private pageLabel = document.getElementById('sign-page-label')!;
  private btnPrev = document.getElementById('btn-sign-prev') as HTMLButtonElement;
  private btnNext = document.getElementById('btn-sign-next') as HTMLButtonElement;
  private btnPlaceSig = document.getElementById('btn-sign-place-sig') as HTMLButtonElement;
  private btnDrawSig = document.getElementById('btn-sign-draw-sig') as HTMLButtonElement;
  private btnAddText = document.getElementById('btn-sign-add-text') as HTMLButtonElement;
  private btnAddDate = document.getElementById('btn-sign-add-date') as HTMLButtonElement;
  private btnSaveAs = document.getElementById('btn-sign-save-as') as HTMLButtonElement;
  private btnSaveFolio = document.getElementById('btn-sign-save-folio') as HTMLButtonElement;

  private padBackdrop = document.getElementById('sign-pad-backdrop')!;
  private padModal = document.getElementById('sign-pad-modal')!;
  private padCanvas = document.getElementById('sign-pad-canvas') as HTMLCanvasElement;
  private padInkBlack = document.getElementById('btn-sign-ink-black')!;
  private padInkBlue = document.getElementById('btn-sign-ink-blue')!;

  private currentPage = 1;
  private numPages = 1;
  private bookName = 'documento.pdf';
  private savedSigDataUrl = '';
  private items: PlacedItem[] = [];
  private drag: DragState | null = null;
  private renderGen = 0;

  private padDrawing = false;
  private padHasStroke = false;
  private padInkColor = '#171717';
  private padLastX = 0;
  private padLastY = 0;
  private pendingPlaceAfterPad = false;

  constructor(options: PdfSignerOptions) {
    this.engine = options.engine;
    this.getPdfBytes = options.getPdfBytes;
    this.onSaveAs = options.onSaveAs;
    this.onSaveToFolio = options.onSaveToFolio;
    this.onToast = options.onToast;

    this.bindEvents();
  }

  isOpen(): boolean {
    return !this.overlay.hidden;
  }

  async open(page: number, numPages: number, bookName: string): Promise<void> {
    this.currentPage = Math.max(1, Math.min(numPages, page));
    this.numPages = Math.max(1, numPages);
    this.bookName = bookName || 'documento.pdf';
    this.items = [];
    this.savedSigDataUrl = await getSavedSignatureDataUrl();

    this.overlay.hidden = false;
    this.syncControls();
    await this.renderCurrentPage();
  }

  close(): void {
    this.renderGen++;
    this.closeSignaturePad();
    this.overlay.hidden = true;
    this.drag = null;
    this.itemsLayer.innerHTML = '';
  }

  private bindEvents(): void {
    document.getElementById('btn-sign-close')!.addEventListener('click', () => this.close());

    this.btnPrev.addEventListener('click', () => {
      if (this.currentPage <= 1) return;
      this.currentPage -= 1;
      this.syncControls();
      void this.renderCurrentPage();
    });
    this.btnNext.addEventListener('click', () => {
      if (this.currentPage >= this.numPages) return;
      this.currentPage += 1;
      this.syncControls();
      void this.renderCurrentPage();
    });

    this.btnDrawSig.addEventListener('click', () => {
      this.pendingPlaceAfterPad = false;
      this.openSignaturePad();
    });

    this.btnPlaceSig.addEventListener('click', () => {
      if (!this.savedSigDataUrl) {
        this.pendingPlaceAfterPad = true;
        this.openSignaturePad();
        return;
      }
      this.addSignatureItem(this.savedSigDataUrl);
    });

    this.btnAddText.addEventListener('click', () => {
      const raw = window.prompt(t('signTextPrompt'), '');
      const clean = raw?.trim() ?? '';
      if (!clean) return;
      this.addTextItem(clean);
    });

    this.btnAddDate.addEventListener('click', () => {
      const today = new Date();
      const dd = String(today.getDate()).padStart(2, '0');
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const yyyy = today.getFullYear();
      this.addTextItem(`${dd}/${mm}/${yyyy}`);
    });

    this.btnSaveAs.addEventListener('click', () => {
      void this.exportSignedPdf('save-as');
    });

    this.btnSaveFolio.addEventListener('click', () => {
      void this.exportSignedPdf('folio');
    });

    // Global drag/resize listeners for placed items
    window.addEventListener('pointermove', (e) => this.handleItemPointerMove(e));
    window.addEventListener('pointerup', () => {
      this.drag = null;
    });
    window.addEventListener('pointercancel', () => {
      this.drag = null;
    });

    // Signature Pad controls
    document.getElementById('btn-sign-pad-close')!.addEventListener('click', () => {
      this.closeSignaturePad();
    });
    this.padBackdrop.addEventListener('click', () => this.closeSignaturePad());
    document.getElementById('btn-sign-pad-clear')!.addEventListener('click', () => {
      this.clearSignaturePad();
    });
    document.getElementById('btn-sign-pad-save')!.addEventListener('click', () => {
      void this.saveSignaturePad();
    });

    this.padInkBlack.addEventListener('click', () => {
      this.padInkColor = '#171717';
      this.padInkBlack.classList.add('active');
      this.padInkBlue.classList.remove('active');
    });
    this.padInkBlue.addEventListener('click', () => {
      this.padInkColor = '#153E8A';
      this.padInkBlue.classList.add('active');
      this.padInkBlack.classList.remove('active');
    });

    this.padCanvas.addEventListener('pointerdown', (e) => {
      const rect = this.padCanvas.getBoundingClientRect();
      this.padDrawing = true;
      this.padLastX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.padCanvas.width;
      this.padLastY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.padCanvas.height;
      try {
        this.padCanvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    });

    this.padCanvas.addEventListener('pointermove', (e) => {
      if (!this.padDrawing) return;
      const ctx = this.padCanvas.getContext('2d');
      if (!ctx) return;
      const rect = this.padCanvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.padCanvas.width;
      const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.padCanvas.height;
      ctx.strokeStyle = this.padInkColor;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(this.padLastX, this.padLastY);
      ctx.lineTo(x, y);
      ctx.stroke();
      this.padLastX = x;
      this.padLastY = y;
      this.padHasStroke = true;
    });

    const endStroke = () => {
      this.padDrawing = false;
    };
    this.padCanvas.addEventListener('pointerup', endStroke);
    this.padCanvas.addEventListener('pointercancel', endStroke);
  }

  private openSignaturePad(): void {
    this.clearSignaturePad();
    this.padBackdrop.hidden = false;
    this.padModal.hidden = false;
  }

  private closeSignaturePad(): void {
    this.padBackdrop.hidden = true;
    this.padModal.hidden = true;
    this.pendingPlaceAfterPad = false;
  }

  private clearSignaturePad(): void {
    const ctx = this.padCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, this.padCanvas.width, this.padCanvas.height);
    }
    this.padHasStroke = false;
  }

  private async saveSignaturePad(): Promise<void> {
    if (!this.padHasStroke) return;
    const dataUrl = this.padCanvas.toDataURL('image/png');
    this.savedSigDataUrl = dataUrl;
    await saveSignatureDataUrl(dataUrl);
    const shouldPlace = this.pendingPlaceAfterPad;
    this.closeSignaturePad();
    this.syncControls();
    if (shouldPlace) {
      this.addSignatureItem(dataUrl);
    }
  }

  private addSignatureItem(dataUrl: string): void {
    const item: PlacedItem = {
      id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      page: this.currentPage,
      kind: 'signature',
      x: 0.32,
      y: 0.7,
      w: 0.34,
      h: 0.11,
      dataUrl
    };
    this.items.push(item);
    this.renderItems();
    this.syncControls();
  }

  private addTextItem(text: string): void {
    const estWidth = clamp(0.08 + text.length * 0.015, 0.16, 0.56);
    const item: PlacedItem = {
      id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      page: this.currentPage,
      kind: 'text',
      x: 0.3,
      y: 0.72,
      w: estWidth,
      h: 0.048,
      text,
      color: '#171717'
    };
    this.items.push(item);
    this.renderItems();
    this.syncControls();
  }

  private syncControls(): void {
    this.pageLabel.textContent = `${this.currentPage} / ${this.numPages}`;
    this.btnPrev.disabled = this.currentPage <= 1;
    this.btnNext.disabled = this.currentPage >= this.numPages;
    this.btnPlaceSig.hidden = !this.savedSigDataUrl;
    const hasItems = this.items.length > 0;
    this.btnSaveAs.disabled = !hasItems;
    this.btnSaveFolio.disabled = !hasItems;
  }

  private async renderCurrentPage(): Promise<void> {
    const gen = ++this.renderGen;
    this.loadingEl.hidden = false;
    this.frameEl.hidden = true;

    try {
      const dims = await this.engine.getPageDimensions(this.currentPage);
      if (gen !== this.renderGen) return;

      const stageW = Math.max(260, (this.stageEl.clientWidth || window.innerWidth) - 32);
      const stageH = Math.max(240, (this.stageEl.clientHeight || window.innerHeight - 160) - 28);
      const cssScale = Math.max(0.25, Math.min(stageW / dims.width, stageH / dims.height, 2.0));
      const cssW = Math.round(dims.width * cssScale);
      const cssH = Math.round(dims.height * cssScale);

      this.canvasEl.style.width = `${cssW}px`;
      this.canvasEl.style.height = `${cssH}px`;
      this.frameEl.style.width = `${cssW}px`;
      this.frameEl.style.height = `${cssH}px`;

      await this.engine.renderPageToElements(
        this.currentPage,
        cssScale,
        this.canvasEl,
        null,
        () => gen === this.renderGen
      );
      if (gen !== this.renderGen) return;

      this.loadingEl.hidden = true;
      this.frameEl.hidden = false;
      this.renderItems();
    } catch {
      this.loadingEl.hidden = true;
      this.onToast(t('signErrorToast'));
    }
  }

  private renderItems(): void {
    this.itemsLayer.innerHTML = '';
    const pageItems = this.items.filter((i) => i.page === this.currentPage);

    for (const item of pageItems) {
      const el = document.createElement('div');
      el.className = `sign-placed-item sign-item-${item.kind}`;
      el.style.left = `${(item.x * 100).toFixed(3)}%`;
      el.style.top = `${(item.y * 100).toFixed(3)}%`;
      el.style.width = `${(item.w * 100).toFixed(3)}%`;
      el.style.height = `${(item.h * 100).toFixed(3)}%`;
      el.dataset.itemId = item.id;

      if (item.kind === 'signature' && item.dataUrl) {
        const img = document.createElement('img');
        img.src = item.dataUrl;
        img.alt = 'Assinatura';
        img.draggable = false;
        el.appendChild(img);
      } else {
        const span = document.createElement('span');
        span.className = 'sign-placed-text';
        span.textContent = item.text ?? '';
        el.appendChild(span);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'sign-item-delete';
      delBtn.textContent = '×';
      delBtn.setAttribute('aria-label', t('closeLabel'));
      delBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.items = this.items.filter((x) => x.id !== item.id);
        this.renderItems();
        this.syncControls();
      });

      const resizeHandle = document.createElement('span');
      resizeHandle.className = 'sign-item-resize';
      resizeHandle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.drag = {
          kind: 'resize',
          itemId: item.id,
          startX: e.clientX,
          startY: e.clientY,
          origW: item.w,
          origH: item.h
        };
      });

      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.drag = {
          kind: 'move',
          itemId: item.id,
          startX: e.clientX,
          startY: e.clientY,
          origX: item.x,
          origY: item.y
        };
      });

      el.append(delBtn, resizeHandle);
      this.itemsLayer.appendChild(el);
    }
  }

  private handleItemPointerMove(e: PointerEvent): void {
    if (!this.drag) return;
    const item = this.items.find((x) => x.id === this.drag!.itemId);
    if (!item) return;

    const rect = this.frameEl.getBoundingClientRect();
    const dx = (e.clientX - this.drag.startX) / Math.max(1, rect.width);
    const dy = (e.clientY - this.drag.startY) / Math.max(1, rect.height);

    if (this.drag.kind === 'move') {
      item.x = clamp(this.drag.origX + dx, 0, Math.max(0, 1 - item.w));
      item.y = clamp(this.drag.origY + dy, 0, Math.max(0, 1 - item.h));
    } else {
      item.w = clamp(this.drag.origW + dx, 0.08, Math.max(0.08, 1 - item.x));
      item.h = clamp(this.drag.origH + dy, 0.032, Math.max(0.032, 1 - item.y));
    }

    const domEl = this.itemsLayer.querySelector<HTMLElement>(`[data-item-id="${item.id}"]`);
    if (domEl) {
      domEl.style.left = `${(item.x * 100).toFixed(3)}%`;
      domEl.style.top = `${(item.y * 100).toFixed(3)}%`;
      domEl.style.width = `${(item.w * 100).toFixed(3)}%`;
      domEl.style.height = `${(item.h * 100).toFixed(3)}%`;
    }
  }

  private async exportSignedPdf(mode: 'save-as' | 'folio'): Promise<void> {
    if (this.items.length === 0) return;

    try {
      const originalBytes = await this.getPdfBytes();
      if (!originalBytes) {
        this.onToast(t('signErrorToast'));
        return;
      }

      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.load(originalBytes.slice(0), { ignoreEncryption: true });
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const pages = pdfDoc.getPages();

      const pngCache = new Map<string, Awaited<ReturnType<typeof pdfDoc.embedPng>>>();

      for (const item of this.items) {
        const page = pages[item.page - 1];
        if (!page) continue;
        const { width: pw, height: ph } = page.getSize();
        const x = item.x * pw;
        const w = item.w * pw;
        const h = item.h * ph;
        const y = ph - (item.y + item.h) * ph;

        if (item.kind === 'signature' && item.dataUrl) {
          let pngImage = pngCache.get(item.dataUrl);
          if (!pngImage) {
            pngImage = await pdfDoc.embedPng(dataUrlToUint8Array(item.dataUrl));
            pngCache.set(item.dataUrl, pngImage);
          }
          page.drawImage(pngImage, { x, y, width: w, height: h });
        } else if (item.kind === 'text' && item.text) {
          const fontSize = clamp(h * 0.52, 9, 26);
          page.drawText(item.text, {
            x: x + 2,
            y: y + Math.max(2, (h - fontSize) * 0.45),
            size: fontSize,
            font: helvetica,
            color: rgb(0.09, 0.09, 0.09)
          });
        }
      }

      const outBytes = await pdfDoc.save();
      const suggestedName = buildSignedFileName(this.bookName);

      if (mode === 'save-as') {
        await this.onSaveAs(outBytes, suggestedName);
      } else {
        await this.onSaveToFolio(outBytes, suggestedName);
      }
      this.onToast(t('signSavedToast'));
      this.close();
    } catch {
      this.onToast(t('signErrorToast'));
    }
  }
}
