export const config = { runtime: 'edge' };

function jsonResponse(body: Record<string, string>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function inferContentType(name: string, upstreamType: string | null): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.epub')) return 'application/epub+zip';
  if (lower.endsWith('.xml')) return 'application/xml; charset=utf-8';
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (lower.endsWith('.csv')) return 'text/csv; charset=utf-8';
  if (upstreamType && !upstreamType.toLowerCase().startsWith('text/html')) {
    return upstreamType;
  }
  return 'application/octet-stream';
}

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const id = (url.searchParams.get('id') || '').trim();
  const name = (url.searchParams.get('name') || '').trim();

  if (!/^[A-Za-z0-9_-]{10,120}$/.test(id)) {
    return jsonResponse({ error: 'INVALID_ID' }, 400);
  }

  const candidateUrls = [
    `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`,
    `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(id)}`
  ];

  let upstream: Response | null = null;
  for (const target of candidateUrls) {
    try {
      const res = await fetch(target, { redirect: 'follow' });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && !ct.startsWith('text/html')) {
        upstream = res;
        break;
      }
    } catch {
      // try next endpoint
    }
  }

  if (!upstream || !upstream.body) {
    return jsonResponse({ error: 'FILE_NOT_PUBLIC' }, 404);
  }

  const contentType = inferContentType(name, upstream.headers.get('content-type'));

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
