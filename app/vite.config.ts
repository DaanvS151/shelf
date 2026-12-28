import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const WALL = '#36566f'; // the same blue as --wall in src/styles/base.css
const SERVER = process.env.SHELF_SERVER ?? 'http://127.0.0.1:8000';

/** Which version of the app this is, for the log of problems (src/lib/watch.ts). In a container there is no git to ask. */
const version = () => {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
};
process.env.VITE_BUILD ??= version();

/**
 * The preview is a page on claude.ai, which wants to know in words what a page is. Its library comes in files, and there
 * is no server or service worker of ours to have them ready, so the page itself asks for what comes first.
 */
const describe: Plugin = {
  name: 'describe-the-preview',
  transformIndexHtml: {
    order: 'post',
    handler: (html, { bundle }) => {
      // Otherwise only the script of the app would find its server, and only that the library: one after the other.
      const server = Object.values(bundle ?? {}).find((c) => c.type === 'chunk' && c.facadeModuleId?.endsWith('/src/demo/server.ts'));
      const parts = server?.type === 'chunk' ? [server.fileName, ...server.imports].filter((name) => !html.includes(name)) : [];
      const [styles = ''] = /<link rel="stylesheet"[^>]*>/.exec(html) ?? [];
      return html
        .replace(styles, '')
        .replace(
          '</title>',
          `</title>
    <meta name="claude:search" content="A working preview of Shelf, an app for the books in a house. Search the library, see on which shelf each book stands, walk through the rooms in 3D with the real spines, and talk to a librarian about what to read. Point the camera at a book to hear whether it is already at home or fills a gap in a series, and photograph a shelf to have it read and compared." />
    ${parts.map((name) => `<link rel="modulepreload" crossorigin href="./${name}" />`).join('\n    ')}`,
        )
        .replace(
          '<div id="root">',
          // A script waits for the stylesheet before it, so how the page looks comes first and then this. src/demo/packs.ts takes it over.
          `${styles}
    <script>window.early = Object.fromEntries(['./data/library.json', './data/views.bin'].map((url) => [url, fetch(url).catch(() => undefined)]));</script>
    <div id="root">`,
        );
    },
  },
};

/** The page of the preview may have 512 files, so the two files of each thing in a room become one there. src/twin/things.ts reads it. */
const together: Plugin = {
  name: 'things-in-one-file',
  writeBundle({ dir }) {
    const at = join(dir!, 'rooms/things');
    for (const name of readdirSync(at).filter((n) => n.endsWith('.json'))) {
      const kind = join(at, name.replace(/\.json$/, ''));
      const shape = readFileSync(`${kind}.json`);
      const length = Buffer.alloc(4);
      length.writeUInt32LE(shape.length);
      writeFileSync(`${kind}.all.bin`, Buffer.concat([length, shape, readFileSync(`${kind}.bin`)]));
      rmSync(`${kind}.json`);
      rmSync(`${kind}.bin`);
    }
  },
};

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(mode === 'demo' ? [describe, together] : []),
    VitePWA({
      disable: mode === 'demo',
      registerType: 'prompt', // src/main.tsx asks; a reload by itself would lose a note or a photo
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
        maximumFileSizeToCacheInBytes: 12_000_000, // the pop-ups are the largest, and they work without a connection too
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
          {
            // The rooms in 3D and those of the genres, and the librarians' portraits and voices: at once from the phone, and renewed behind it.
            urlPattern: ({ url }) => ['/rooms/', '/genres/', '/people/'].some((at) => url.pathname.startsWith(at)),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'rooms', cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 200, purgeOnQuotaError: true } },
          },
          {
            // Which spines go on which bookcase: what the server says, and without a connection what it said last.
            urlPattern: ({ url }) => /^\/api\/units\/[^/]+\/spines$/.test(url.pathname),
            handler: 'NetworkFirst',
            options: { cacheName: 'spines', networkTimeoutSeconds: 4, cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 30 } },
          },
        ],
      },
    }),
  ],
  base: mode === 'demo' ? './' : '/',
  build: {
    target: 'es2022',
    outDir: mode === 'demo' ? 'dist-demo' : 'dist',
    // A font is always a file of its own: the server doesn't allow one inside the stylesheet, however small.
    assetsInlineLimit: (file, { length }) => (file.endsWith('.woff2') ? false : /\.(svg|webp)$/.test(file) ? length < 7500 : undefined), // the preview may not have more than 512 files
  },
  server: { proxy: Object.fromEntries(['/api', '/media', '/mcp', '/health'].map((path) => [path, SERVER])) },
}));
