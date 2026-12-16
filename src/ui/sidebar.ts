import { t } from '../i18n';
import type { PdfEngine } from '../pdfEngine';
import type { OutlineNode } from '../types';

export interface SidebarOptions {
  engine: PdfEngine;
  onJumpToPage: (page: number) => void;
  onToggleBookmark: (page: number) => void;
}

export class SidebarController {
  private engine: PdfEngine;
  private onJumpToPage: (page: number) => void;
  private onToggleBookmark: (page: number) => void;

  private sidebar = document.getElementById('sidebar')!;
  private backdrop = document.getElementById('sidebar-backdrop')!;
  private triggerBtn = document.getElementById('btn-sidebar')!;
  private panelOutline = document.getElementById('panel-outline')!;
  private panelThumbs = document.getElementById('panel-thumbs')!;
  private panelBookmarks = document.getElementById('panel-bookmarks')!;

  private thumbObserver: IntersectionObserver | null = null;
  private currentPage = 1;
  private numPages = 0;
  private markedPage: number | null = null;
  private bookmarks: number[] = [];
  private thumbsBuilt = false;

  constructor(options: SidebarOptions) {
    this.engine = options.engine;
    this.onJumpToPage = options.onJumpToPage;
    this.onToggleBookmark = options.onToggleBookmark;

    this.bindEvents();
  }

  isOpen(): boolean {
    return !this.sidebar.hidden;
  }

  open(): void {
    this.sidebar.hidden = false;
    this.backdrop.hidden = false;
    if (!this.thumbsBuilt && this.numPages > 0) {
      const activeTab = this.sidebar.querySelector<HTMLButtonElement>('.tab-btn.active')?.dataset.tab;
      if (activeTab === 'thumbs') {
        this.buildThumbnails();
      }
    }
  }

  close(): void {
    this.sidebar.hidden = true;
    this.backdrop.hidden = true;
  }

  toggle(): void {
    if (this.isOpen()) this.close();
    else this.open();
  }

  async loadDocument(
    numPages: number,
    bookmarks: number[],
    markedPage: number | null,
    currentPage: number
  ): Promise<void> {
    this.numPages = numPages;
    this.bookmarks = [...bookmarks];
    this.markedPage = markedPage;
    this.currentPage = currentPage;
    this.thumbsBuilt = false;
    this.panelThumbs.innerHTML = '';
    this.thumbObserver?.disconnect();

    this.renderBookmarks();
    const outline = await this.engine.extractOutline();
    this.renderOutline(outline);
  }

  updateBookmarks(bookmarks: number[], markedPage: number | null): void {
    this.bookmarks = [...bookmarks];
    this.markedPage = markedPage;
    this.renderBookmarks();
  }

  updateCurrentPage(page: number): void {
    this.currentPage = page;
    this.panelThumbs.querySelectorAll<HTMLElement>('.thumb-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.page) === page);
    });
  }

  clear(): void {
    this.numPages = 0;
    this.thumbsBuilt = false;
    this.thumbObserver?.disconnect();
    this.panelOutline.innerHTML = '';
    this.panelThumbs.innerHTML = '';
    this.panelBookmarks.innerHTML = '';
    this.close();
  }

  private bindEvents(): void {
    this.triggerBtn.addEventListener('click', () => this.toggle());
    this.backdrop.addEventListener('click', () => this.close());

    this.sidebar.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        this.sidebar.querySelectorAll('.tab-btn').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        this.sidebar.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        document.getElementById(`panel-${tab}`)?.classList.add('active');

        if (tab === 'thumbs' && !this.thumbsBuilt && this.numPages > 0) {
          this.buildThumbnails();
        }
      });
    });
  }

  private renderOutline(nodes: OutlineNode[]): void {
    if (!nodes.length) {
      this.panelOutline.innerHTML = `<p class="empty-note">${t('outlineEmpty')}</p>`;
      return;
    }

    const container = document.createElement('div');
    container.className = 'outline-list';

    const appendNodes = (items: OutlineNode[], depth: number) => {
      for (const node of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'outline-item';
        btn.style.paddingLeft = `${10 + depth * 14}px`;

        const label = document.createElement('span');
        label.textContent = node.title;
        const pageTag = document.createElement('span');
        pageTag.style.color = 'var(--ui-muted)';
        pageTag.textContent = node.page ? String(node.page) : '';

        btn.append(label, pageTag);
        if (node.page) {
          btn.addEventListener('click', () => {
            this.onJumpToPage(node.page!);
            this.close();
          });
        } else {
          btn.disabled = true;
        }
        container.appendChild(btn);

        if (node.children.length) {
          appendNodes(node.children, depth + 1);
        }
      }
    };

    appendNodes(nodes, 0);
    this.panelOutline.innerHTML = '';
    this.panelOutline.appendChild(container);
  }

  private buildThumbnails(): void {
    this.thumbsBuilt = true;
    const grid = document.createElement('div');
    grid.className = 'thumbs-grid';

    this.thumbObserver?.disconnect();
    this.thumbObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const btn = entry.target as HTMLElement;
          const canvas = btn.querySelector('canvas');
          const page = Number(btn.dataset.page);
          if (canvas && !btn.dataset.rendered) {
            btn.dataset.rendered = '1';
            void this.engine.renderThumbnail(page, canvas, 120);
          }
        }
      },
      { root: this.sidebar.querySelector('.sidebar-body'), rootMargin: '240px 0px' }
    );

    for (let page = 1; page <= this.numPages; page++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thumb-btn';
      btn.dataset.page = String(page);
      if (page === this.currentPage) btn.classList.add('active');

      const canvas = document.createElement('canvas');
      canvas.width = 110;
      canvas.height = 154;

      const label = document.createElement('span');
      label.textContent = String(page);

      btn.append(canvas, label);
      btn.addEventListener('click', () => {
        this.onJumpToPage(page);
        this.close();
      });

      grid.appendChild(btn);
      this.thumbObserver.observe(btn);
    }

    this.panelThumbs.innerHTML = '';
    this.panelThumbs.appendChild(grid);
  }

  private renderBookmarks(): void {
    const pagesSet = new Set<number>(this.bookmarks);
    if (this.markedPage) pagesSet.add(this.markedPage);
    const pages = Array.from(pagesSet).sort((a, b) => a - b);

    if (pages.length === 0) {
      this.panelBookmarks.innerHTML = `<p class="empty-note">${t('bookmarksEmpty')}</p>`;
      return;
    }

    const list = document.createElement('div');
    list.className = 'bookmark-list';

    for (const page of pages) {
      const row = document.createElement('div');
      row.className = 'bookmark-row';

      const jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'bookmark-jump';
      jumpBtn.textContent = t('bookmarkPageLabel', { page });

      if (this.markedPage === page) {
        const badge = document.createElement('span');
        badge.className = 'stopped-pill';
        badge.textContent = t('bookmarkStoppedBadge');
        jumpBtn.appendChild(badge);
      }

      jumpBtn.addEventListener('click', () => {
        this.onJumpToPage(page);
        this.close();
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'icon-btn small';
      removeBtn.setAttribute('aria-label', t('removeBookmarkAria'));
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => this.onToggleBookmark(page));

      row.append(jumpBtn, removeBtn);
      list.appendChild(row);
    }

    this.panelBookmarks.innerHTML = '';
    this.panelBookmarks.appendChild(list);
  }
}
