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
      if (rel !== 'sw.js' && !rel.endsWith('.wasm') && !baseName.startsWith('_')) {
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

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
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
    const staticMatch = url.pathname.match(/^\/(sobre|privacy|terms)(?:\.html)?\/?$/);
    if (staticMatch) {
      const fallbackPath = './' + staticMatch[1] + '.html';
      event.respondWith(
        fetch(request)
          .then((res) => {
            if (res && res.ok) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return res;
          })
          .catch(() => caches.match(request).then((c) => c || caches.match(fallbackPath)))
      );
      return;
    }

    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache
          .match('./index.html')
          .then((cached) => cached || cache.match('./'))
          .then((cached) => {
            if (cached) return cached;
            return fetch(request)
              .then((res) => {
                if (res && res.ok) {
                  cache.put('./index.html', res.clone());
                }
                return res;
              })
              .catch(() => caches.match('./index.html').then((c) => c || caches.match('./')));
          })
      )
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'));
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
