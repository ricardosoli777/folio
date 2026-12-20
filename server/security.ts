export type EnvMap = Record<string, string | undefined>;

export function jsonResponse(
  body: Record<string, string>,
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  };
  return new Response(JSON.stringify(body), { status, headers });
}

export function methodNotAllowed(allowed: string[]): Response {
  return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405, {
    Allow: allowed.join(', ')
  });
}

export function isSameOriginRequest(request: Request): boolean {
  const secFetchSite = (request.headers.get('sec-fetch-site') || '').trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const origin = (request.headers.get('origin') || '').trim();
  if (origin) {
    try {
      const requestOrigin = new URL(request.url).origin;
      const providedOrigin = new URL(origin).origin;
      if (providedOrigin !== requestOrigin) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

export function shouldSetSecureCookie(request: Request): boolean {
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return true;
  }
}

export function parseCookie(request: Request, name: string): string {
  const header = request.headers.get('cookie') || '';
  if (!header) return '';
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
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

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array | null {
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
