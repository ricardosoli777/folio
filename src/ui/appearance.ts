import { getLocale, setLocale, t } from '../i18n';
import {
  DEFAULT_APPEARANCE,
  FONT_OPTIONS,
  PAPER_THEMES,
  THEME_ORDER,
  applyAppearanceToDocument
} from '../themes';
import type {
  AppearanceSettings,
  DocFormat,
  FontFamilyId,
  PageMarginId,
  ReadingEngine,
  TextAlignId,
  ThemeId,
  ViewMode
} from '../types';

export interface AppearanceControllerOptions {
  initial: AppearanceSettings;
  onChange: (next: AppearanceSettings, changedKeys: Array<keyof AppearanceSettings>) => void;
}

export class AppearanceController {
  private settings: AppearanceSettings;
  private onChange: AppearanceControllerOptions['onChange'];
  private activeFormat: DocFormat | null = null;

  private panel = document.getElementById('appearance-panel')!;
  private backdrop = document.getElementById('appearance-backdrop')!;
  private triggerBtn = document.getElementById('btn-appearance')!;
  private closeBtn = document.getElementById('btn-appearance-close')!;
  private themeGrid = document.getElementById('theme-grid')!;
  private fontGrid = document.getElementById('font-grid')!;

  private modeSection = document.getElementById('appearance-mode-section')!;
  private sliderFontSize = document.getElementById('slider-font-size') as HTMLInputElement;
  private fontSizeReadout = document.getElementById('font-size-readout')!;
  private btnFontDec = document.getElementById('btn-font-dec')!;
  private btnFontInc = document.getElementById('btn-font-inc')!;

  private sliderLineHeight = document.getElementById('slider-line-height') as HTMLInputElement;
  private outLineHeight = document.getElementById('out-line-height')!;
  private sliderParaSpacing = document.getElementById('slider-para-spacing') as HTMLInputElement;
  private outParaSpacing = document.getElementById('out-para-spacing')!;
  private rowParaSpacing = document.getElementById('row-para-spacing')!;
  private rowPageMargin = document.getElementById('row-page-margin')!;
  private rowTextAlign = document.getElementById('row-text-align')!;
  private sliderWarmth = document.getElementById('slider-warmth') as HTMLInputElement;
  private outWarmth = document.getElementById('out-warmth')!;
  private sliderBrightness = document.getElementById('slider-brightness') as HTMLInputElement;
  private outBrightness = document.getElementById('out-brightness')!;
  private sliderContrast = document.getElementById('slider-contrast') as HTMLInputElement;
  private outContrast = document.getElementById('out-contrast')!;
  private toggleTexture = document.getElementById('toggle-texture') as HTMLInputElement;
  private resetBtn = document.getElementById('btn-reset-appearance')!;
  private spreadNote = document.getElementById('spread-note')!;
  private pdfViewModesRow = document.getElementById('appearance-view-modes')!;
  private sizeSection = document.getElementById('typography-size-section')!;
  private fontSection = document.getElementById('typography-font-section')!;
  private lineHeightRow = document.getElementById('row-line-height')!;
  private translateSection = document.getElementById('translate-section')!;
  private rowLiveTranslate = document.getElementById('row-live-translate')!;
  private aiSection = document.getElementById('ai-section')!;
  private cropSection = document.getElementById('crop-section')!;
  private ttsSection = document.getElementById('tts-section')!;

  constructor(options: AppearanceControllerOptions) {
    this.settings = { ...options.initial };
    this.onChange = options.onChange;

    this.renderSwatches();
    this.renderFontCards();
    this.bindEvents();
    this.syncControls();
    applyAppearanceToDocument(this.settings);
  }

  get current(): AppearanceSettings {
    return { ...this.settings };
  }

  setActiveFormat(format: DocFormat | null): void {
    this.activeFormat = format;
    this.syncControls();
  }

  isOpen(): boolean {
    return !this.panel.hidden;
  }

  open(): void {
    this.panel.hidden = false;
    this.backdrop.hidden = false;
    this.triggerBtn.setAttribute('aria-expanded', 'true');
    this.syncControls();
  }

  close(): void {
    this.panel.hidden = true;
    this.backdrop.hidden = true;
    this.triggerBtn.setAttribute('aria-expanded', 'false');
  }

  toggle(): void {
    if (this.isOpen()) this.close();
    else this.open();
  }

  refreshTranslations(): void {
    this.renderSwatches();
    this.renderFontCards();
    this.syncControls();
  }

  update(patch: Partial<AppearanceSettings>): void {
    const changed = Object.keys(patch) as Array<keyof AppearanceSettings>;
    this.settings = { ...this.settings, ...patch };
    applyAppearanceToDocument(this.settings);
    this.syncControls();
    this.onChange(this.current, changed);
  }

