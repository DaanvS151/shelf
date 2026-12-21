import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const WALL = '#36566f'; // the same blue as --wall in src/styles/base.css
const SERVER = process.env.SHELF_SERVER ?? 'http://127.0.0.1:8000';

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    VitePWA({
      disable: mode === 'demo',
      registerType: 'autoUpdate',
      injectRegister: false, // registered in src/main.tsx
      includeAssets: ['icons/*'],
      manifest: {
        id: '/',
        name: 'Shelf',
        short_name: 'Shelf',
        description: 'The books in this house, and where they are.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: WALL,
        background_color: WALL,
        categories: ['books', 'lifestyle'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Do I have this book?', short_name: 'Lens', url: '/lens' },
          { name: 'Scan shelves', short_name: 'Scan', url: '/scan' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}', '**/*-latin-*.woff2'],
        maximumFileSizeToCacheInBytes: 4_000_000,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/media\//, /^\/mcp/, /^\/health/],
        runtimeCaching: [
          {
            // Pictures never change under the same name.
            urlPattern: ({ url }) => url.pathname.startsWith('/media/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'pictures',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 6000, purgeOnQuotaError: true },
            },
          },
        ],
      },
    }),
  ],
  base: mode === 'demo' ? './' : '/',
  build: { target: 'es2022', outDir: mode === 'demo' ? 'dist-demo' : 'dist' },
  server: { proxy: Object.fromEntries(['/api', '/media', '/mcp', '/health'].map((path) => [path, SERVER])) },
}));
