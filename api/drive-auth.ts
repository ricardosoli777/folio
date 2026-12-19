declare const process: { env?: Record<string, string | undefined> };

const DRIVE_COOKIE_NAME = 'folio_drive_rt';
const DRIVE_COOKIE_TTL_SEC = 365 * 24 * 60 * 60;

interface DriveAuthBody {
  action?: unknown;
  code?: unknown;
  sealedRefreshToken?: unknown;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

function jsonResponse(
  body: Record<string, string>,
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  };
  return new Response(JSON.stringify(body), { status, headers });
}

function getDriveOAuthConfig(): { clientId: string; clientSecret: string } {
  const env = typeof process !== 'undefined' ? process.env : undefined;
  const clientId =
    env?.GOOGLE_CLIENT_ID?.trim() || env?.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = env?.GOOGLE_CLIENT_SECRET?.trim() || '';
  return { clientId, clientSecret };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function deriveAesKey(clientSecret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    enc.encode(`folio-drive-rt-v1:${clientSecret}`)
  );
  return globalThis.crypto.subtle.importKey(
    'raw',
    digest,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function sealRefreshToken(refreshToken: string, clientSecret: string): Promise<string> {
  const key = await deriveAesKey(clientSecret);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(refreshToken);
  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );
  return `v1.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(cipherBuf))}`;
}

async function unsealRefreshToken(sealed: string, clientSecret: string): Promise<string | null> {
  if (!sealed || !sealed.startsWith('v1.')) return null;
  const parts = sealed.split('.');
  if (parts.length !== 3 || !parts[1] || !parts[2]) return null;
  const iv = base64UrlToBytes(parts[1]);
  const cipher = base64UrlToBytes(parts[2]);
  if (!iv || !cipher || iv.length !== 12) return null;

  try {
    const key = await deriveAesKey(clientSecret);
    const plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.slice() },
      key,
      cipher.slice()
    );
    const text = new TextDecoder().decode(plainBuf).trim();
    return text || null;
  } catch {
    return null;
  }
}

function parseCookie(request: Request, name: string): string {
  const header = request.headers.get('cookie') || '';
  if (!header) return '';
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      const val = part.slice(eq + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return '';
}

function buildCookieHeader(sealed: string): string {
  return `${DRIVE_COOKIE_NAME}=${encodeURIComponent(sealed)}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=${DRIVE_COOKIE_TTL_SEC}`;
}

function buildClearCookieHeader(): string {
  return `${DRIVE_COOKIE_NAME}=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export async function POST(request: Request): Promise<Response> {
  let body: DriveAuthBody = {};
  try {
    body = (await request.json()) as DriveAuthBody;
  } catch {
    return jsonResponse({ error: 'INVALID_BODY' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';

  if (action === 'logout') {
    return jsonResponse({ ok: 'true' }, 200, {
      'Set-Cookie': buildClearCookieHeader()
    });
  }

  const { clientId, clientSecret } = getDriveOAuthConfig();
  if (!clientId || !clientSecret) {
    return jsonResponse({ error: 'DRIVE_AUTH_NOT_CONFIGURED' }, 503);
  }

  if (action === 'exchange') {
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (!code) {
      return jsonResponse({ error: 'MISSING_CODE' }, 400);
    }

    const form = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: 'postmessage',
      grant_type: 'authorization_code'
    });

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString()
    });

    const data = (await tokenRes.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!tokenRes.ok || !data.access_token) {
      return jsonResponse({ error: data.error || 'EXCHANGE_FAILED' }, 400);
    }

    let sealed = '';
    const extraHeaders: Record<string, string> = {};
    if (data.refresh_token) {
      sealed = await sealRefreshToken(data.refresh_token, clientSecret);
      extraHeaders['Set-Cookie'] = buildCookieHeader(sealed);
    }

    return jsonResponse(
      {
        accessToken: data.access_token,
        expiresIn: String(data.expires_in ?? 3500),
        sealedRefreshToken: sealed
      },
      200,
      extraHeaders
    );
  }

  if (action === 'refresh') {
    const bodySealed =
      typeof body.sealedRefreshToken === 'string' ? body.sealedRefreshToken.trim() : '';
    const cookieSealed = parseCookie(request, DRIVE_COOKIE_NAME);
    const candidate = bodySealed || cookieSealed;

    if (!candidate) {
      return jsonResponse({ error: 'NO_REFRESH_TOKEN' }, 401);
    }

    const refreshToken = await unsealRefreshToken(candidate, clientSecret);
    if (!refreshToken) {
      return jsonResponse({ error: 'NO_REFRESH_TOKEN' }, 401, {
        'Set-Cookie': buildClearCookieHeader()
      });
    }

    const form = new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token'
    });

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString()
    });

    const data = (await tokenRes.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!tokenRes.ok || !data.access_token) {
      if (data.error === 'invalid_grant') {
        return jsonResponse({ error: 'REVOKED' }, 401, {
          'Set-Cookie': buildClearCookieHeader()
        });
      }
      return jsonResponse({ error: 'REFRESH_FAILED' }, 502);
    }

    let rotatedSealed = '';
    const extraHeaders: Record<string, string> = {};
    if (data.refresh_token) {
      rotatedSealed = await sealRefreshToken(data.refresh_token, clientSecret);
      extraHeaders['Set-Cookie'] = buildCookieHeader(rotatedSealed);
    }

    return jsonResponse(
      {
        accessToken: data.access_token,
        expiresIn: String(data.expires_in ?? 3500),
        sealedRefreshToken: rotatedSealed
      },
      200,
      extraHeaders
    );
  }

  return jsonResponse({ error: 'UNKNOWN_ACTION' }, 400);
}
