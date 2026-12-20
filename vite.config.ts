import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function collectFiles(dir: string, baseDir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, baseDir, out);
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      const baseName = path.basename(rel);
      const isStandaloneHtml =
        rel === 'index.html' ||
        rel === 'sobre.html' ||
        rel === 'privacy.html' ||
        rel === 'terms.html';
      if (
        rel !== 'sw.js' &&
        !rel.endsWith('.wasm') &&
        !baseName.startsWith('_') &&
        !rel.startsWith('screenshots/') &&
        !isStandaloneHtml
      ) {
        out.push(`./${rel}`);
      }
    }
  }
}

function folioOfflinePrecachePlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'folio-offline-precache',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files: string[] = ['./'];
      collectFiles(outDir, outDir, files);
      const uniqueFiles = Array.from(new Set(files));
      const cacheName = `folio-offline-${Date.now()}`;

      const swSource = `const CACHE_NAME = ${JSON.stringify(cacheName)};
const SHARE_INBOX_CACHE = 'folio-shared-inbox';
const PRECACHE_URLS = ${JSON.stringify(uniqueFiles, null, 2)};

async function stripRedirect(res) {
  if (!res || !res.redirected) return res;
  const body = await res.clone().arrayBuffer();
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        let rootOk = false;
        await Promise.all(
          PRECACHE_URLS.map((url) =>
            fetch(url, { cache: 'reload' })
              .then(async (res) => {
                if (!res || !res.ok) return null;
                const clean = await stripRedirect(res);
                await cache.put(url, clean);
                if (url === './') rootOk = true;
                return null;
              })
              .catch(() => null)
          )
        );
        if (!rootOk) {
          const existingRoot = await cache.match('./');
          rootOk = Boolean(existingRoot);
        }
        if (rootOk) {
          await self.skipWaiting();
        }
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== SHARE_INBOX_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function handleShareTarget(request) {
  try {
    const formData = await request.formData();
    let files = formData.getAll('documents');
    if (!files || files.length === 0) {
      files = [];
      for (const value of formData.values()) {
        if (value && typeof value.arrayBuffer === 'function') {
          files.push(value);
        }
      }
    }
    const inbox = await caches.open(SHARE_INBOX_CACHE);
    const stamp = Date.now();
    let idx = 0;

    for (const item of files) {
      if (item && typeof item.arrayBuffer === 'function') {
        const buffer = await item.arrayBuffer();
        const fileName = item.name || ('documento-' + idx);
        const key = './__shared/' + stamp + '-' + (idx++);
        await inbox.put(
          key,
          new Response(buffer, {
            headers: {
              'Content-Type': item.type || 'application/octet-stream',
              'X-Filename': encodeURIComponent(fileName)
            }
          })
        );
      }
    }
  } catch {
    // Ignore share errors and still redirect to app
  }
  return Response.redirect(new URL('./?shared=1', self.location.href).href, 303);
}

function fetchWithTimeout(input, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(input, { ...(init || {}), signal: controller.signal }).finally(() =>
    clearTimeout(timer)
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method === 'POST' && url.origin === self.location.origin && url.pathname.endsWith('/share-target')) {
    event.respondWith(handleShareTarget(request));
    return;
  }

  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    const cleanPath =
      url.pathname.length > 1 && url.pathname.endsWith('/')
        ? url.pathname.slice(0, -1)
        : url.pathname;
    const isStaticPage =
      cleanPath === '/sobre' ||
      cleanPath === '/sobre.html' ||
      cleanPath === '/privacy' ||
      cleanPath === '/privacy.html' ||
      cleanPath === '/terms' ||
      cleanPath === '/terms.html';
    if (isStaticPage) {
      event.respondWith(
        fetchWithTimeout(request, { cache: 'no-cache' }, 3500)
          .then(async (res) => {
            const clean = await stripRedirect(res);
            const contentType = (clean && clean.headers.get('content-type') || '').toLowerCase();
            if (clean && clean.ok && contentType.includes('text/html')) {
              const clone = clean.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return clean;
          })
          .catch(() => caches.match(request).then((c) => stripRedirect(c)))
      );
      return;
    }

    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const res = await fetchWithTimeout('./', { cache: 'no-cache' }, 3500);
          const contentType = (res && res.headers.get('content-type') || '').toLowerCase();
          if (res && res.ok && contentType.includes('text/html')) {
            const clean = await stripRedirect(res);
            cache.put('./', clean.clone());
            return clean;
          }
        } catch {
          // Offline or timed out — fall back to cached shell
        }
        const cached = await cache.match('./');
        if (cached) return stripRedirect(cached);
        return fetch(request);
      })
    );
    return;
  }

  const isStaticAsset = /\.(?:js|mjs|css|json|wasm|woff2?|png|svg|ico)$/i.test(url.pathname);
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          const contentType = (response && response.headers.get('content-type') || '').toLowerCase();
          if (isStaticAsset && contentType.includes('text/html')) {
            return new Response('', { status: 404, statusText: 'Stale Asset' });
          }
          if (response && response.ok && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
    })
  );
});
`;
      fs.writeFileSync(path.join(outDir, 'sw.js'), swSource, 'utf8');
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [folioOfflinePrecachePlugin()],
  optimizeDeps: {
    exclude: ['@diffusionstudio/vits-web']
  },
  worker: {
    format: 'es'
  },
  build: {
    target: 'esnext'
  },
  server: {
    host: true,
    port: 5173
  },
  preview: {
    host: true,
    port: 4173
  }
});
