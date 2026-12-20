import { DEFAULT_APPEARANCE } from './themes';
import type {
  AppearanceSettings,
  BookHighlight,
  BookMeta,
  BookProgress,
  DocFormat,
  LibraryFoldersState,
  StoredBook
} from './types';

const SETTINGS_KEY = 'folio.settings.v2';
const KINDLE_MATTE_MIGRATION_KEY = 'folio.kindleMatte.v1';
const PROGRESS_PREFIX = 'folio.progress.v1.';
const LAST_BOOK_KEY = 'folio.lastBookId.v1';
const FOLDERS_KEY = 'folio.folders.v1';
const SAVED_SIGNATURE_KV_KEY = 'folio_saved_signature_v1';
const DB_NAME = 'folio-reader-db';
const DB_VERSION = 2;
const STORE_NAME = 'books';
const KV_STORE_NAME = 'kv';

export function detectDocFormat(fileName: string, mimeType = ''): DocFormat | null {
  const lower = fileName.toLowerCase();
  const mime = mimeType.toLowerCase();

  if (lower.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (lower.endsWith('.epub') || mime === 'application/epub+zip') return 'epub';
  if (lower.endsWith('.xml') || mime === 'text/xml' || mime === 'application/xml') return 'xml';
  if (
    lower.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'word';
  }
  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv') ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mime === 'application/vnd.ms-excel' ||
    mime === 'text/csv'
  ) {
    return 'excel';
  }
  return null;
}

export function loadSettings(): AppearanceSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      localStorage.setItem(KINDLE_MATTE_MIGRATION_KEY, '1');
      return { ...DEFAULT_APPEARANCE };
    }
    const parsed = JSON.parse(raw) as Partial<AppearanceSettings>;
    const merged: AppearanceSettings = {
      ...DEFAULT_APPEARANCE,
      ...parsed
    };
    if (!localStorage.getItem(KINDLE_MATTE_MIGRATION_KEY)) {
      if (merged.brightness >= 0.99) merged.brightness = 0.96;
      if (merged.contrast > 1.01) merged.contrast = 1;
      if (merged.lineHeight >= 1.74) merged.lineHeight = 1.68;
      localStorage.setItem(KINDLE_MATTE_MIGRATION_KEY, '1');
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function saveSettings(settings: AppearanceSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function getLastActiveBookId(): string | null {
  try {
    return localStorage.getItem(LAST_BOOK_KEY);
  } catch {
    return null;
  }
}

export function setLastActiveBookId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(LAST_BOOK_KEY, id);
    } else {
      localStorage.removeItem(LAST_BOOK_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadBookProgress(bookId: string): BookProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_PREFIX + bookId);
    if (!raw) return { lastPage: 1, markedPage: null, bookmarks: [], highlights: [] };
    const parsed = JSON.parse(raw) as Partial<BookProgress>;
    const highlights: BookHighlight[] = Array.isArray(parsed.highlights)
      ? parsed.highlights.filter(
          (h): h is BookHighlight =>
            Boolean(
              h &&
                typeof h === 'object' &&
                typeof h.id === 'string' &&
                typeof h.page === 'number' &&
                typeof h.text === 'string' &&
                (h.color === 'yellow' ||
                  h.color === 'green' ||
                  h.color === 'pink' ||
                  h.color === 'blue')
            )
        )
      : [];
    return {
      lastPage: typeof parsed.lastPage === 'number' && parsed.lastPage >= 1 ? parsed.lastPage : 1,
      markedPage:
        typeof parsed.markedPage === 'number' && parsed.markedPage >= 1 ? parsed.markedPage : null,
      bookmarks: Array.isArray(parsed.bookmarks)
        ? parsed.bookmarks.filter((n): n is number => typeof n === 'number' && n >= 1)
        : [],
      highlights,
      zoomMode: parsed.zoomMode,
      customScale: parsed.customScale,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0
    };
  } catch {
    return { lastPage: 1, markedPage: null, bookmarks: [] };
  }
}

export function saveBookProgress(
  bookId: string,
  progress: BookProgress,
  preserveUpdatedAt = false
): void {
  try {
    const payload: BookProgress = {
      ...progress,
      updatedAt: preserveUpdatedAt && progress.updatedAt ? progress.updatedAt : Date.now()
    };
    localStorage.setItem(PROGRESS_PREFIX + bookId, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;
let cachedIdbRef: IDBFactory | undefined = undefined;

export function resetDbConnectionCache(): void {
  cachedDbPromise = null;
  cachedIdbRef = undefined;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (cachedIdbRef !== indexedDB) {
    cachedDbPromise = null;
    cachedIdbRef = indexedDB;
  }
  if (cachedDbPromise) {
    return cachedDbPromise;
  }

  cachedDbPromise = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!db) {
        cachedDbPromise = null;
      }
      resolve(db);
    };
    const timer = setTimeout(() => {
      finish(null);
    }, 5000);

    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(KV_STORE_NAME)) {
          db.createObjectStore(KV_STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          cachedDbPromise = null;
        };
        db.onclose = () => {
          cachedDbPromise = null;
        };
        finish(db);
      };
      request.onerror = () => finish(null);
      request.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });

  return cachedDbPromise;
}

