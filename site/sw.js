/* The Studio used to live at the root of this address and installed a service worker here. The Studio is now under /studio/ (it has its own),
   so this one clears the old cache and removes itself – otherwise returning visitors would keep seeing the old page. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('vextra-')).map((k) => caches.delete(k)))).then(() => self.registration.unregister()).then(() => self.clients.matchAll({ type: 'window' })).then((cs) => cs.forEach((c) => { try { c.navigate(c.url); } catch { /* ignore */ } }))); });
