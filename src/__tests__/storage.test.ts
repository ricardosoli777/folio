import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listArchivedBooks, resetDbConnectionCache } from '../storage';

type MockRecord = {
  id: string;
  name: string;
  size: number;
  numPages: number;
  addedAt?: number;
  lastOpened: number;
  lastPage?: number;
  markedPage?: number | null;
  coverDataUrl?: string | null;
  format?: 'pdf' | 'epub' | 'xml' | 'word' | 'excel';
  subtitle?: string;
  isNfe?: boolean;
  excerpt?: string;
  driveFileId?: string;
  data: ArrayBuffer;
};

const originalIndexedDb = globalThis.indexedDB;

function installMockIndexedDb(mock: IDBFactory | undefined): void {
  resetDbConnectionCache();
  Object.defineProperty(globalThis, 'indexedDB', {
    value: mock,
    configurable: true,
    writable: true
  });
}

afterEach(() => {
  installMockIndexedDb(originalIndexedDb);
  vi.restoreAllMocks();
});

describe('storage IndexedDB hardening', () => {
  it('lists archived books via openCursor, strips binary data, and sorts by lastOpened desc', async () => {
    const records: MockRecord[] = [
      {
        id: 'old::10',
        name: 'Old Book.pdf',
        size: 10,
        numPages: 50,
        lastOpened: 1000,
        lastPage: 5,
        format: 'pdf',
        data: new Uint8Array([1, 2, 3, 4]).buffer
      },
      {
        id: 'new::20',
        name: 'New Book.epub',
        size: 20,
        numPages: 120,
        lastOpened: 5000,
        lastPage: 12,
        markedPage: 10,
        format: 'epub',
        data: new Uint8Array([5, 6, 7, 8, 9]).buffer
      }
    ];

    let usedOpenCursor = false;
    let usedGetAll = false;

    const fakeDb = {
      objectStoreNames: { contains: () => true },
      createObjectStore: () => ({}),
      close: () => undefined,
      onversionchange: null,
      onclose: null,
      transaction: () => {
        const tx: Record<string, unknown> = {
          onerror: null,
          onabort: null,
          oncomplete: null,
          objectStore: () => ({
            getAll: () => {
              usedGetAll = true;
              throw new Error('getAll should not be called');
            },
            openCursor: () => {
              usedOpenCursor = true;
              const req: {
                result: { value: MockRecord; continue: () => void } | null;
                onsuccess: (() => void) | null;
                onerror: (() => void) | null;
              } = {
                result: null,
                onsuccess: null,
                onerror: null
              };
              let idx = 0;
              const step = () => {
                queueMicrotask(() => {
                  if (idx < records.length) {
                    const value = records[idx++];
                    req.result = { value, continue: step };
                  } else {
                    req.result = null;
                  }
                  req.onsuccess?.();
                });
              };
              step();
              return req;
            }
          })
        };
        return tx;
      }
    };

    const mockFactory = {
      open: () => {
        const openReq: {
          result: typeof fakeDb;
          onsuccess: (() => void) | null;
          onerror: (() => void) | null;
          onblocked: (() => void) | null;
          onupgradeneeded: (() => void) | null;
        } = {
          result: fakeDb,
          onsuccess: null,
          onerror: null,
          onblocked: null,
          onupgradeneeded: null
        };
        queueMicrotask(() => {
          openReq.onsuccess?.();
        });
        return openReq;
      }
    } as unknown as IDBFactory;

    installMockIndexedDb(mockFactory);

    const books = await listArchivedBooks();
    expect(usedOpenCursor).toBe(true);
    expect(usedGetAll).toBe(false);
    expect(books).toHaveLength(2);
    expect(books.map((b) => b.id)).toEqual(['new::20', 'old::10']);
    expect('data' in books[0]).toBe(false);
    expect('data' in books[1]).toBe(false);
  });

  it('resolves cleanly to [] when indexedDB is undefined', async () => {
    installMockIndexedDb(undefined);
    await expect(listArchivedBooks()).resolves.toEqual([]);
  });

  it('resolves cleanly when open() is blocked', async () => {
    const mockFactory = {
      open: () => {
        const openReq: {
          onsuccess: (() => void) | null;
          onerror: (() => void) | null;
          onblocked: (() => void) | null;
          onupgradeneeded: (() => void) | null;
        } = {
          onsuccess: null,
          onerror: null,
          onblocked: null,
          onupgradeneeded: null
        };
        queueMicrotask(() => {
          openReq.onblocked?.();
        });
        return openReq;
      }
    } as unknown as IDBFactory;

    installMockIndexedDb(mockFactory);
    await expect(listArchivedBooks()).resolves.toEqual([]);
  });

  it('resolves cleanly when a transaction aborts', async () => {
    const fakeDb = {
      objectStoreNames: { contains: () => true },
      createObjectStore: () => ({}),
      close: () => undefined,
      onversionchange: null,
      onclose: null,
      transaction: () => {
        const tx: {
          onerror: (() => void) | null;
          onabort: (() => void) | null;
          oncomplete: (() => void) | null;
          objectStore: () => { openCursor: () => Record<string, unknown> };
        } = {
          onerror: null,
          onabort: null,
          oncomplete: null,
          objectStore: () => ({
            openCursor: () => {
              const req = { result: null, onsuccess: null, onerror: null };
              queueMicrotask(() => {
                tx.onabort?.();
              });
              return req;
            }
          })
        };
        return tx;
      }
    };

    const mockFactory = {
      open: () => {
        const openReq: {
          result: typeof fakeDb;
          onsuccess: (() => void) | null;
          onerror: (() => void) | null;
          onblocked: (() => void) | null;
          onupgradeneeded: (() => void) | null;
        } = {
          result: fakeDb,
          onsuccess: null,
          onerror: null,
          onblocked: null,
          onupgradeneeded: null
        };
        queueMicrotask(() => {
          openReq.onsuccess?.();
        });
        return openReq;
      }
    } as unknown as IDBFactory;

    installMockIndexedDb(mockFactory);
    await expect(listArchivedBooks()).resolves.toEqual([]);
  });
});

describe('service worker template hardening', () => {
  it('uses network-first navigation and never falls back to HTML for failed static assets', () => {
    const viteConfigPath = path.resolve(process.cwd(), 'vite.config.ts');
    const source = fs.readFileSync(viteConfigPath, 'utf8');
    expect(source).toContain('function fetchWithTimeout(');
    expect(source).toContain("fetchWithTimeout('./', { cache: 'no-cache' }, 3500)");
    expect(source).toContain("statusText: 'Stale Asset'");
    expect(source).not.toContain(".catch(() => caches.match('./'))");
  });
});
