import './ui/styles.css';
import { loadManifest, type SkinId } from './assets/manifest';
import { EyeTracker } from './face/eyes';
import { VisemeTracker } from './face/visemes';
import { createScores, scorePoses } from './pose/classifier';
import { Hysteresis } from './pose/hysteresis';
import { AssetStore } from './render/asset-store';
import { Background } from './render/background';
import { Character } from './render/character';
import { createStage } from './render/stage';
import { FeatureExtractor } from './tracking/features';
import { CONFIG } from './config';
import { Tracker } from './tracking/tracker';
import { CameraFailure, onVideoFrames, startCamera } from './ui/camera';
import { createControlBar } from './ui/controls';
import { createDebugOverlay } from './ui/debug';
import { Recorder } from './record/recorder';
import { computeLayout } from './render/layout';
import { createStartScreen } from './ui/start-screen';

const MANIFEST_URL = `${import.meta.env.BASE_URL}assets/manifest.json`;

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
  const plate = await assets.loadBackground().catch((err: unknown) => {
    console.warn('Background failed to load, using a plain backdrop', err);
    return null;
  });
  const background = new Background(plate, manifest.background);

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const applyMotion = (): void => {
    background.reduced = motionQuery.matches;
    character.motionScale = motionQuery.matches ? CONFIG.REDUCED_MOTION_FACTOR : 1;
  };
  applyMotion();
  motionQuery.addEventListener('change', applyMotion);

  // Skin swap: keep the old skin until the new one is decoded; on failure fall back to default.
  const layout = computeLayout(manifest.canvas);
  let activeSkin: SkinId = 'default';
  let swapToken = 0;
  const video = document.createElement('video');
  video.className = 'camera-feed';
  video.setAttribute('aria-label', 'Your camera');
  app.appendChild(video);
  const debug = createDebugOverlay(app, stage.canvas);
  const recorder = new Recorder(stage.canvas);
  let pipOn = false;
  const toggleRecord = async (): Promise<void> => {
    if (recorder.recording) {
      recorder.stop();
      return;
    }
    try {
      const { audio } = await recorder.start(
        (left) => controls.setRecording(true, left),
        (clip) => {
          controls.setRecording(false);
          controls.offerDownload(clip.blob, clip.filename);
          controls.notify(clip.hasAudio ? 'Clip ready.' : 'Clip ready (no microphone, so no sound).');
        },
      );
      controls.notify(audio ? '' : 'Microphone blocked: recording without sound.');
    } catch (err) {
      console.warn(err);
      controls.setRecording(false);
      controls.notify('Recording is not available right now.');
    }
  };
  const controls = createControlBar(app, manifest, {
    onSkin: (id) => void selectSkin(id),
    onRecordToggle: () => void toggleRecord(),
    onPipToggle: () => {
      pipOn = !pipOn;
      video.classList.toggle('pip', pipOn);
      controls.setPip(pipOn);
    },
    onDebugToggle: () => debug.toggle(),
  });
  controls.setSkin(activeSkin);
  if (!Recorder.isSupported()) {
    controls.setRecordAvailable(false);
    controls.notify('This browser cannot record clips. Try Chrome, Edge or Firefox.');
  }
  const selectSkin = async (id: SkinId): Promise<void> => {
    if (id === activeSkin) return;
    const token = ++swapToken;
    let target = id;
    let next;
    try {
      next = await assets.loadSkin(id);
    } catch (err) {
      console.warn(`Skin "${id}" failed to load, falling back to default`, err);
      target = 'default';
      next = await assets.loadSkin('default');
    }
    if (token !== swapToken || target === activeSkin) {
      controls.setSkin(activeSkin);
      return;
    }
    character.setSkin(next);
    activeSkin = target;
    controls.setSkin(target);
    background.poof(layout.centreX, layout.floorLineY - (manifest.canvas.floorY * layout.scale) / 2, performance.now());
  };
  // Decode the other skins in the idle moment so swaps are instant.
  for (const id of ['vampire', 'ghost'] as const) assets.loadSkin(id).catch(() => undefined);

  const eyes = new EyeTracker();
  const visemes = new VisemeTracker();
  let tracking = false;

  const render = (now: number): void => {
    if (!tracking) character.setFace(eyes.update(null, now), 'M', false);
    const { ctx } = stage;
    background.draw(ctx, now);
    character.draw(ctx, now);
    background.drawPoof(ctx, now);
    requestAnimationFrame(render);
  };
  requestAnimationFrame(render);

  const start = createStartScreen(app);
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
          visemes.update(face ? face.blendshapes : null, now, features.faceCovered),
          face !== null,
        );
        debug.update({
          result,
          scores,
          pose,
          ear: eyes.ear,
          viseme: visemes.current,
          aspect,
          delegate: tracker.delegate,
        });
      });
      tracking = true;
      controls.show();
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
