import { getKvValue, setKvValue } from './storage';
import type { BookHighlight, BookMeta, LibraryFoldersState, StoredBook } from './types';

const DRIVE_CLIENT_ID_KEY = 'folio.gdrive.clientId.v1';
const DRIVE_EMAIL_KEY = 'folio.gdrive.email.v1';
const DRIVE_TOKEN_KEY = 'folio.gdrive.token.v1';
const DRIVE_AUTO_CONNECT_KEY = 'folio.gdrive.autoConnect.v1';
const DRIVE_SEALED_RT_KEY = 'folio.gdrive.sealedRt.v1';
const DRIVE_SEALED_RT_KV_KEY = 'folio_drive_sealed_rt_v1';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_NAME = 'Folio';
const METADATA_FILENAME = 'folio-metadata.json';
const DRIVE_PENDING_DELETES_KEY = 'folio.gdrive.pendingDeletes.v1';
const MAX_TOMBSTONES = 200;
const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    hint?: string;
    callback: (resp: TokenResponse) => void;
    error_callback?: (err: { type?: string }) => void;
  }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
  initCodeClient?: (config: {
    client_id: string;
    scope: string;
    ux_mode?: 'popup' | 'redirect';
    select_account?: boolean;
    hint?: string;
    callback: (resp: { code?: string; error?: string }) => void;
    error_callback?: (err: { type?: string }) => void;
  }) => { requestCode: () => void };
  revoke?: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

interface DriveFileRecord {
  id: string;
  name: string;
  mimeType?: string;
  size?: string;
  parents?: string[];
  appProperties?: {
    folioId?: string;
    format?: string;
    lastPage?: string;
    markedPage?: string;
    progressUpdatedAt?: string;
    folder?: string;
  };
}

export interface DriveDeletedBook {
  folioId: string;
  driveFileId?: string;
  name: string;
  deletedAt: number;
}

export interface DriveDeletedHighlight {
  id: string;
  deletedAt: number;
}

export interface DriveFolioMetadata {
  folders: string[];
  assignments: Record<string, string>;
  highlights: Record<string, BookHighlight[]>;
  deletedBooks?: DriveDeletedBook[];
  deletedHighlights?: DriveDeletedHighlight[];
  updatedAt: number;
}

function loadGsiScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-folio-gsi="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('GSI failed')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.folioGsi = '1';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('GSI failed'));
    document.head.appendChild(script);
  });
}

