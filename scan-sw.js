// Online-only scanner app. Nothing is cached: no HTML, credentials or student data.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
// Chrome treats a fetch handler as "installable"; this one always falls through to the network.
self.addEventListener('fetch',()=>{});
