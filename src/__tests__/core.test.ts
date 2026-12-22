import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanDictWord } from '../dictionary';
import { parseCsvRows } from '../docEngines/excelEngine';
import { looksLikeGeminiKey } from '../geminiApi';
import { getReadingSummary, recordPageTurn, recordReadingSeconds } from '../readingStats';
import { sanitizeTextForSpeech } from '../ttsReader';
import type { BookMeta, BookProgress } from '../types';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mock: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mock,
    configurable: true
  });
}

describe('looksLikeGeminiKey', () => {
  it('accepts classic AIza and new Google AI Studio dotted auth keys', () => {
    expect(looksLikeGeminiKey('AIzaSyFakeKeyForUnitTest1234567890')).toBe(true);
    expect(looksLikeGeminiKey('AQ.Ab8RN6FakeAuthKeyValue1234567890abcdef')).toBe(true);
  });

  it('rejects OpenAI/OpenRouter keys, whitespace, and short strings', () => {
    expect(looksLikeGeminiKey('sk-or-v1-123456789012345678901234567890')).toBe(false);
    expect(looksLikeGeminiKey('sk-proj-123456789012345678901234567890')).toBe(false);
    expect(looksLikeGeminiKey('AQ.has spaces inside key 123456')).toBe(false);
    expect(looksLikeGeminiKey('too-short')).toBe(false);
  });
});

describe('sanitizeTextForSpeech', () => {
  it('strips decorative symbols while keeping meaningful ones', () => {
    const raw = '**Olá** --- mundo... [1] veja user@example.com, © 2026, -5°C em 19/12/2026 e bem-estar.';
    const clean = sanitizeTextForSpeech(raw);
    expect(clean).not.toContain('*');
    expect(clean).not.toContain('---');
    expect(clean).not.toContain('[1]');
    expect(clean).not.toContain('...');
    expect(clean).toContain('user@example.com');
    expect(clean).toContain('© 2026');
    expect(clean).toContain('-5°C');
    expect(clean).toContain('19/12/2026');
    expect(clean).toContain('bem-estar');
  });

  it('strips US$, U$, U$S, USD, and bare $ before numbers while preserving R$ and ordinary words', () => {
    expect(
      sanitizeTextForSpeech('O plano custa US$ 9,90 ou US$100, U$ 50, U$S 25, USD 12.50 e $40.')
    ).toBe('O plano custa 9,90 ou 100, 50, 25, 12.50 e 40.');
    expect(sanitizeTextForSpeech('He told us 5 times that it costs R$ 19,90.')).toBe(
      'He told us 5 times that it costs R$ 19,90.'
    );
  });
});

describe('cleanDictWord', () => {
  it('strips edge punctuation and keeps Portuguese accents', () => {
    expect(cleanDictWord('“Coração!”')).toBe('coração');
    expect(cleanDictWord('  livros, antigos ')).toBe('livros');
  });
});

describe('parseCsvRows', () => {
  it('parses comma CSV with quoted fields and CRLF', () => {
    const rows = parseCsvRows('\uFEFFNome,Valor\r\n"Livro, Ed. 1",19.90\r\n');
    expect(rows).toEqual([
      ['Nome', 'Valor'],
      ['Livro, Ed. 1', '19.90']
    ]);
  });

  it('auto-detects semicolon delimiter for Brazilian CSVs', () => {
    const rows = parseCsvRows('Item;Total\nCafé;12,50');
    expect(rows).toEqual([
      ['Item', 'Total'],
      ['Café', '12,50']
    ]);
  });
});

describe('readingStats', () => {
  beforeEach(() => {
    installMemoryLocalStorage();
  });

  it('classifies finished, in-progress, unread books and tracks streak', () => {
    recordReadingSeconds(180);
    recordPageTurn();

    const books: BookMeta[] = [
      { id: 'b1', name: 'Done.pdf', size: 1, numPages: 100, addedAt: 1, lastOpened: 3, lastPage: 100, markedPage: null, coverDataUrl: null, format: 'pdf' },
      { id: 'b2', name: 'Reading.epub', size: 1, numPages: 100, addedAt: 1, lastOpened: 2, lastPage: 30, markedPage: 30, coverDataUrl: null, format: 'epub' },
      { id: 'b3', name: 'Unread.pdf', size: 1, numPages: 100, addedAt: 1, lastOpened: 1, lastPage: 1, markedPage: null, coverDataUrl: null, format: 'pdf' }
    ];
    const progMap: Record<string, BookProgress> = {
      b1: { lastPage: 100, markedPage: null, bookmarks: [], highlights: [] },
      b2: { lastPage: 30, markedPage: 30, bookmarks: [], highlights: [{ id: 'h1', page: 5, text: 'ok', color: 'yellow', createdAt: 1 }] },
      b3: { lastPage: 1, markedPage: null, bookmarks: [], highlights: [] }
    };

    const summary = getReadingSummary(books, (id) => progMap[id], 'pt-BR');
    expect(summary.finishedCount).toBe(1);
    expect(summary.inProgressCount).toBe(1);
    expect(summary.unreadCount).toBe(1);
    expect(summary.totalHighlights).toBe(1);
    expect(summary.totalMinutes).toBe(3);
    expect(summary.streakDays).toBe(1);
  });
});

describe('manifest.webmanifest file_handlers and icons', () => {
  it('defines valid PNG icons including 48x48 and 256x256 on file_handlers without combined purposes', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const manifestPath = path.join(publicDir, 'manifest.webmanifest');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      icons: Array<{ src: string; sizes?: string; type?: string; purpose?: string }>;
      file_handlers: Array<{
        name?: string;
        accept: Record<string, string[]>;
        icons?: Array<{ src: string; sizes?: string; type?: string }>;
      }>;
    };

    expect(manifest.icons.length).toBeGreaterThanOrEqual(5);
    for (const icon of manifest.icons) {
      expect(icon.purpose).not.toBe('any maskable');
      const rel = icon.src.replace(/^\.?\//, '');
      expect(fs.existsSync(path.join(publicDir, rel))).toBe(true);
    }

    const handler = manifest.file_handlers[0];
    expect(handler.name).toBeTruthy();
    expect(handler.accept['application/pdf']).toContain('.pdf');
    expect(handler.icons && handler.icons.length).toBeGreaterThanOrEqual(2);
    const sizes = (handler.icons ?? []).map((i) => i.sizes);
    expect(sizes).toContain('48x48');
    expect(sizes).toContain('256x256');
    for (const icon of handler.icons ?? []) {
      expect(icon.type).toBe('image/png');
      const rel = icon.src.replace(/^\.?\//, '');
      expect(fs.existsSync(path.join(publicDir, rel))).toBe(true);
    }
  });
});