async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
}

export async function saveArchivedBook(book: StoredBook): Promise<void> {
  void requestPersistentStorage();
  const db = await openDb();
  if (!db) return;

  const safeRecord: StoredBook = {
    ...book,
    format: book.format ?? 'pdf',
    data: book.data.slice(0)
  };

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(safeRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function updateBookProgressInDb(
  id: string,
  lastPage: number,
  markedPage?: number | null
): Promise<void> {
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredBook | undefined;
        if (existing) {
          existing.lastPage = lastPage;
          existing.lastOpened = Date.now();
          if (markedPage !== undefined) {
            existing.markedPage = markedPage;
          }
          store.put(existing);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listArchivedBooks(): Promise<BookMeta[]> {
  const db = await openDb();
  if (!db) return [];

  return new Promise((resolve) => {
    const items: BookMeta[] = [];
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      items.sort((a, b) => b.lastOpened - a.lastOpened);
      resolve(items);
    };
    const timer = setTimeout(finish, 6000);

    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          finish();
          return;
        }
        const item = cursor.value as StoredBook | undefined;
        if (item && typeof item.id === 'string') {
          items.push({
            id: item.id,
            name: item.name,
            size: item.size,
            numPages: item.numPages,
            addedAt: item.addedAt ?? item.lastOpened,
            lastOpened: item.lastOpened,
            lastPage: item.lastPage ?? 1,
            markedPage: item.markedPage ?? null,
            coverDataUrl: item.coverDataUrl ?? null,
            format: item.format ?? 'pdf',
            subtitle: item.subtitle,
            isNfe: item.isNfe,
            excerpt: item.excerpt,
            driveFileId: item.driveFileId
          });
        }
        cursor.continue();
      };
      req.onerror = () => finish();
      tx.onerror = () => finish();
      tx.onabort = () => finish();
    } catch {
      finish();
    }
  });
}

