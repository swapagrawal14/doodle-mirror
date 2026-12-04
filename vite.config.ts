import { build, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { cpSync, existsSync, createReadStream, readdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, extname, relative, sep } from 'node:path';
import { isLazyFile, precacheLists } from './src/pwa/strategy';
import { CONFIG } from './src/config';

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

const BASE = process.env.GITHUB_PAGES === 'true' ? '/doodle-mirror/' : '/';

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listFiles(resolve(dir, e.name)) : [resolve(dir, e.name)],
  );
}

/**
 * Builds src/pwa/sw.ts into dist/sw.js after the bundle, art and public files are in dist. The precache lists and the cache
 * version (a hash of every small built file) are baked in, so each deploy gets its own cache and old ones are deleted.
 */
function serviceWorker(): Plugin {
  return {
    name: 'doodle-mirror-sw',
    apply: 'build',
    async closeBundle() {
      const dist = resolve(ROOT, 'dist');
      const files = listFiles(dist).map((f) => relative(dist, f).split(sep).join('/'));
      const lists = precacheLists(files, BASE);
      const hash = createHash('sha1');
      for (const f of files.filter((f) => !isLazyFile(f) && f !== 'sw.js')) {
        hash.update(f);
        hash.update(readFileSync(resolve(dist, f)));
      }
      await build({
        configFile: false,
        logLevel: 'warn',
        publicDir: false,
        base: BASE,
        define: {
          __SW_VERSION__: JSON.stringify(hash.digest('hex').slice(0, 10)),
          __SW_PREFIX__: JSON.stringify(CONFIG.SW_CACHE_PREFIX),
          __SW_ESSENTIALS__: JSON.stringify(lists.essentials),
          __SW_ART__: JSON.stringify(lists.art),
        },
        build: {
          outDir: dist,
          emptyOutDir: false,
          target: 'es2022',
          lib: { entry: resolve(ROOT, 'src/pwa/sw.ts'), formats: ['iife'], name: 'doodleMirrorSw', fileName: () => 'sw.js' },
        },
      });
    },
  };
}

export default defineConfig({
  // GitHub Pages serves the app from /doodle-mirror/; local dev and other hosts use /.
  base: BASE,
  // Bundled JS/CSS go to dist/bundle so dist/assets stays the art folder.
  build: { assetsDir: 'bundle', target: 'es2022' },
  plugins: [serveAssets(), serviceWorker()],
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
