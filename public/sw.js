// Deixa o VEIO instalável como aplicativo. Não guarda páginas nem dados: tudo vem sempre da internet, na versão mais nova.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
