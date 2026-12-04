import { type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { cpSync, existsSync, createReadStream, statSync } from 'node:fs';
import { resolve, extname } from 'node:path';

const ROOT = import.meta.dirname;
const ASSET_DIR = resolve(ROOT, 'assets');
const MIME: Record<string, string> = {
  '.json': 'application/json',
  '.png': 'image/png',
};

/** Serves ./assets at /assets in dev and copies it into dist/assets on build. */
function serveAssets(): Plugin {
  return {
    name: 'doodle-mirror-assets',
    configureServer(server) {
      server.middlewares.use('/assets', (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? '/').split('?')[0]);
        const file = resolve(ASSET_DIR, '.' + rel);
        if (!file.startsWith(ASSET_DIR) || !existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
        createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      cpSync(ASSET_DIR, resolve(ROOT, 'dist/assets'), { recursive: true });
    },
  };
}

export default defineConfig({
  // GitHub Pages serves the app from /doodle-mirror/; local dev and other hosts use /.
  base: process.env.GITHUB_PAGES === 'true' ? '/doodle-mirror/' : '/',
  // Bundled JS/CSS go to dist/bundle so dist/assets stays the art folder.
  build: { assetsDir: 'bundle', target: 'es2022' },
  plugins: [serveAssets()],
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
