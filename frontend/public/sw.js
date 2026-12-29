// Deliberately caches nothing: no stale app after a deploy and no stale money
// figures. Only page navigations are handled, to show a message when offline.
// API calls are never touched.

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const OFFLINE_PAGE = `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HostelSplit</title>
<body style="font-family: system-ui, sans-serif; padding: 1rem">
<p>You are offline. Connect to the internet and reload.</p>`;

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
    ),
  );
});
