declare const process: { env?: Record<string, string | undefined> };

const OWNER_COOKIE_NAME = 'folio_owner';
const OWNER_SESSION_TTL_SEC = 180 * 24 * 60 * 60;

interface OwnerBody {
  action?: unknown;
  googleAccessToken?: unknown;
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

function getServerConfig() {
  const env = typeof process !== 'undefined' ? process.env : undefined;
  const ownerEmailsRaw = env?.FOLIO_OWNER_EMAIL?.trim() || '';
  const allowedEmails = ownerEmailsRaw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  // Signing secret for owner sessions (never exposed). Falls back to the Google OAuth client secret.
  const signingSecret = env?.FOLIO_OWNER_SECRET?.trim() || env?.GOOGLE_CLIENT_SECRET?.trim() || '';
  const secretMaterial = signingSecret && ownerEmailsRaw ? `${signingSecret}:${ownerEmailsRaw}` : '';

  return {
    ownerEmailsRaw,
    allowedEmails,
    secretMaterial
  };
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

async function deriveSigningKey(secretMaterial: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    enc.encode(`folio-owner-v1:${secretMaterial}`)
  );
  return globalThis.crypto.subtle.importKey(
    'raw',
    digest,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function createOwnerSessionToken(email: string, secretMaterial: string): Promise<string> {
  const enc = new TextEncoder();
  const payload = JSON.stringify({
    email: email.trim().toLowerCase(),
    exp: Date.now() + OWNER_SESSION_TTL_SEC * 1000
  });
  const payloadB64 = bytesToBase64Url(enc.encode(payload));
  const key = await deriveSigningKey(secretMaterial);
  const sigBuf = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(payloadB64));
  const sigB64 = bytesToBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

async function verifyOwnerSessionToken(
  token: string,
  allowedEmails: string[],
  secretMaterial: string
): Promise<string | null> {
  if (!token || !secretMaterial || allowedEmails.length === 0) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const providedSig = base64UrlToBytes(parts[1]);
  if (!providedSig) return null;

  try {
    const enc = new TextEncoder();
    const key = await deriveSigningKey(secretMaterial);
    const expectedSigBuf = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(parts[0]));
    const expectedSig = new Uint8Array(expectedSigBuf);
    if (expectedSig.length !== providedSig.length) return null;

    let diff = 0;
    for (let i = 0; i < expectedSig.length; i++) {
      diff |= expectedSig[i] ^ providedSig[i];
    }
    if (diff !== 0) return null;

    const payloadBytes = base64UrlToBytes(parts[0]);
    if (!payloadBytes) return null;
    const decoded = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      email?: unknown;
      exp?: unknown;
    };
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) return null;
    const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
    if (!email || !allowedEmails.includes(email)) return null;
    return email;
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
    const k = part.slice(0, eq).trim();
    if (k === name) {
      const raw = part.slice(eq + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return '';
}

function buildOwnerCookieHeader(token: string): string {
  return `${OWNER_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=${OWNER_SESSION_TTL_SEC}`;
}

function buildClearOwnerCookieHeader(): string {
  return `${OWNER_COOKIE_NAME}=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

async function verifyGoogleEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        user?: { emailAddress?: unknown };
      } | null;
      const email =
        typeof data?.user?.emailAddress === 'string' ? data.user.emailAddress.trim().toLowerCase() : '';
      if (email) return email;
    }

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!userInfoRes.ok) return null;
    const info = (await userInfoRes.json().catch(() => null)) as { email?: unknown } | null;
    const email = typeof info?.email === 'string' ? info.email.trim().toLowerCase() : '';
    return email || null;
  } catch {
    return null;
  }
}

/**
 * Owner-session endpoint only. AI chat and neural voice now run directly on the device
 * with each user's own Google Gemini API key, so no AI provider key lives on the server.
 */
export async function GET(request: Request): Promise<Response> {
  const cfg = getServerConfig();
  const hasServerConfig = Boolean(cfg.secretMaterial && cfg.allowedEmails.length > 0);
  const cookieToken = parseCookie(request, OWNER_COOKIE_NAME);
  const ownerEmail = hasServerConfig
    ? await verifyOwnerSessionToken(cookieToken, cfg.allowedEmails, cfg.secretMaterial)
    : null;

  return jsonResponse(
    {
      serverConfigured: String(hasServerConfig),
      ownerAuthenticated: String(Boolean(ownerEmail))
    },
    200
  );
}

export async function POST(request: Request): Promise<Response> {
  let body: OwnerBody;
  try {
    body = (await request.json()) as OwnerBody;
  } catch {
    return jsonResponse({ error: 'INVALID_JSON' }, 400);
  }

  const cfg = getServerConfig();

  if (body.action === 'logout-owner') {
    return jsonResponse({ ok: 'true' }, 200, { 'Set-Cookie': buildClearOwnerCookieHeader() });
  }

  if (body.action === 'verify-owner') {
    if (!cfg.secretMaterial || cfg.allowedEmails.length === 0) {
      return jsonResponse({ error: 'OWNER_NOT_CONFIGURED' }, 400);
    }
    const googleAccessToken =
      typeof body.googleAccessToken === 'string' ? body.googleAccessToken.trim() : '';
    if (!googleAccessToken) {
      return jsonResponse({ error: 'MISSING_GOOGLE_TOKEN' }, 400);
    }
    const verifiedEmail = await verifyGoogleEmail(googleAccessToken);
    if (!verifiedEmail) {
      return jsonResponse({ error: 'INVALID_GOOGLE_TOKEN' }, 401);
    }
    if (!cfg.allowedEmails.includes(verifiedEmail)) {
      return jsonResponse({ error: 'NOT_OWNER' }, 403);
    }
    const ownerSessionToken = await createOwnerSessionToken(verifiedEmail, cfg.secretMaterial);
    return jsonResponse(
      { ok: 'true', ownerSessionToken },
      200,
      { 'Set-Cookie': buildOwnerCookieHeader(ownerSessionToken) }
    );
  }

  return jsonResponse({ error: 'GONE_USE_DEVICE_GEMINI' }, 410);
}