  adjustFontSize(delta: number): void {
    const base = Number(this.settings.fontSize);
    const safeBase = Number.isFinite(base) ? base : DEFAULT_APPEARANCE.fontSize;
    const next = Math.max(15, Math.min(34, safeBase + delta));
    if (next !== this.settings.fontSize) {
      this.update({ fontSize: next });
    }
  }

  syncSpreadAvailability(): void {
    const canSpread = window.innerWidth >= 900;
    const isPdfOriginal =
      (this.activeFormat === null || this.activeFormat === 'pdf') &&
      this.settings.readingEngine === 'pdf';
    this.spreadNote.hidden = canSpread || !isPdfOriginal;
    document.querySelectorAll<HTMLButtonElement>('[data-view-mode="spread"]').forEach((btn) => {
      btn.disabled = !canSpread;
    });
  }

  private renderSwatches(): void {
    this.themeGrid.innerHTML = '';

    for (const id of THEME_ORDER) {
      const theme = PAPER_THEMES[id];

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'theme-card';
      card.dataset.themeId = id;
      card.innerHTML = `
        <span class="theme-chip" style="background:${theme.paperBg};color:${theme.swatchInk}">Aa</span>
        <span class="theme-card-meta">
          <strong>${t(theme.nameKey)}</strong>
          <span>${t(theme.subtitleKey)}</span>
        </span>
      `;
      card.addEventListener('click', () => this.setTheme(id));
      this.themeGrid.appendChild(card);
    }
  }

  private renderFontCards(): void {
    this.fontGrid.innerHTML = '';
    for (const font of FONT_OPTIONS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'font-card';
      card.dataset.fontId = font.id;
      card.innerHTML = `
        <span class="font-card-sample" style="font-family:${font.stack}">${font.sample}</span>
        <span class="font-card-meta">
          <strong style="font-family:${font.stack}">${font.name}</strong>
          <span>${t(font.subtitleKey)}</span>
        </span>
      `;
      card.addEventListener('click', () => this.setFontFamily(font.id));
      this.fontGrid.appendChild(card);
    }
  }

  private setTheme(id: ThemeId): void {
    this.update({ theme: id });
  }

  private setFontFamily(id: FontFamilyId): void {
    this.update({ fontFamily: id });
  }

