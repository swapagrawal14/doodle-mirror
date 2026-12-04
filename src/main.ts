import './ui/styles.css';
import { loadManifest } from './assets/manifest';
import { Tracker } from './tracking/tracker';
import type { TrackingResult } from './tracking/types';
import { CameraFailure, onVideoFrames, startCamera } from './ui/camera';
import { createStartScreen } from './ui/start-screen';

const MANIFEST_URL = '/assets/manifest.json';

const DENIED_MESSAGE =
  'The camera is blocked. Click the camera icon in your address bar, choose Allow, then press Start mirror again.';
const UNAVAILABLE_MESSAGE = 'No camera found. Plug one in and try again, or enjoy the doodle idling here.';

let latest: TrackingResult | null = null;

async function boot(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app is missing');

  const manifest = await loadManifest(MANIFEST_URL);
  const idle = manifest.skins.default.poses.idle.file;
  const start = createStartScreen(app, `/assets/${idle}`);

  const video = document.createElement('video');
  video.className = 'camera-feed';
  video.hidden = true;
  app.appendChild(video);

  start.onStart(async () => {
    start.showLoading();
    try {
      const [tracker] = await Promise.all([Tracker.create(), startCamera(video)]);
      onVideoFrames(video, (now) => {
        latest = tracker.detect(video, now);
      });
      start.hide();
    } catch (err) {
      console.error(err);
      if (err instanceof CameraFailure) {
        start.showMessage(err.kind === 'denied' ? DENIED_MESSAGE : UNAVAILABLE_MESSAGE);
      } else {
        start.showMessage('Tracking unavailable. The doodle will keep idling.');
      }
      start.reset();
    }
  });
}

boot().catch((err: unknown) => {
  console.error(err);
});

export function getLatestTracking(): TrackingResult | null {
  return latest;
}
