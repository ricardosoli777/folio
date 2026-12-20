import { describe, expect, it } from 'vitest';
import { handleDriveAuth, sealRefreshToken, unsealRefreshToken } from '../../server/driveAuth';
import {
  createOwnerSessionToken,
  handleExplain,
  verifyOwnerSessionToken
} from '../../server/ownerSession';
import { isSameOriginRequest } from '../../server/security';
import { handleShare, inferContentType, isValidDriveFileId } from '../../server/shareProxy';

describe('server/security isSameOriginRequest', () => {
  it('allows same-origin Origin and Sec-Fetch-Site headers', () => {
    const req = new Request('https://foliopaper.app/api/drive-auth', {
      method: 'POST',
      headers: {
        Origin: 'https://foliopaper.app',
        'Sec-Fetch-Site': 'same-origin'
      }
    });
    expect(isSameOriginRequest(req)).toBe(true);
  });

  it('allows direct requests with no Origin and Sec-Fetch-Site: none', () => {
    const req = new Request('https://foliopaper.app/api/explain', {
      method: 'POST',
      headers: {
        'Sec-Fetch-Site': 'none'
      }
    });
    expect(isSameOriginRequest(req)).toBe(true);
  });

  it('blocks cross-site Sec-Fetch-Site', () => {
    const req = new Request('https://foliopaper.app/api/drive-auth', {
      method: 'POST',
      headers: {
        'Sec-Fetch-Site': 'cross-site'
      }
    });
    expect(isSameOriginRequest(req)).toBe(false);
  });

  it('blocks mismatched Origin', () => {
    const req = new Request('https://foliopaper.app/api/drive-auth', {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example'
      }
    });
    expect(isSameOriginRequest(req)).toBe(false);
  });
});

describe('server/driveAuth AES-256-GCM sealing and HTTP guards', () => {
  it('round-trips sealed refresh tokens and rejects wrong secret or tampering', async () => {
    const secret = 'test-oauth-client-secret-value';
    const token = '1//0gFakeRefreshTokenForTesting';
    const sealed = await sealRefreshToken(token, secret);

    expect(sealed.startsWith('v1.')).toBe(true);
    expect(await unsealRefreshToken(sealed, secret)).toBe(token);
    expect(await unsealRefreshToken(sealed, 'wrong-secret')).toBeNull();

    const parts = sealed.split('.');
    const flipped = parts[2].slice(0, -1) + (parts[2].endsWith('A') ? 'B' : 'A');
    expect(await unsealRefreshToken(`${parts[0]}.${parts[1]}.${flipped}`, secret)).toBeNull();
  });

  it('returns 405 with Allow: POST for GET', async () => {
    const req = new Request('https://foliopaper.app/api/drive-auth', { method: 'GET' });
    const res = await handleDriveAuth(req, {});
    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('POST');
  });

  it('blocks cross-origin POST with 403', async () => {
    const req = new Request('https://foliopaper.app/api/drive-auth', {
      method: 'POST',
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' })
    });
    const res = await handleDriveAuth(req, {});
    expect(res.status).toBe(403);
  });

  it('clears cookie on logout', async () => {
    const req = new Request('https://foliopaper.app/api/drive-auth', {
      method: 'POST',
      headers: { Origin: 'https://foliopaper.app', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' })
    });
    const res = await handleDriveAuth(req, {});
    expect(res.status).toBe(200);
    const setCookie = res.headers.get('Set-Cookie') || '';
    expect(setCookie).toContain('Max-Age=0');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
  });
});

describe('server/ownerSession HMAC verification and HTTP guards', () => {
  it('round-trips owner session tokens and rejects tampering or disallowed email', async () => {
    const secretMaterial = 'my-secret:owner@example.com';
    const token = await createOwnerSessionToken('owner@example.com', secretMaterial);

    expect(
      await verifyOwnerSessionToken(token, ['owner@example.com'], secretMaterial)
    ).toBe('owner@example.com');
    expect(
      await verifyOwnerSessionToken(token, ['other@example.com'], secretMaterial)
    ).toBeNull();

    const [payload, sig] = token.split('.');
    const badSig = sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A');
    expect(
      await verifyOwnerSessionToken(`${payload}.${badSig}`, ['owner@example.com'], secretMaterial)
    ).toBeNull();
  });

  it('returns serverConfigured true on GET without auth cookie', async () => {
    const req = new Request('https://foliopaper.app/api/explain', { method: 'GET' });
    const res = await handleExplain(req, {
      GOOGLE_CLIENT_SECRET: 'secret-value',
      FOLIO_OWNER_EMAIL: 'owner@example.com'
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, string>;
    expect(body).toEqual({
      serverConfigured: 'true',
      ownerAuthenticated: 'false'
    });
  });

  it('blocks cross-origin POST with 403 and returns 410 for legacy actions', async () => {
    const crossOrigin = new Request('https://foliopaper.app/api/explain', {
      method: 'POST',
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'legacy' })
    });
    expect((await handleExplain(crossOrigin, {})).status).toBe(403);

    const legacy = new Request('https://foliopaper.app/api/explain', {
      method: 'POST',
      headers: { Origin: 'https://foliopaper.app', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'chat' })
    });
    expect((await handleExplain(legacy, {})).status).toBe(410);
  });
});

describe('server/shareProxy validation and MIME inference', () => {
  it('validates Drive file IDs strictly', () => {
    expect(isValidDriveFileId('1AbCdEfGhIjKlMnOpQrStUvWxYz_09-12')).toBe(true);
    expect(isValidDriveFileId('../etc/passwd')).toBe(false);
    expect(isValidDriveFileId('short')).toBe(false);
  });

  it('infers safe MIME types and never passes through text/html', () => {
    expect(inferContentType('book.pdf', 'application/octet-stream')).toBe('application/pdf');
    expect(inferContentType('novel.epub', null)).toBe('application/epub+zip');
    expect(inferContentType('nfe.xml', null)).toBe('application/xml; charset=utf-8');
    expect(inferContentType('doc.docx', null)).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    expect(inferContentType('sheet.xlsx', null)).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    expect(inferContentType('data.csv', null)).toBe('text/csv; charset=utf-8');
    expect(inferContentType('unknown.bin', 'text/html; charset=utf-8')).toBe(
      'application/octet-stream'
    );
  });

  it('rejects POST with 405 and invalid IDs with 400', async () => {
    const postRes = await handleShare(
      new Request('https://foliopaper.app/api/share?id=1AbCdEfGhIjKlMnOp', { method: 'POST' })
    );
    expect(postRes.status).toBe(405);
    expect(postRes.headers.get('Allow')).toBe('GET, HEAD');

    const badTraversal = await handleShare(
      new Request('https://foliopaper.app/api/share?id=../etc/passwd', { method: 'GET' })
    );
    expect(badTraversal.status).toBe(400);

    const badShort = await handleShare(
      new Request('https://foliopaper.app/api/share?id=short', { method: 'GET' })
    );
    expect(badShort.status).toBe(400);
  });
});