  private bindEvents(): void {
    this.triggerBtn.addEventListener('click', () => this.toggle());
    this.closeBtn.addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', () => this.close());

    document.querySelectorAll<HTMLButtonElement>('[data-engine]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const engine = btn.dataset.engine as ReadingEngine;
        this.update({ readingEngine: engine });
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-view-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.viewMode as ViewMode;
        if (mode === 'spread' && window.innerWidth < 900) return;
        this.update({ viewMode: mode });
      });
    });

    this.sliderFontSize.addEventListener('input', () => {
      this.update({ fontSize: Number(this.sliderFontSize.value) });
    });
    this.btnFontDec.addEventListener('click', () => this.adjustFontSize(-1));
    this.btnFontInc.addEventListener('click', () => this.adjustFontSize(1));

    document.querySelectorAll<HTMLButtonElement>('[data-font-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const size = Number(btn.dataset.fontPreset);
        if (Number.isFinite(size)) {
          this.update({ fontSize: size });
        }
      });
    });

    this.sliderLineHeight.addEventListener('input', () => {
      this.update({ lineHeight: Number(this.sliderLineHeight.value) });
    });
    this.sliderParaSpacing.addEventListener('input', () => {
      this.update({ paragraphSpacing: Number(this.sliderParaSpacing.value) });
    });
    document.querySelectorAll<HTMLButtonElement>('[data-page-margin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pageMargin = btn.dataset.pageMargin as PageMarginId;
        if (pageMargin === 'narrow' || pageMargin === 'normal' || pageMargin === 'wide') {
          this.update({ pageMargin });
        }
      });
    });
    document.querySelectorAll<HTMLButtonElement>('[data-text-align]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const textAlign = btn.dataset.textAlign as TextAlignId;
        if (textAlign === 'justify' || textAlign === 'left') {
          this.update({ textAlign });
        }
      });
    });
    document.querySelectorAll<HTMLButtonElement>('[data-comfort-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.comfortPreset;
        if (preset === 'day') {
          this.update({
            theme: 'polen',
            brightness: 1.0,
            contrast: 1.06,
            warmth: 0.03,
            lineHeight: 1.68
          });
        } else if (preset === 'night') {
          this.update({
            theme: 'noturno',
            brightness: 0.86,
            contrast: 1.02,
            warmth: 0,
            lineHeight: 1.75
          });
        } else if (preset === 'study') {
          this.update({
            theme: 'eink',
            brightness: 0.96,
            contrast: 1.12,
            warmth: 0.02,
            lineHeight: 1.62,
            textAlign: 'left',
            pageMargin: 'normal'
          });
        }
      });
    });
    this.sliderWarmth.addEventListener('input', () => {
      this.update({ warmth: Number(this.sliderWarmth.value) });
    });
    this.sliderBrightness.addEventListener('input', () => {
      this.update({ brightness: Number(this.sliderBrightness.value) });
    });
    this.sliderContrast.addEventListener('input', () => {
      this.update({ contrast: Number(this.sliderContrast.value) });
    });
    this.toggleTexture.addEventListener('change', () => {
      this.update({ texture: this.toggleTexture.checked });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lang = btn.dataset.lang;
        if (lang === 'pt-BR' || lang === 'en') {
          setLocale(lang);
        }
      });
    });

    this.resetBtn.addEventListener('click', () => {
      this.update({
        ...DEFAULT_APPEARANCE,
        readingEngine: this.settings.readingEngine,
        viewMode: this.settings.viewMode
      });
    });

    window.addEventListener('resize', () => this.syncSpreadAvailability());
  }

  private syncControls(): void {
    const fmt = this.activeFormat;
    const isPdf = fmt === null || fmt === 'pdf';
    const isWord = fmt === 'word' || fmt === 'epub';
    const isStructured = fmt === 'xml' || fmt === 'excel';
    const isReflow = isWord || (isPdf && this.settings.readingEngine === 'reflow');

    this.modeSection.hidden = !isPdf;
    this.pdfViewModesRow.hidden = !isPdf || isReflow;
    this.sizeSection.hidden = isPdf && !isReflow;
    this.fontSection.hidden = isStructured || (isPdf && !isReflow);
    const hideReflowFine = isStructured || (isPdf && !isReflow);
    this.lineHeightRow.hidden = hideReflowFine;
    this.rowParaSpacing.hidden = hideReflowFine;
    this.rowPageMargin.hidden = hideReflowFine;
    this.rowTextAlign.hidden = hideReflowFine;
    this.translateSection.hidden = fmt !== 'pdf' && fmt !== 'word' && fmt !== 'epub';
    this.rowLiveTranslate.hidden = fmt !== 'pdf';
    this.aiSection.hidden = fmt !== 'pdf' && fmt !== 'word' && fmt !== 'epub';
    this.cropSection.hidden = fmt !== 'pdf';
    this.ttsSection.hidden = fmt !== 'pdf' && fmt !== 'word' && fmt !== 'epub';

    document.querySelectorAll<HTMLButtonElement>('[data-engine]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.engine === this.settings.readingEngine);
    });

    document.querySelectorAll<HTMLButtonElement>('[data-view-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.viewMode === this.settings.viewMode);
    });

    this.sliderFontSize.value = String(this.settings.fontSize);
    this.fontSizeReadout.textContent = `${this.settings.fontSize}px`;
    document.querySelectorAll<HTMLButtonElement>('[data-font-preset]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.fontPreset) === this.settings.fontSize);
    });

    this.fontGrid.querySelectorAll<HTMLButtonElement>('[data-font-id]').forEach((el) => {
      el.classList.toggle('active', el.dataset.fontId === this.settings.fontFamily);
    });

    this.themeGrid.querySelectorAll<HTMLButtonElement>('[data-theme-id]').forEach((el) => {
      el.classList.toggle('active', el.dataset.themeId === this.settings.theme);
    });

    this.sliderLineHeight.value = String(this.settings.lineHeight);
    this.outLineHeight.textContent = this.settings.lineHeight.toFixed(2);

    const paraGap = this.settings.paragraphSpacing ?? 0.6;
    this.sliderParaSpacing.value = String(paraGap);
    this.outParaSpacing.textContent = `${paraGap.toFixed(1)}em`;

    document.querySelectorAll<HTMLButtonElement>('[data-page-margin]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pageMargin === (this.settings.pageMargin ?? 'normal'));
    });
    document.querySelectorAll<HTMLButtonElement>('[data-text-align]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.textAlign === (this.settings.textAlign ?? 'justify'));
    });

    this.sliderWarmth.value = String(this.settings.warmth);
    this.outWarmth.textContent = `${Math.round((this.settings.warmth / 0.28) * 100)}%`;

    this.sliderBrightness.value = String(this.settings.brightness);
    this.outBrightness.textContent = `${Math.round(this.settings.brightness * 100)}%`;

    this.sliderContrast.value = String(this.settings.contrast);
    this.outContrast.textContent = `${Math.round(this.settings.contrast * 100)}%`;

    this.toggleTexture.checked = this.settings.texture;

    const locale = getLocale();
    document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === locale);
    });

    this.syncSpreadAvailability();
  }
}
