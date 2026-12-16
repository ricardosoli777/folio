import { t } from '../i18n';
import type { PdfEngine } from '../pdfEngine';
import type { SearchMatch } from '../types';

export interface SearchControllerOptions {
  engine: PdfEngine;
  onJumpToPage: (page: number) => void;
}

export class SearchController {
  private engine: PdfEngine;
  private onJumpToPage: (page: number) => void;

  private panel = document.getElementById('search-panel')!;
  private triggerBtn = document.getElementById('btn-search')!;
  private input = document.getElementById('search-input') as HTMLInputElement;
  private countEl = document.getElementById('search-count')!;
  private statusEl = document.getElementById('search-status')!;
  private resultsEl = document.getElementById('search-results')!;
  private prevBtn = document.getElementById('btn-search-prev')!;
  private nextBtn = document.getElementById('btn-search-next')!;
  private closeBtn = document.getElementById('btn-search-close')!;

  private matches: SearchMatch[] = [];
  private activeIdx = -1;
  private debounceTimer: number | null = null;
  private activeToken: { cancelled: boolean } | null = null;

  constructor(options: SearchControllerOptions) {
    this.engine = options.engine;
    this.onJumpToPage = options.onJumpToPage;
    this.bindEvents();
  }

  isOpen(): boolean {
    return !this.panel.hidden;
  }

  open(): void {
    this.panel.hidden = false;
    this.input.focus();
    this.input.select();
  }

  close(): void {
    this.panel.hidden = true;
    if (this.activeToken) this.activeToken.cancelled = true;
  }

  toggle(): void {
    if (this.isOpen()) this.close();
    else this.open();
  }

  reset(): void {
    if (this.activeToken) this.activeToken.cancelled = true;
    this.matches = [];
    this.activeIdx = -1;
    this.input.value = '';
    this.countEl.textContent = '0/0';
    this.statusEl.hidden = true;
    this.resultsEl.innerHTML = '';
    this.close();
  }

  private bindEvents(): void {
    this.triggerBtn.addEventListener('click', () => this.toggle());
    this.closeBtn.addEventListener('click', () => this.close());
    this.prevBtn.addEventListener('click', () => this.step(-1));
    this.nextBtn.addEventListener('click', () => this.step(1));

    this.input.addEventListener('input', () => {
      if (this.debounceTimer !== null) window.clearTimeout(this.debounceTimer);
      this.debounceTimer = window.setTimeout(() => void this.runSearch(), 280);
    });

    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (this.matches.length > 0) {
          this.step(e.shiftKey ? -1 : 1);
        } else {
          void this.runSearch();
        }
      } else if (e.key === 'Escape') {
        this.close();
      }
    });
  }

  private async runSearch(): Promise<void> {
    if (this.activeToken) this.activeToken.cancelled = true;

    const query = this.input.value.trim();
    this.resultsEl.innerHTML = '';
    this.matches = [];
    this.activeIdx = -1;

    if (query.length < 2) {
      this.countEl.textContent = '0/0';
      this.statusEl.hidden = false;
      this.statusEl.textContent = t('searchPromptHint');
      return;
    }

    const token = { cancelled: false };
    this.activeToken = token;
    this.statusEl.hidden = false;

    const found = await this.engine.searchDocument(
      query,
      (page, total) => {
        if (!token.cancelled) {
          this.statusEl.textContent = t('searchScanning', { page, total });
        }
      },
      token
    );

    if (token.cancelled) return;

    this.matches = found;
    if (found.length === 0) {
      this.countEl.textContent = '0/0';
      this.statusEl.textContent = t('searchNone');
      return;
    }

    this.statusEl.hidden = true;
    this.renderResults();
    this.selectMatch(0);
  }

  private renderResults(): void {
    this.resultsEl.innerHTML = '';
    this.matches.forEach((match, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-result-item';
      btn.innerHTML = `<strong>p. ${match.page}</strong><span></span>`;
      btn.querySelector('span')!.textContent = match.snippet;
      btn.addEventListener('click', () => this.selectMatch(idx));
      this.resultsEl.appendChild(btn);
    });
  }

  private step(delta: number): void {
    if (this.matches.length === 0) return;
    const next = (this.activeIdx + delta + this.matches.length) % this.matches.length;
    this.selectMatch(next);
  }

  private selectMatch(index: number): void {
    this.activeIdx = index;
    const match = this.matches[index];
    this.countEl.textContent = t('searchCount', {
      current: index + 1,
      total: this.matches.length
    });

    this.resultsEl.querySelectorAll<HTMLElement>('.search-result-item').forEach((el, i) => {
      el.classList.toggle('active', i === index);
      if (i === index) el.scrollIntoView({ block: 'nearest' });
    });

    this.onJumpToPage(match.page);
  }
}