function getMimeForFormat(name: string, format: string | undefined): string {
  const lower = name.toLowerCase();
  if (format === 'pdf' || lower.endsWith('.pdf')) return 'application/pdf';
  if (format === 'epub' || lower.endsWith('.epub')) return 'application/epub+zip';
  if (format === 'xml' || lower.endsWith('.xml')) return 'application/xml';
  if (format === 'word' || lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
}

export class DriveSyncService {
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;
  private folderId: string | null = null;
  private subfolderCache = new Map<string, string>();
  private metadataFileId: string | null = null;
  private userEmail: string | null = this.readSavedEmail();
  private refreshInFlight: Promise<boolean> | null = null;

  constructor() {
    const saved = this.readSavedToken();
    if (saved) {
      this.accessToken = saved.accessToken;
      this.tokenExpiresAt = saved.expiresAt;
    }
  }

  hasEnvClientId(): boolean {
    return Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim());
  }

  getClientId(): string {
    const envId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
    if (envId) return envId;
    try {
      return localStorage.getItem(DRIVE_CLIENT_ID_KEY)?.trim() ?? '';
    } catch {
      return '';
    }
  }

  setClientId(id: string): void {
    try {
      const clean = id.trim();
      if (clean) localStorage.setItem(DRIVE_CLIENT_ID_KEY, clean);
      else localStorage.removeItem(DRIVE_CLIENT_ID_KEY);
    } catch {
      // ignore
    }
  }

  isConnected(): boolean {
    return Boolean(this.accessToken && Date.now() < this.tokenExpiresAt);
  }

  getAccessToken(): string | null {
    return this.isConnected() ? this.accessToken : null;
  }

  getUserEmail(): string | null {
    return this.userEmail;
  }

  hasSavedSealedRefreshToken(): boolean {
    try {
      return Boolean(localStorage.getItem(DRIVE_SEALED_RT_KEY)?.trim());
    } catch {
      return false;
    }
  }

  private async readSealedRefreshToken(): Promise<string> {
    try {
      const ls = localStorage.getItem(DRIVE_SEALED_RT_KEY)?.trim() ?? '';
      if (ls) return ls;
    } catch {
      // ignore
    }
    return (await getKvValue(DRIVE_SEALED_RT_KV_KEY)).trim();
  }

  private async saveSealedRefreshToken(sealed: string): Promise<void> {
    const clean = sealed.trim();
    try {
      if (clean) localStorage.setItem(DRIVE_SEALED_RT_KEY, clean);
      else localStorage.removeItem(DRIVE_SEALED_RT_KEY);
    } catch {
      // ignore
    }
    await setKvValue(DRIVE_SEALED_RT_KV_KEY, clean);
  }

  shouldAutoReconnect(): boolean {
    if (this.isConnected()) return false;
    if (this.hasSavedSealedRefreshToken()) return true;
    try {
      const enabled = localStorage.getItem(DRIVE_AUTO_CONNECT_KEY) === '1';
      return enabled && Boolean(this.getClientId());
    } catch {
      return false;
    }
  }

  private setAutoConnectFlag(enabled: boolean): void {
    try {
      if (enabled) localStorage.setItem(DRIVE_AUTO_CONNECT_KEY, '1');
      else localStorage.removeItem(DRIVE_AUTO_CONNECT_KEY);
    } catch {
      // ignore
    }
  }

  private readSavedEmail(): string | null {
    try {
      return localStorage.getItem(DRIVE_EMAIL_KEY);
    } catch {
      return null;
    }
  }

  private saveEmail(email: string | null): void {
    this.userEmail = email;
    try {
      if (email) localStorage.setItem(DRIVE_EMAIL_KEY, email);
      else localStorage.removeItem(DRIVE_EMAIL_KEY);
    } catch {
      // ignore
    }
  }

  private async refreshViaServer(): Promise<boolean> {
    if (this.refreshInFlight) return this.refreshInFlight;

    this.refreshInFlight = (async () => {
      try {
        const sealedRefreshToken = await this.readSealedRefreshToken();
        const res = await fetch('./api/drive-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            action: 'refresh',
            sealedRefreshToken: sealedRefreshToken || undefined
          })
        });

        if (res.status === 401) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          if (errBody.error === 'REVOKED') {
            await this.saveSealedRefreshToken('');
          }
          return false;
        }
        if (!res.ok) return false;

        const data = (await res.json().catch(() => ({}))) as {
          accessToken?: string;
          expiresIn?: string;
          sealedRefreshToken?: string;
        };
        if (!data.accessToken) return false;

        const expiresInSec = Number(data.expiresIn) || 3500;
        this.accessToken = data.accessToken;
        this.tokenExpiresAt = Date.now() + Math.max(60, expiresInSec - 60) * 1000;
        this.saveToken(this.accessToken, this.tokenExpiresAt);
        this.setAutoConnectFlag(true);

        if (data.sealedRefreshToken) {
          await this.saveSealedRefreshToken(data.sealedRefreshToken);
        }

        if (!this.userEmail) {
          try {
            const aboutRes = await this.driveFetch(
              'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)'
            );
            if (aboutRes.ok) {
              const info = (await aboutRes.json()) as { user?: { emailAddress?: string } };
              this.saveEmail(info.user?.emailAddress ?? null);
            }
          } catch {
            // optional email
          }
        }

        await this.ensureFolder();
        return true;
      } catch {
        return false;
      } finally {
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }

  private async fetchUserEmailAndFolder(): Promise<void> {
    try {
      const aboutRes = await this.driveFetch(
        'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)'
      );
      if (aboutRes.ok) {
        const info = (await aboutRes.json()) as { user?: { emailAddress?: string } };
        this.saveEmail(info.user?.emailAddress ?? this.userEmail ?? null);
      }
    } catch {
      // optional email display
    }
    await this.ensureFolder();
  }

  async connect(promptMode: 'consent' | '' = ''): Promise<boolean> {
    const clientId = this.getClientId();
    if (!clientId) {
      throw new Error('MISSING_CLIENT_ID');
    }

    if (promptMode === '' && (await this.refreshViaServer())) {
      return true;
    }

    await loadGsiScript();
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      throw new Error('GSI_UNAVAILABLE');
    }

    // Prefer Authorization Code Flow via /api/drive-auth for permanent silent refresh tokens
    if (oauth2.initCodeClient && this.hasEnvClientId()) {
      try {
        const codeResp = await new Promise<{ code?: string; error?: string }>((resolve, reject) => {
          const client = oauth2.initCodeClient!({
            client_id: clientId,
            scope: DRIVE_SCOPE,
            ux_mode: 'popup',
            select_account: promptMode === 'consent' ? true : undefined,
            hint: promptMode === '' && this.userEmail ? this.userEmail : undefined,
            callback: (resp) => {
              if (resp.error || !resp.code) {
                reject(new Error(resp.error || 'NO_CODE'));
              } else {
                resolve(resp);
              }
            },
            error_callback: () => reject(new Error('OAUTH_CANCELLED'))
          });
          client.requestCode();
        });

        const exchangeRes = await fetch('./api/drive-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            action: 'exchange',
            code: codeResp.code
          })
        });

        if (exchangeRes.ok) {
          const data = (await exchangeRes.json()) as {
            accessToken?: string;
            expiresIn?: string;
            sealedRefreshToken?: string;
          };
          if (data.accessToken) {
            const expiresInSec = Number(data.expiresIn) || 3500;
            this.accessToken = data.accessToken;
            this.tokenExpiresAt = Date.now() + Math.max(60, expiresInSec - 60) * 1000;
            this.saveToken(this.accessToken, this.tokenExpiresAt);
            this.setAutoConnectFlag(true);
            if (data.sealedRefreshToken) {
              await this.saveSealedRefreshToken(data.sealedRefreshToken);
            }
            await this.fetchUserEmailAndFolder();
            return true;
          }
        } else if (exchangeRes.status !== 503) {
          throw new Error('EXCHANGE_FAILED');
        }
        // If 503 (server secret not configured), fall through to client-only token flow
      } catch (err) {
        const msg = (err as Error)?.message || '';
        if (msg === 'OAUTH_CANCELLED' || msg === 'access_denied') {
          throw err;
        }
        // Fall through to browser-only initTokenClient only if server auth isn't configured
        if (msg === 'EXCHANGE_FAILED') {
          throw err;
        }
      }
    }

    const token = await new Promise<TokenResponse>((resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPE,
        hint: promptMode === '' && this.userEmail ? this.userEmail : undefined,
        callback: (resp) => {
          if (resp.error || !resp.access_token) {
            reject(new Error(resp.error || 'NO_TOKEN'));
          } else {
            resolve(resp);
          }
        },
        error_callback: () => reject(new Error('OAUTH_CANCELLED'))
      });
      client.requestAccessToken({ prompt: promptMode });
    });

    this.accessToken = token.access_token ?? null;
    this.tokenExpiresAt = Date.now() + Math.max(60, (token.expires_in ?? 3500) - 60) * 1000;
    this.saveToken(this.accessToken, this.tokenExpiresAt);
    this.setAutoConnectFlag(true);

    await this.fetchUserEmailAndFolder();
    return true;
  }

  async trySilentConnect(): Promise<boolean> {
    if (this.isConnected()) return true;
    if (!this.shouldAutoReconnect()) return false;
    return this.refreshViaServer();
  }

  disconnect(): void {
    const tok = this.accessToken;
    this.accessToken = null;
    this.tokenExpiresAt = 0;
    this.folderId = null;
    this.subfolderCache.clear();
    this.metadataFileId = null;
    this.saveToken(null, 0);
    this.setAutoConnectFlag(false);
    this.saveEmail(null);
    void this.saveSealedRefreshToken('');
    void fetch('./api/drive-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ action: 'logout' })
    }).catch(() => undefined);
    if (tok && window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(tok);
    }
  }

  private readSavedToken(): { accessToken: string; expiresAt: number } | null {
    try {
      const raw = localStorage.getItem(DRIVE_TOKEN_KEY) ?? sessionStorage.getItem(DRIVE_TOKEN_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { accessToken?: unknown; expiresAt?: unknown };
      if (
        typeof parsed.accessToken === 'string' &&
        parsed.accessToken &&
        typeof parsed.expiresAt === 'number' &&
        Date.now() < parsed.expiresAt
      ) {
        return { accessToken: parsed.accessToken, expiresAt: parsed.expiresAt };
      }
      localStorage.removeItem(DRIVE_TOKEN_KEY);
      sessionStorage.removeItem(DRIVE_TOKEN_KEY);
      return null;
    } catch {
      return null;
    }
  }

  private saveToken(token: string | null, expiresAt: number): void {
    try {
      if (token && expiresAt > Date.now()) {
        localStorage.setItem(
          DRIVE_TOKEN_KEY,
          JSON.stringify({ accessToken: token, expiresAt })
        );
      } else {
        localStorage.removeItem(DRIVE_TOKEN_KEY);
        sessionStorage.removeItem(DRIVE_TOKEN_KEY);
      }
    } catch {
      // ignore
    }
  }

  private async driveFetch(
    url: string,
    init: RequestInit = {},
    allowRefresh = true
  ): Promise<Response> {
    if (!this.isConnected()) {
      if (allowRefresh && (await this.refreshViaServer())) {
        // refreshed transparently
      } else {
        throw new Error('NOT_CONNECTED');
      }
    }
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${this.accessToken}`);
    const res = await fetch(url, { ...init, headers });
    if (res.status === 401) {
      this.accessToken = null;
      this.tokenExpiresAt = 0;
      this.saveToken(null, 0);
      if (allowRefresh && (await this.refreshViaServer())) {
        return this.driveFetch(url, init, false);
      }
    }
    return res;
  }

  private async ensureFolder(): Promise<string> {
    if (this.folderId) return this.folderId;

    const q = encodeURIComponent(
      `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
    );
    const listRes = await this.driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1`
    );
    if (listRes.ok) {
      const data = (await listRes.json()) as { files?: Array<{ id: string }> };
      if (data.files && data.files.length > 0) {
        this.folderId = data.files[0].id;
        return this.folderId;
      }
    }

    const createRes = await this.driveFetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder'
      })
    });
    if (!createRes.ok) {
      throw new Error('FOLDER_CREATE_FAILED');
    }
    const created = (await createRes.json()) as { id: string };
    this.folderId = created.id;
    return created.id;
  }

  async ensureSubfolder(folderName: string): Promise<string> {
    const clean = folderName.trim();
    if (!clean) return this.ensureFolder();
    const cached = this.subfolderCache.get(clean.toLowerCase());
    if (cached) return cached;

    const rootId = await this.ensureFolder();
    const escapedName = clean.replace(/'/g, "\\'");
    const q = encodeURIComponent(
      `'${rootId}' in parents and name='${escapedName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
    );
    const listRes = await this.driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1`
    );
    if (listRes.ok) {
      const data = (await listRes.json()) as { files?: Array<{ id: string }> };
      if (data.files && data.files.length > 0) {
        this.subfolderCache.set(clean.toLowerCase(), data.files[0].id);
        return data.files[0].id;
      }
    }

    const createRes = await this.driveFetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: clean,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [rootId]
      })
    });
    if (!createRes.ok) {
      throw new Error('SUBFOLDER_CREATE_FAILED');
    }
    const created = (await createRes.json()) as { id: string };
    this.subfolderCache.set(clean.toLowerCase(), created.id);
    return created.id;
  }

  async moveFileToFolder(driveFileId: string, folderName: string | null): Promise<void> {
    if (!this.isConnected() || !driveFileId) return;
    try {
      const targetParentId =
        folderName && folderName.trim()
          ? await this.ensureSubfolder(folderName.trim())
          : await this.ensureFolder();

      const getRes = await this.driveFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?fields=parents`
      );
      if (!getRes.ok) return;
      const meta = (await getRes.json()) as { parents?: string[] };
      const currentParents = meta.parents ?? [];
      const toRemove = currentParents.filter((p) => p !== targetParentId);
      const needsAdd = !currentParents.includes(targetParentId);

      const params = new URLSearchParams();
      if (needsAdd) params.set('addParents', targetParentId);
      if (toRemove.length > 0) params.set('removeParents', toRemove.join(','));

      await this.driveFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?${params.toString()}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appProperties: {
              folder: folderName ? folderName.trim() : ''
            }
          })
        }
      );
    } catch {
      // ignore transient errors
    }
  }

  async uploadDocument(book: StoredBook, folderName?: string | null): Promise<string | null> {
    if (!this.isConnected()) return null;

    const parentId =
      folderName && folderName.trim()
        ? await this.ensureSubfolder(folderName.trim())
        : await this.ensureFolder();

    const mime = getMimeForFormat(book.name, book.format);
    const appProperties = {
      folioId: book.id,
      format: book.format ?? 'pdf',
      lastPage: String(book.lastPage ?? 1),
      markedPage: book.markedPage ? String(book.markedPage) : '',
      progressUpdatedAt: String(book.lastOpened || Date.now()),
      folder: folderName ? folderName.trim() : ''
    };

    if (book.driveFileId) {
      await this.syncProgressToDrive(book.driveFileId, book.lastPage, book.markedPage);
      return book.driveFileId;
    }

    const boundary = 'folio_multipart_' + Math.random().toString(36).slice(2);
    const metadata = JSON.stringify({
      name: book.name,
      parents: [parentId],
      appProperties
    });

    const headerPart = new TextEncoder().encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`
    );
    const fileBytes = new Uint8Array(book.data);
    const tailPart = new TextEncoder().encode(`\r\n--${boundary}--`);

    const body = new Uint8Array(headerPart.length + fileBytes.length + tailPart.length);
    body.set(headerPart, 0);
    body.set(fileBytes, headerPart.length);
    body.set(tailPart, headerPart.length + fileBytes.length);

    const res = await this.driveFetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`
        },
        body
      }
    );

    if (!res.ok) return null;
    const json = (await res.json()) as { id?: string };
    return json.id ?? null;
  }

  async syncProgressToDrive(
    driveFileId: string,
    lastPage: number,
    markedPage: number | null
  ): Promise<void> {
    if (!this.isConnected() || !driveFileId) return;
    try {
      await this.driveFetch(`https://www.googleapis.com/drive/v3/files/${driveFileId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appProperties: {
            lastPage: String(lastPage),
            markedPage: markedPage ? String(markedPage) : '',
            progressUpdatedAt: String(Date.now())
          }
        })
      });
    } catch {
      // ignore transient network failure
    }
  }

  async makeFilePublic(driveFileId: string): Promise<boolean> {
    if (!this.isConnected() || !driveFileId) return false;
    try {
      const res = await this.driveFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}/permissions`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'reader', type: 'anyone' })
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  private loadPendingDeletes(): DriveDeletedBook[] {
    try {
      const raw = localStorage.getItem(DRIVE_PENDING_DELETES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const now = Date.now();
      return parsed.filter(
        (item): item is DriveDeletedBook =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.folioId === 'string' &&
          Boolean(item.folioId) &&
          typeof item.name === 'string' &&
          Boolean(item.name) &&
          typeof item.deletedAt === 'number' &&
          now - item.deletedAt <= TOMBSTONE_TTL_MS &&
          (item.driveFileId === undefined || typeof item.driveFileId === 'string')
      );
    } catch {
      return [];
    }
  }

  private savePendingDeletes(items: DriveDeletedBook[]): void {
    try {
      const trimmed = [...items]
        .sort((a, b) => b.deletedAt - a.deletedAt)
        .slice(0, MAX_TOMBSTONES);
      localStorage.setItem(DRIVE_PENDING_DELETES_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage quota errors
    }
  }

  queueBookDelete(entry: { folioId: string; driveFileId?: string; name: string }): DriveDeletedBook {
    const tombstone: DriveDeletedBook = {
      folioId: entry.folioId,
      driveFileId: entry.driveFileId || undefined,
      name: entry.name,
      deletedAt: Date.now()
    };
    const existing = this.loadPendingDeletes().filter((item) => {
      if (tombstone.folioId && item.folioId === tombstone.folioId) return false;
      if (tombstone.driveFileId && item.driveFileId === tombstone.driveFileId) return false;
      if (tombstone.name && item.name === tombstone.name) return false;
      return true;
    });
    existing.push(tombstone);
    this.savePendingDeletes(existing);
    return tombstone;
  }

  clearPendingDelete(folioId: string, name: string): void {
    const remaining = this.loadPendingDeletes().filter((item) => {
      if (folioId && item.folioId === folioId) return false;
      if (name && item.name === name) return false;
      return true;
    });
    this.savePendingDeletes(remaining);
  }

  isPendingDelete(folioId: string, driveFileId?: string, name?: string): boolean {
    const pending = this.loadPendingDeletes();
    return pending.some((item) => {
      if (driveFileId && item.driveFileId && item.driveFileId === driveFileId) return true;
      if (folioId && item.folioId && item.folioId === folioId) return true;
      if (name && item.name && item.name === name) return true;
      return false;
    });
  }

  private async trashSingleFileId(fileId: string): Promise<boolean> {
    if (!this.isConnected() || !fileId) return false;
    const encoded = encodeURIComponent(fileId);
    try {
      const res = await this.driveFetch(`https://www.googleapis.com/drive/v3/files/${encoded}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trashed: true })
      });
      if (res.ok || res.status === 404) return true;
    } catch {
      // fall back to DELETE below
    }
    try {
      const delRes = await this.driveFetch(`https://www.googleapis.com/drive/v3/files/${encoded}`, {
        method: 'DELETE'
      });
      return delRes.ok || delRes.status === 404;
    } catch {
      return false;
    }
  }

  private async isFileTrashedOrMissing(driveFileId: string): Promise<boolean> {
    if (!this.isConnected() || !driveFileId) return false;
    try {
      const res = await this.driveFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?fields=id,trashed`
      );
      if (res.status === 404) return true;
      if (!res.ok) return false;
      const data = (await res.json()) as { trashed?: boolean };
      return data.trashed === true;
    } catch {
      return false;
    }
  }

  private async listAllRemoteBookFiles(): Promise<{
    rootId: string;
    discoveredFolders: string[];
    remoteFiles: Array<DriveFileRecord & { _folderName: string | null }>;
  }> {
    const rootId = await this.ensureFolder();
    const subfolderListQ = encodeURIComponent(
      `'${rootId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`
    );
    const subRes = await this.driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${subfolderListQ}&fields=files(id,name)&pageSize=100`
    );
    const discoveredFolders: string[] = [];
    const parentContainers: Array<{ id: string; folderName: string | null }> = [
      { id: rootId, folderName: null }
    ];

    if (subRes.ok) {
      const subData = (await subRes.json()) as { files?: Array<{ id: string; name: string }> };
      for (const sf of subData.files ?? []) {
        if (sf.id && sf.name) {
          this.subfolderCache.set(sf.name.toLowerCase(), sf.id);
          discoveredFolders.push(sf.name);
          parentContainers.push({ id: sf.id, folderName: sf.name });
        }
      }
    }

    const remoteFiles: Array<DriveFileRecord & { _folderName: string | null }> = [];
    for (const container of parentContainers) {
      const q = encodeURIComponent(
        `'${container.id}' in parents and mimeType!='application/vnd.google-apps.folder' and trashed=false`
      );
      const listRes = await this.driveFetch(
        `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,mimeType,size,parents,appProperties)&pageSize=100`
      );
      if (!listRes.ok) {
        if (container.id === rootId) {
          throw new Error('LIST_FAILED');
        }
        continue;
      }
      const payload = (await listRes.json()) as { files?: DriveFileRecord[] };
      for (const rf of payload.files ?? []) {
        if (rf.name === METADATA_FILENAME) {
          this.metadataFileId = rf.id;
          continue;
        }
        remoteFiles.push({ ...rf, _folderName: container.folderName });
      }
    }

    return { rootId, discoveredFolders, remoteFiles };
  }

  private mergeDeletedBooks(
    existing: DriveDeletedBook[],
    incoming: DriveDeletedBook[],
    activeLocalBooks?: BookMeta[]
  ): DriveDeletedBook[] {
    const now = Date.now();
    const byKey = new Map<string, DriveDeletedBook>();

    for (const item of [...existing, ...incoming]) {
      if (!item || !item.folioId || !item.name || typeof item.deletedAt !== 'number') continue;
      if (now - item.deletedAt > TOMBSTONE_TTL_MS) continue;
      const key = item.driveFileId || item.folioId || item.name;
      const prev = byKey.get(key);
      if (!prev || item.deletedAt >= prev.deletedAt) {
        byKey.set(key, item);
      }
    }

    let merged = Array.from(byKey.values());
    if (activeLocalBooks && activeLocalBooks.length > 0) {
      merged = merged.filter((tomb) => {
        const readded = activeLocalBooks.some(
          (lb) =>
            (lb.id === tomb.folioId || lb.name === tomb.name) &&
            (lb.addedAt || 0) > tomb.deletedAt &&
            (!tomb.driveFileId || lb.driveFileId !== tomb.driveFileId)
        );
        return !readded;
      });
    }

    return merged.sort((a, b) => b.deletedAt - a.deletedAt).slice(0, MAX_TOMBSTONES);
  }

  private async recordDeletedInMetadata(newDeletes: DriveDeletedBook[]): Promise<void> {
    if (!this.isConnected() || newDeletes.length === 0) return;
    try {
      const remote = await this.readMetadata();
      const deletedBooks = this.mergeDeletedBooks(remote?.deletedBooks ?? [], newDeletes);
      const deletedFolioIds = new Set(newDeletes.map((d) => d.folioId));

      const assignments: Record<string, string> = { ...(remote?.assignments ?? {}) };
      const highlights: Record<string, BookHighlight[]> = { ...(remote?.highlights ?? {}) };
      for (const fid of deletedFolioIds) {
        delete assignments[fid];
        delete highlights[fid];
      }

      await this.writeMetadata({
        folders: remote?.folders ?? [],
        assignments,
        highlights,
        deletedBooks,
        updatedAt: Date.now()
      });
    } catch {
      // ignore transient metadata update errors
    }
  }

  async deleteFromDrive(driveFileId: string): Promise<boolean> {
    return this.trashSingleFileId(driveFileId);
  }

  async deleteBookFromDrive(entry: {
    folioId: string;
    driveFileId?: string;
    name: string;
  }): Promise<boolean> {
    const tombstone = this.queueBookDelete(entry);

    if (!this.isConnected() && this.shouldAutoReconnect()) {
      await this.trySilentConnect();
    }
    if (!this.isConnected()) {
      return false;
    }

    const matchedIds = new Set<string>();
    let listSucceeded = false;
    try {
      const { remoteFiles } = await this.listAllRemoteBookFiles();
      listSucceeded = true;
      for (const rf of remoteFiles) {
        if (
          (entry.driveFileId && rf.id === entry.driveFileId) ||
          (entry.folioId && rf.appProperties?.folioId === entry.folioId) ||
          (entry.name && rf.name === entry.name)
        ) {
          matchedIds.add(rf.id);
        }
      }
    } catch {
      // fall back to deleting direct driveFileId if present
    }

    const targetIds = new Set(matchedIds);
    if (entry.driveFileId) {
      targetIds.add(entry.driveFileId);
    }

    let allOk = true;
    for (const id of targetIds) {
      const ok = await this.trashSingleFileId(id);
      if (!ok) allOk = false;
    }

    const confirmed = targetIds.size > 0 ? allOk : listSucceeded;
    if (confirmed) {
      await this.recordDeletedInMetadata([tombstone]);
      this.clearPendingDelete(entry.folioId, entry.name);
      return true;
    }
    return false;
  }

  private async findMetadataFileId(): Promise<string | null> {
    if (this.metadataFileId) return this.metadataFileId;
    const rootId = await this.ensureFolder();
    const q = encodeURIComponent(
      `'${rootId}' in parents and name='${METADATA_FILENAME}' and trashed=false`
    );
    const res = await this.driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=1`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { files?: Array<{ id: string }> };
    if (data.files && data.files.length > 0) {
      this.metadataFileId = data.files[0].id;
      return this.metadataFileId;
    }
    return null;
  }

  async readMetadata(): Promise<DriveFolioMetadata | null> {
    if (!this.isConnected()) return null;
    try {
      const id = await this.findMetadataFileId();
      if (!id) return null;
      const res = await this.driveFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`
      );
      if (!res.ok) return null;
      const parsed = (await res.json()) as Partial<DriveFolioMetadata>;
      return {
        folders: Array.isArray(parsed.folders)
          ? parsed.folders.filter((f): f is string => typeof f === 'string' && Boolean(f.trim()))
          : [],
        assignments:
          parsed.assignments && typeof parsed.assignments === 'object'
            ? (parsed.assignments as Record<string, string>)
            : {},
        highlights:
          parsed.highlights && typeof parsed.highlights === 'object'
            ? (parsed.highlights as Record<string, BookHighlight[]>)
            : {},
        deletedBooks: Array.isArray(parsed.deletedBooks)
          ? parsed.deletedBooks.filter(
              (item): item is DriveDeletedBook =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof item.folioId === 'string' &&
                Boolean(item.folioId) &&
                typeof item.name === 'string' &&
                Boolean(item.name) &&
                typeof item.deletedAt === 'number' &&
                (item.driveFileId === undefined || typeof item.driveFileId === 'string')
            )
          : [],
        deletedHighlights: Array.isArray(parsed.deletedHighlights)
          ? parsed.deletedHighlights.filter(
              (item): item is DriveDeletedHighlight =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof item.id === 'string' &&
                Boolean(item.id) &&
                typeof item.deletedAt === 'number'
            )
          : [],
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0
      };
    } catch {
      return null;
    }
  }

  async writeMetadata(meta: DriveFolioMetadata): Promise<void> {
    if (!this.isConnected()) return;
    try {
      const existingId = await this.findMetadataFileId();
      const jsonContent = JSON.stringify(meta);

      if (existingId) {
        await this.driveFetch(
          `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingId)}?uploadType=media`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json; charset=UTF-8' },
            body: jsonContent
          }
        );
        return;
      }

      const rootId = await this.ensureFolder();
      const boundary = 'folio_meta_' + Math.random().toString(36).slice(2);
      const fileMeta = JSON.stringify({
        name: METADATA_FILENAME,
        parents: [rootId],
        mimeType: 'application/json'
      });
      const body =
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${fileMeta}\r\n` +
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${jsonContent}\r\n` +
        `--${boundary}--`;

      const res = await this.driveFetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
        {
          method: 'POST',
          headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
          body
        }
      );
      if (res.ok) {
        const created = (await res.json()) as { id?: string };
        this.metadataFileId = created.id ?? null;
      }
    } catch {
      // ignore transient errors
    }
  }

  async syncMetadata(
    localFolders: LibraryFoldersState,
    localHighlightsByBook: Record<string, BookHighlight[]>,
    activeLocalBooks?: BookMeta[],
    localDeletedHighlights?: DriveDeletedHighlight[]
  ): Promise<DriveFolioMetadata | null> {
    if (!this.isConnected()) return null;
    const remote = await this.readMetadata();

    const deletedBooks = this.mergeDeletedBooks(remote?.deletedBooks ?? [], [], activeLocalBooks);
    const activeIds = new Set((activeLocalBooks ?? []).map((b) => b.id));
    const deletedOnlyIds = new Set(
      deletedBooks
        .map((d) => d.folioId)
        .filter((fid) => !activeLocalBooks || !activeIds.has(fid))
    );

    const hlCutoff = Date.now() - 180 * 24 * 60 * 60 * 1000;
    const deletedHlMap = new Map<string, number>();
    for (const item of [...(remote?.deletedHighlights ?? []), ...(localDeletedHighlights ?? [])]) {
      if (!item || typeof item.id !== 'string' || !item.id) continue;
      if (typeof item.deletedAt !== 'number' || item.deletedAt < hlCutoff) continue;
      const prev = deletedHlMap.get(item.id) ?? 0;
      if (item.deletedAt > prev) deletedHlMap.set(item.id, item.deletedAt);
    }
    const mergedDeletedHighlights: DriveDeletedHighlight[] = Array.from(
      deletedHlMap.entries()
    ).map(([id, deletedAt]) => ({ id, deletedAt }));

    const mergedFolders = Array.from(
      new Set([...(remote?.folders ?? []), ...localFolders.folders].map((f) => f.trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    const mergedAssignments: Record<string, string> = {
      ...(remote?.assignments ?? {}),
      ...localFolders.assignments
    };
    for (const fid of deletedOnlyIds) {
      delete mergedAssignments[fid];
    }

    const mergedHighlights: Record<string, BookHighlight[]> = {};
    const bookIds = new Set([
      ...Object.keys(remote?.highlights ?? {}),
      ...Object.keys(localHighlightsByBook)
    ]);

    for (const bookId of bookIds) {
      if (deletedOnlyIds.has(bookId)) continue;
      const byId = new Map<string, BookHighlight>();
      for (const h of remote?.highlights?.[bookId] ?? []) {
        if (h && typeof h.id === 'string' && !deletedHlMap.has(h.id)) {
          byId.set(h.id, h);
        }
      }
      for (const h of localHighlightsByBook[bookId] ?? []) {
        if (h && typeof h.id === 'string' && !deletedHlMap.has(h.id)) {
          byId.set(h.id, h);
        }
      }
      if (byId.size > 0) {
        mergedHighlights[bookId] = Array.from(byId.values()).sort(
          (a, b) => a.page - b.page || a.createdAt - b.createdAt
        );
      }
    }

    const merged: DriveFolioMetadata = {
      folders: mergedFolders,
      assignments: mergedAssignments,
      highlights: mergedHighlights,
      deletedBooks,
      deletedHighlights: mergedDeletedHighlights,
      updatedAt: Date.now()
    };

    await this.writeMetadata(merged);
    return merged;
  }

  async syncLibrary(
    localBooks: BookMeta[],
    getLocalBookData: (id: string) => Promise<StoredBook | null>,
    onDownloaded: (
      name: string,
      mime: string,
      buffer: ArrayBuffer,
      driveFileId: string,
      lastPage: number,
      markedPage: number | null,
      folderName?: string | null
    ) => Promise<void>,
    onLinkedLocal: (localId: string, driveFileId: string) => Promise<void>,
    getLocalFolderForBook?: (localId: string) => string | null,
    onRemoteDeleted?: (localId: string) => Promise<void>,
    onRemoteProgress?: (
      localId: string,
      remoteLastPage: number,
      remoteMarkedPage: number | null,
      remoteUpdatedAt: number
    ) => Promise<{ pushedLocal?: boolean; syncedRemote?: boolean } | void>
  ): Promise<{
    downloaded: number;
    uploaded: number;
    removedLocal: number;
    deletedRemote: number;
    progressSynced: number;
    discoveredFolders: string[];
  }> {
    if (!this.isConnected()) {
      return {
        downloaded: 0,
        uploaded: 0,
        removedLocal: 0,
        deletedRemote: 0,
        progressSynced: 0,
        discoveredFolders: []
      };
    }

    const remoteMeta = await this.readMetadata();
    let remoteDeleted: DriveDeletedBook[] = [...(remoteMeta?.deletedBooks ?? [])];

    const { discoveredFolders, remoteFiles: rawRemoteFiles } = await this.listAllRemoteBookFiles();

    // 1. Flush any locally queued deletions BEFORE downloading anything
    const pending = this.loadPendingDeletes();
    const flushed: DriveDeletedBook[] = [];
    const stillPending: DriveDeletedBook[] = [];
    const trashedRemoteIds = new Set<string>();
    let deletedRemote = 0;

    for (const pd of pending) {
      const matches = rawRemoteFiles.filter(
        (rf) =>
          (pd.driveFileId && rf.id === pd.driveFileId) ||
          (pd.folioId && rf.appProperties?.folioId === pd.folioId) ||
          (pd.name && rf.name === pd.name)
      );
      let allOk = true;
      const handledIds = new Set<string>();

      for (const rf of matches) {
        handledIds.add(rf.id);
        const ok = await this.trashSingleFileId(rf.id);
        if (ok) {
          trashedRemoteIds.add(rf.id);
          deletedRemote++;
        } else {
          allOk = false;
        }
      }

      if (pd.driveFileId && !handledIds.has(pd.driveFileId)) {
        const ok = await this.trashSingleFileId(pd.driveFileId);
        if (!ok) allOk = false;
      }

      if (allOk) {
        flushed.push(pd);
      } else {
        stillPending.push(pd);
      }
    }

    this.savePendingDeletes(stillPending);
    if (flushed.length > 0) {
      remoteDeleted = this.mergeDeletedBooks(remoteDeleted, flushed);
      await this.recordDeletedInMetadata(flushed);
    }

    const remoteFiles = rawRemoteFiles.filter(
      (rf) =>
        !trashedRemoteIds.has(rf.id) &&
        !this.isPendingDelete(rf.appProperties?.folioId || '', rf.id, rf.name)
    );

    // 2. Propagate remote deletions to this device
    const remoteIdSet = new Set(remoteFiles.map((rf) => rf.id));
    const removedLocalIds = new Set<string>();
    let removedLocal = 0;

    const matchesTombstone = (lb: BookMeta, d: DriveDeletedBook): boolean => {
      if (lb.driveFileId && d.driveFileId && lb.driveFileId === d.driveFileId) return true;
      if ((d.folioId === lb.id || d.name === lb.name) && d.deletedAt >= (lb.addedAt || 0)) {
        return true;
      }
      return false;
    };

    for (const lb of localBooks) {
      let deletedOnRemote = remoteDeleted.some((d) => matchesTombstone(lb, d));
      if (!deletedOnRemote && lb.driveFileId && !remoteIdSet.has(lb.driveFileId)) {
        deletedOnRemote = await this.isFileTrashedOrMissing(lb.driveFileId);
      }
      if (deletedOnRemote && onRemoteDeleted) {
        await onRemoteDeleted(lb.id);
        removedLocalIds.add(lb.id);
        removedLocal++;
      }
    }

    const remainingLocalBooks = localBooks.filter((lb) => !removedLocalIds.has(lb.id));

    const byDriveId = new Map(
      remainingLocalBooks.filter((b) => b.driveFileId).map((b) => [b.driveFileId!, b])
    );
    const byFolioId = new Map(remainingLocalBooks.map((b) => [b.id, b]));
    const deletedDriveIds = new Set(
      remoteDeleted.map((d) => d.driveFileId).filter((id): id is string => Boolean(id))
    );

    let downloaded = 0;
    let uploaded = 0;
    let progressSynced = 0;

    // 3. Download remote books missing locally (skipping deleted/tombstoned items)
    for (const rf of remoteFiles) {
      if (deletedDriveIds.has(rf.id)) continue;
      if (this.isPendingDelete(rf.appProperties?.folioId || '', rf.id, rf.name)) continue;

      const existing =
        byDriveId.get(rf.id) ??
        (rf.appProperties?.folioId ? byFolioId.get(rf.appProperties.folioId) : undefined) ??
        remainingLocalBooks.find((b) => b.name === rf.name);

      if (existing) {
        if (!existing.driveFileId) {
          await onLinkedLocal(existing.id, rf.id);
        }
        const remoteLastPage = Number(rf.appProperties?.lastPage || 0);
        const remoteMarkedRaw = rf.appProperties?.markedPage;
        const remoteMarked = remoteMarkedRaw ? Number(remoteMarkedRaw) || null : null;
        const remoteUpdatedAt = Number(rf.appProperties?.progressUpdatedAt || 0);

        if (onRemoteProgress && remoteLastPage >= 1) {
          const outcome = await onRemoteProgress(
            existing.id,
            remoteLastPage,
            remoteMarked,
            remoteUpdatedAt
          );
          if (outcome?.syncedRemote) {
            progressSynced++;
          } else if (outcome?.pushedLocal) {
            await this.syncProgressToDrive(rf.id, existing.lastPage, existing.markedPage);
          }
        }
        continue;
      }

      const dlRes = await this.driveFetch(
        `https://www.googleapis.com/drive/v3/files/${rf.id}?alt=media`
      );
      if (!dlRes.ok) continue;
      const buf = await dlRes.arrayBuffer();
      const lastPage = Number(rf.appProperties?.lastPage || 1) || 1;
      const markedRaw = rf.appProperties?.markedPage;
      const markedPage = markedRaw ? Number(markedRaw) || null : null;
      const folderName = rf._folderName ?? (rf.appProperties?.folder || null);

      await onDownloaded(rf.name, rf.mimeType || '', buf, rf.id, lastPage, markedPage, folderName);
      downloaded++;
    }

    // 4. Upload local books missing on Drive (skipping pending deletes)
    for (const lb of remainingLocalBooks) {
      if (lb.driveFileId) continue;
      if (this.isPendingDelete(lb.id, lb.driveFileId, lb.name)) continue;

      const alreadyRemote = remoteFiles.find(
        (rf) => rf.appProperties?.folioId === lb.id || rf.name === lb.name
      );
      if (alreadyRemote) {
        await onLinkedLocal(lb.id, alreadyRemote.id);
        continue;
      }
      const full = await getLocalBookData(lb.id);
      if (!full) continue;
      const folderName = getLocalFolderForBook?.(lb.id) ?? null;
      const driveId = await this.uploadDocument(full, folderName);
      if (driveId) {
        await onLinkedLocal(lb.id, driveId);
        uploaded++;
      }
    }

    return { downloaded, uploaded, removedLocal, deletedRemote, progressSynced, discoveredFolders };
  }
}
