import { loadManifest } from './assets/manifest';

async function boot(): Promise<void> {
  const manifest = await loadManifest('/assets/manifest.json');
  const app = document.getElementById('app');
  if (app) app.textContent = `Doodle Mirror: ${Object.keys(manifest.skins).length} skins loaded`;
}

boot().catch((err: unknown) => {
  console.error(err);
});
