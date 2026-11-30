import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig(({ mode }) => {
  const isPoki = mode === 'poki';

  return {
    base: './',
    define: {
      __IS_POKI_BUILD__: JSON.stringify(isPoki),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    cacheDir: './node_modules/.vite',
    plugins: [
      {
        name: 'poki-sdk-html-transform',
        transformIndexHtml(html) {
          if (!isPoki) {
            return html;
          }
          const pokiTag =
            '  <link rel="preconnect" href="https://game-cdn.poki.com" crossorigin />\n' +
            '  <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>\n';
          return html.replace('</head>', `${pokiTag}</head>`);
        },
      },
      {
        name: 'versioned-offline-service-worker',
        generateBundle(_options, bundle) {
          const assetPaths = Object.keys(bundle)
            .filter((name) => name !== 'sw.js')
            .map((name) => `./${name}`);
          const precacheUrls = Array.from(new Set(['./', './index.html', ...assetPaths]));
          // Deterministic content-derived cache key updates automatically when assets change
          const rawKey = precacheUrls.slice().sort().join('|');
          let hash = 2166136261;
          for (let i = 0; i < rawKey.length; i++) {
            hash ^= rawKey.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
          }
          const cacheVersion = `the-other-side-${(hash >>> 0).toString(36)}`;

          const swSource = `/* Auto-generated versioned cache worker for THE OTHER SIDE */
const CACHE_NAME = '${cacheVersion}';
const CACHE_PREFIX = 'the-other-side-';
const PRECACHE_URLS = ${JSON.stringify(precacheUrls)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // HTML navigation: network-first so new deployments take effect immediately while staying offline-resilient
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches
            .match(req, { ignoreSearch: true, ignoreVary: true })
            .then((cached) => cached || caches.match('./index.html', { ignoreVary: true }))
        )
    );
    return;
  }

  // Content-hashed static assets: cache-first with background/fallback network fetch
  event.respondWith(
    caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
`;
          this.emitFile({
            type: 'asset',
            fileName: 'sw.js',
            source: swSource,
          });
        },
      },
    ],
    build: {
      outDir: isPoki ? 'dist-poki' : 'dist',
      emptyOutDir: true,
      target: 'esnext',
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1600,
      rollupOptions: {
        output: {
          manualChunks: {
            phaser: ['phaser'],
          },
        },
      },
    },
    server: {
      port: 3000,
      open: false,
    },
    // @ts-expect-error vitest options
    test: {
      globals: true,
      environment: 'node',
      setupFiles: ['./tests/setup.ts'],
      pool: 'forks',
      testTimeout: 35000,
      include: [
        'tests/unit/**/*.test.ts',
        'tests/integration/**/*.test.ts',
        'tests/levels/**/*.test.ts',
      ],
    },
  };
});
