import type { BookMeta, StoredBook } from './types';

const DRIVE_CLIENT_ID_KEY = 'folio.gdrive.clientId.v1';
const DRIVE_EMAIL_KEY = 'folio.gdrive.email.v1';
const DRIVE_TOKEN_SESSION_KEY = 'folio.gdrive.token.v1';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_NAME = 'Folio';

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
  appProperties?: {
    folioId?: string;
    format?: string;
    lastPage?: string;
    markedPage?: string;
  };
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
  if (format === 'pdf' || name.toLowerCase().endsWith('.pdf')) return 'application/pdf';
  if (format === 'xml' || name.toLowerCase().endsWith('.xml')) return 'application/xml';
  if (format === 'word' || name.toLowerCase().endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (name.toLowerCase().endsWith('.csv')) return 'text/csv';
  if (name.toLowerCase().endsWith('.xls')) return 'application/vnd.ms-excel';
  return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
}

export class DriveSyncService {
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;
  private folderId: string | null = null;
  private userEmail: string | null = this.readSavedEmail();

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

  async connect(promptMode: 'consent' | '' = ''): Promise<boolean> {
    const clientId = this.getClientId();
    if (!clientId) {
      throw new Error('MISSING_CLIENT_ID');
    }

    await loadGsiScript();
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      throw new Error('GSI_UNAVAILABLE');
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

    try {
      const aboutRes = await this.driveFetch(
        'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)'
      );
      if (aboutRes.ok) {
        const info = (await aboutRes.json()) as { user?: { emailAddress?: string } };
        this.saveEmail(info.user?.emailAddress ?? null);
      }
    } catch {
      // optional email display
    }

    await this.ensureFolder();
    return true;
  }

  disconnect(): void {
    const tok = this.accessToken;
    this.accessToken = null;
    this.tokenExpiresAt = 0;
    this.folderId = null;
    this.saveToken(null, 0);
    this.saveEmail(null);
    if (tok && window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(tok);
    }
  }

  private readSavedToken(): { accessToken: string; expiresAt: number } | null {
    try {
      const raw = sessionStorage.getItem(DRIVE_TOKEN_SESSION_KEY);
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
      sessionStorage.removeItem(DRIVE_TOKEN_SESSION_KEY);
      return null;
    } catch {
      return null;
    }
  }

  private saveToken(token: string | null, expiresAt: number): void {
    try {
      if (token && expiresAt > Date.now()) {
        sessionStorage.setItem(
          DRIVE_TOKEN_SESSION_KEY,
          JSON.stringify({ accessToken: token, expiresAt })
        );
      } else {
        sessionStorage.removeItem(DRIVE_TOKEN_SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }

  private async driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
    if (!this.isConnected()) {
      throw new Error('NOT_CONNECTED');
    }
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${this.accessToken}`);
    return fetch(url, { ...init, headers });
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

  async uploadDocument(book: StoredBook): Promise<string | null> {
    if (!this.isConnected()) return null;

    const folderId = await this.ensureFolder();
    const mime = getMimeForFormat(book.name, book.format);
    const appProperties = {
      folioId: book.id,
      format: book.format ?? 'pdf',
      lastPage: String(book.lastPage ?? 1),
      markedPage: book.markedPage ? String(book.markedPage) : ''
    };

    if (book.driveFileId) {
      await this.syncProgressToDrive(book.driveFileId, book.lastPage, book.markedPage);
      return book.driveFileId;
    }

    const boundary = 'folio_multipart_' + Math.random().toString(36).slice(2);
    const metadata = JSON.stringify({
      name: book.name,
      parents: [folderId],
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
            markedPage: markedPage ? String(markedPage) : ''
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

  async deleteFromDrive(driveFileId: string): Promise<void> {
    if (!this.isConnected() || !driveFileId) return;
    try {
      await this.driveFetch(`https://www.googleapis.com/drive/v3/files/${driveFileId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trashed: true })
      });
    } catch {
      // ignore
    }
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
      markedPage: number | null
    ) => Promise<void>,
    onLinkedLocal: (localId: string, driveFileId: string) => Promise<void>
  ): Promise<{ downloaded: number; uploaded: number }> {
    if (!this.isConnected()) {
      return { downloaded: 0, uploaded: 0 };
    }

    const folderId = await this.ensureFolder();
    const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
    const listRes = await this.driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,mimeType,size,appProperties)&pageSize=100`
    );
    if (!listRes.ok) {
      throw new Error('LIST_FAILED');
    }

    const payload = (await listRes.json()) as { files?: DriveFileRecord[] };
    const remoteFiles = payload.files ?? [];
    const byDriveId = new Map(localBooks.filter((b) => b.driveFileId).map((b) => [b.driveFileId!, b]));
    const byFolioId = new Map(localBooks.map((b) => [b.id, b]));

    let downloaded = 0;
    let uploaded = 0;

    for (const rf of remoteFiles) {
      const existing =
        byDriveId.get(rf.id) ??
        (rf.appProperties?.folioId ? byFolioId.get(rf.appProperties.folioId) : undefined) ??
        localBooks.find((b) => b.name === rf.name);

      if (existing) {
        if (!existing.driveFileId) {
          await onLinkedLocal(existing.id, rf.id);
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

      await onDownloaded(rf.name, rf.mimeType || '', buf, rf.id, lastPage, markedPage);
      downloaded++;
    }

    for (const lb of localBooks) {
      if (lb.driveFileId) continue;
      const alreadyRemote = remoteFiles.find(
        (rf) => rf.appProperties?.folioId === lb.id || rf.name === lb.name
      );
      if (alreadyRemote) {
        await onLinkedLocal(lb.id, alreadyRemote.id);
        continue;
      }
      const full = await getLocalBookData(lb.id);
      if (!full) continue;
      const driveId = await this.uploadDocument(full);
      if (driveId) {
        await onLinkedLocal(lb.id, driveId);
        uploaded++;
      }
    }

    return { downloaded, uploaded };
  }
}
