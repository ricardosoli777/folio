// Development placeholder; production builds generate dist/sw.js with all precached assets.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
