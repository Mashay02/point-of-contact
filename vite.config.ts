import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// Three pages: the street-level game (index.html), the whole-UK map played alone (uk.html), and
// the head-to-head UK game for two players (versus.html). The head-to-head game runs on the dev
// server itself (src/uk/versus-server.ts, over Vite's own websocket), so `npm run dev` is all
// it needs: open /versus.html in two browsers, the first in is Red, the second Teal.
export default defineConfig({
  build: {
    // The UK pages load their data with a top-level await.
    target: 'es2022',
    rollupOptions: { input: { main: 'index.html', uk: 'uk.html', versus: 'versus.html' } },
  },
  plugins: [{
    name: 'versus-server',
    configureServer(server) {
      server.httpServer?.once('listening', async () => {
        const mod = await server.ssrLoadModule('/src/uk/versus-server.ts');
        mod.attach(server.ws, JSON.parse(readFileSync('public/uk/uk.json', 'utf8')));
        console.log('versus game server ready: open /versus.html');
      });
    },
  }],
});