export async function getArchivedBook(id: string): Promise<StoredBook | null> {
  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const book = req.result as StoredBook | undefined;
        if (!book) {
          resolve(null);
          return;
        }
        resolve({
          ...book,
          addedAt: book.addedAt ?? book.lastOpened,
          markedPage: book.markedPage ?? null,
          coverDataUrl: book.coverDataUrl ?? null,
          format: book.format ?? 'pdf',
          subtitle: book.subtitle,
          isNfe: book.isNfe,
          excerpt: book.excerpt,
          driveFileId: book.driveFileId,
          data: book.data.slice(0)
        });
      };
      req.onerror = () => resolve(null);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setBookDriveFileId(
  id: string,
  driveFileId: string | undefined
): Promise<void> {
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredBook | undefined;
        if (existing) {
          existing.driveFileId = driveFileId;
          store.put(existing);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteArchivedBook(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
  void setKvValue(AI_CHAT_KV_PREFIX + id, '');
}

export interface StoredAiMessage {
  role: 'user' | 'assistant';
  content: string;
}

const AI_CHAT_KV_PREFIX = 'folio_ai_chat_v1_';
const MAX_STORED_AI_TURNS = 30;

export async function loadBookAiHistory(bookId: string): Promise<StoredAiMessage[]> {
  if (!bookId) return [];
  try {
    const raw = await getKvValue(AI_CHAT_KV_PREFIX + bookId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is StoredAiMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string' &&
          m.content.trim().length > 0
      )
      .slice(-MAX_STORED_AI_TURNS);
  } catch {
    return [];
  }
}

export async function saveBookAiHistory(
  bookId: string,
  history: StoredAiMessage[]
): Promise<void> {
  if (!bookId) return;
  const trimmed = history
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim().length > 0)
    .slice(-MAX_STORED_AI_TURNS);
  if (trimmed.length === 0) {
    await setKvValue(AI_CHAT_KV_PREFIX + bookId, '');
    return;
  }
  await setKvValue(AI_CHAT_KV_PREFIX + bookId, JSON.stringify(trimmed));
}

export async function getKvValue(key: string): Promise<string> {
  const db = await openDb();
  if (!db) return '';

  return new Promise<string>((resolve) => {
    try {
      const tx = db.transaction(KV_STORE_NAME, 'readonly');
      const req = tx.objectStore(KV_STORE_NAME).get(key);
      req.onsuccess = () => {
        const rec = req.result as { value?: unknown } | undefined;
        resolve(typeof rec?.value === 'string' ? rec.value : '');
      };
      req.onerror = () => resolve('');
      tx.onerror = () => resolve('');
      tx.onabort = () => resolve('');
    } catch {
      resolve('');
    }
  });
}

export async function setKvValue(key: string, value: string): Promise<void> {
  const db = await openDb();
  if (!db) return;

  const clean = value.trim();
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(KV_STORE_NAME, 'readwrite');
      const store = tx.objectStore(KV_STORE_NAME);
      if (clean) {
        store.put({ key, value: clean, updatedAt: Date.now() });
      } else {
        store.delete(key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function loadLibraryFolders(): LibraryFoldersState {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    if (!raw) return { folders: [], assignments: {} };
    const parsed = JSON.parse(raw) as Partial<LibraryFoldersState>;
    const folders = Array.isArray(parsed.folders)
      ? Array.from(
          new Set(
            parsed.folders
              .filter((f): f is string => typeof f === 'string')
              .map((f) => f.trim())
              .filter(Boolean)
          )
        )
      : [];
    const assignments: Record<string, string> = {};
    if (parsed.assignments && typeof parsed.assignments === 'object') {
      for (const [bookId, folder] of Object.entries(parsed.assignments)) {
        if (typeof folder === 'string' && folder.trim()) {
          assignments[bookId] = folder.trim();
        }
      }
    }
    return { folders, assignments };
  } catch {
    return { folders: [], assignments: {} };
  }
}

export function saveLibraryFolders(state: LibraryFoldersState): void {
  try {
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function addLibraryFolder(name: string): LibraryFoldersState {
  const clean = name.replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
  const state = loadLibraryFolders();
  if (!clean) return state;
  if (!state.folders.some((f) => f.toLowerCase() === clean.toLowerCase())) {
    state.folders.push(clean);
    state.folders.sort((a, b) => a.localeCompare(b));
    saveLibraryFolders(state);
  }
  return state;
}

export function deleteLibraryFolder(name: string): LibraryFoldersState {
  const state = loadLibraryFolders();
  state.folders = state.folders.filter((f) => f !== name);
  for (const [bookId, folder] of Object.entries(state.assignments)) {
    if (folder === name) {
      delete state.assignments[bookId];
    }
  }
  saveLibraryFolders(state);
  return state;
}

export function assignBookFolder(bookId: string, folderName: string | null): LibraryFoldersState {
  const state = loadLibraryFolders();
  const clean = folderName ? folderName.trim() : '';
  if (clean) {
    if (!state.folders.some((f) => f.toLowerCase() === clean.toLowerCase())) {
      state.folders.push(clean);
      state.folders.sort((a, b) => a.localeCompare(b));
    }
    state.assignments[bookId] = clean;
  } else {
    delete state.assignments[bookId];
  }
  saveLibraryFolders(state);
  return state;
}

export async function getSavedSignatureDataUrl(): Promise<string> {
  return getKvValue(SAVED_SIGNATURE_KV_KEY);
}

export async function saveSignatureDataUrl(dataUrl: string): Promise<void> {
  await setKvValue(SAVED_SIGNATURE_KV_KEY, dataUrl);
}

const DELETED_HIGHLIGHTS_KEY = 'folio.highlights.deleted.v1';
const DELETED_HIGHLIGHT_TTL_MS = 180 * 24 * 60 * 60 * 1000;

export interface DeletedHighlightRecord {
  id: string;
  deletedAt: number;
}

export function loadDeletedHighlights(): DeletedHighlightRecord[] {
  try {
    const raw = localStorage.getItem(DELETED_HIGHLIGHTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - DELETED_HIGHLIGHT_TTL_MS;
    return parsed.filter(
      (item): item is DeletedHighlightRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        Boolean(item.id) &&
        typeof item.deletedAt === 'number' &&
        item.deletedAt >= cutoff
    );
  } catch {
    return [];
  }
}

export function saveDeletedHighlights(items: DeletedHighlightRecord[]): void {
  try {
    const cutoff = Date.now() - DELETED_HIGHLIGHT_TTL_MS;
    const byId = new Map<string, number>();
    for (const item of items) {
      if (!item || typeof item.id !== 'string' || !item.id) continue;
      if (typeof item.deletedAt !== 'number' || item.deletedAt < cutoff) continue;
      const prev = byId.get(item.id) ?? 0;
      if (item.deletedAt > prev) byId.set(item.id, item.deletedAt);
    }
    const clean = Array.from(byId.entries()).map(([id, deletedAt]) => ({ id, deletedAt }));
    localStorage.setItem(DELETED_HIGHLIGHTS_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
}

export function recordDeletedHighlight(id: string): void {
  if (!id) return;
  const list = loadDeletedHighlights();
  list.push({ id, deletedAt: Date.now() });
  saveDeletedHighlights(list);
}

export function buildBookId(name: string, size: number): string {
  return `${name}::${size}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
