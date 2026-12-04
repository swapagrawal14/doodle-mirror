import './ui/styles.css';
import { loadManifest } from './assets/manifest';
import { EyeTracker } from './face/eyes';
import { VisemeTracker } from './face/visemes';
import { createScores, scorePoses } from './pose/classifier';
import { Hysteresis } from './pose/hysteresis';
import { AssetStore } from './render/asset-store';
import { Character } from './render/character';
import { createStage } from './render/stage';
import { FeatureExtractor } from './tracking/features';
import { Tracker } from './tracking/tracker';
import { CameraFailure, onVideoFrames, startCamera } from './ui/camera';
import { createStartScreen } from './ui/start-screen';

const MANIFEST_URL = '/assets/manifest.json';

const DENIED_MESSAGE =
  'The camera is blocked. Click the camera icon in your address bar, choose Allow, then press Start mirror again.';
const UNAVAILABLE_MESSAGE = 'No camera found. Plug one in and try again, or enjoy the doodle idling here.';

async function boot(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app is missing');

  const manifest = await loadManifest(MANIFEST_URL);
  const assets = new AssetStore(manifest);
  const skin = await assets.loadSkin('default');
  const stage = createStage(app);
  const character = new Character(manifest, skin);

  const eyes = new EyeTracker();
  const visemes = new VisemeTracker();
  let tracking = false;

  const render = (now: number): void => {
    if (!tracking) character.setFace(eyes.update(null, now), 'smile', false);
    const { ctx } = stage;
    ctx.fillStyle = '#0d0714';
    ctx.fillRect(0, 0, stage.width, stage.height);
    character.draw(ctx, now);
    requestAnimationFrame(render);
  };
  requestAnimationFrame(render);

  const start = createStartScreen(app);
  const video = document.createElement('video');
  video.className = 'camera-feed';
  video.hidden = true;
  app.appendChild(video);

  const extractor = new FeatureExtractor();
  const scores = createScores();
  const hysteresis = new Hysteresis();

  start.onStart(async () => {
    start.showLoading();
    try {
      const [tracker] = await Promise.all([Tracker.create(), startCamera(video)]);
      onVideoFrames(video, (now) => {
        const result = tracker.detect(video, now);
        const aspect = video.videoWidth > 0 ? video.videoWidth / video.videoHeight : 4 / 3;
        const features = extractor.compute(result, aspect);
        const { pose, changed } = hysteresis.update(features.valid ? scorePoses(features, scores) : null);
        if (changed) character.setPose(pose, performance.now());
        const face = result.hasFace ? result.face : null;
        character.setFace(
          eyes.update(face, now, aspect),
          visemes.update(face ? face.blendshapes : null),
          face !== null,
        );
      });
      tracking = true;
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
