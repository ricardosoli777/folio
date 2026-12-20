import {
  base64UrlToBytes,
  bytesToBase64Url,
  isSameOriginRequest,
  jsonResponse,
  methodNotAllowed,
  parseCookie,
  shouldSetSecureCookie,
  type EnvMap
} from './security';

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

function getDriveOAuthConfig(env: EnvMap): { clientId: string; clientSecret: string } {
  const clientId = env.GOOGLE_CLIENT_ID?.trim() || env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim() || '';
  return { clientId, clientSecret };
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

export async function sealRefreshToken(
  refreshToken: string,
  clientSecret: string
): Promise<string> {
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

export async function unsealRefreshToken(
  sealed: string,
  clientSecret: string
): Promise<string | null> {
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

function buildCookieHeader(sealed: string, request: Request): string {
  const secure = shouldSetSecureCookie(request) ? 'Secure; ' : '';
  return `${DRIVE_COOKIE_NAME}=${encodeURIComponent(sealed)}; Path=/api; HttpOnly; ${secure}SameSite=Lax; Max-Age=${DRIVE_COOKIE_TTL_SEC}`;
}

function buildClearCookieHeader(request: Request): string {
  const secure = shouldSetSecureCookie(request) ? 'Secure; ' : '';
  return `${DRIVE_COOKIE_NAME}=; Path=/api; HttpOnly; ${secure}SameSite=Lax; Max-Age=0`;
}

export async function handleDriveAuth(request: Request, env: EnvMap): Promise<Response> {
  if (request.method !== 'POST') {
    return methodNotAllowed(['POST']);
  }

  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'FORBIDDEN_ORIGIN' }, 403);
  }

  let body: DriveAuthBody = {};
  try {
    body = (await request.json()) as DriveAuthBody;
  } catch {
    return jsonResponse({ error: 'INVALID_BODY' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';

  if (action === 'logout') {
    return jsonResponse({ ok: 'true' }, 200, {
      'Set-Cookie': buildClearCookieHeader(request)
    });
  }

  const { clientId, clientSecret } = getDriveOAuthConfig(env);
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
      extraHeaders['Set-Cookie'] = buildCookieHeader(sealed, request);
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
        'Set-Cookie': buildClearCookieHeader(request)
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
          'Set-Cookie': buildClearCookieHeader(request)
        });
      }
      return jsonResponse({ error: 'REFRESH_FAILED' }, 502);
    }

    let rotatedSealed = '';
    const extraHeaders: Record<string, string> = {};
    if (data.refresh_token) {
      rotatedSealed = await sealRefreshToken(data.refresh_token, clientSecret);
      extraHeaders['Set-Cookie'] = buildCookieHeader(rotatedSealed, request);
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
