import './ui/styles.css';
import { loadManifest, type EyeState, type SkinId, type Viseme } from './assets/manifest';
import { EyeTracker } from './face/eyes';
import { VisemeTracker } from './face/visemes';
import { createScores, scorePoses } from './pose/classifier';
import { Hysteresis } from './pose/hysteresis';
import { AssetStore, type FaceAssets, type SkinAssets } from './render/asset-store';
import { Background } from './render/background';
import { Character } from './render/character';
import { RigRenderer } from './render/rig';
import { RigSolver } from './rig/solver';
import { mouthShape, eyeStatesFromBlendshapes } from './rig/face';
import { ema } from './util/math';
import { createStage } from './render/stage';
import { FeatureExtractor } from './tracking/features';
import { CONFIG } from './config';
import { Tracker } from './tracking/tracker';
import type { TrackingResult } from './tracking/types';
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

  // Rig mode is the default. If WebGL or the rig assets are unavailable, fall back to the legacy pose mode.
  let rig: RigRenderer | null = null;
  if (CONFIG.RIG_MODE) {
    try {
      const rigManifest = await assets.loadRigManifest();
      rig = new RigRenderer(manifest, rigManifest);
      rig.prepareSkin('default', await assets.loadRigSkin('default'));
      rig.setSkin('default', skin);
    } catch (err) {
      console.warn('Rig mode unavailable, using the legacy pose mode', err);
      rig?.dispose();
      rig = null;
    }
  }

  /** The rig draws only while it exists and its WebGL context is alive. Otherwise the legacy character draws. */
  const rigActive = (): boolean => rig !== null && !rig.lost;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const applyMotion = (): void => {
    background.reduced = motionQuery.matches;
    character.motionScale = motionQuery.matches ? CONFIG.REDUCED_MOTION_FACTOR : 1;
    if (rig) rig.motionScale = character.motionScale;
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
    // Rig mode needs only the face patches; the legacy character needs the full skin.
    const r = rigActive() ? rig : null;
    const load = (sid: SkinId): Promise<FaceAssets> => (r ? assets.loadFace(sid) : assets.loadSkin(sid));
    let next: FaceAssets;
    try {
      next = await load(id);
    } catch (err) {
      console.warn(`Skin "${id}" failed to load, falling back to default`, err);
      target = 'default';
      next = await load('default');
    }
    if (token !== swapToken || target === activeSkin) {
      controls.setSkin(activeSkin);
      return;
    }
    if (r) {
      try {
        r.prepareSkin(target, await assets.loadRigSkin(target));
        if (token !== swapToken) {
          controls.setSkin(activeSkin);
          return;
        }
        r.setSkin(target, next);
      } catch (err) {
        console.warn(`Rig skin "${target}" failed to load, keeping the current skin`, err);
        controls.setSkin(activeSkin);
        return;
      }
    } else {
      character.setSkin(next as SkinAssets);
    }
    activeSkin = target;
    controls.setSkin(target);
    background.poof(layout.centreX, layout.floorLineY - (manifest.canvas.floorY * layout.scale) / 2, performance.now());
  };
  // Decode the other skins in the idle moment so swaps are instant.
  for (const id of ['vampire', 'ghost'] as const) {
    if (rig) {
      assets.loadFace(id).catch(() => undefined);
      assets.loadRigSkin(id).catch(() => undefined);
    } else {
      assets.loadSkin(id).catch(() => undefined);
    }
  }

  const eyes = new EyeTracker();
  const visemes = new VisemeTracker();
  let tracking = false;

  const solver = new RigSolver();
  const blink = { left: 'open' as EyeState, right: 'open' as EyeState };
  const mouth = { patch: 'smile' as Viseme, scaleY: 1 };
  let jaw = 0;
  let aspect = 4 / 3;
  let latest: TrackingResult | null = null;

  /** Rig mode: pose landmarks drive the bones, blendshapes drive the face every frame. */
  const driveRig = (r: RigRenderer, now: number): void => {
    const result = tracking ? latest : null;
    const pose = solver.update(result && result.hasPose ? result.pose : null, aspect, now);
    const face = result && result.hasFace ? result.face : null;
    const autoEye = eyes.update(face, now, aspect);
    if (face && eyeStatesFromBlendshapes(face.blendshapes, blink)) {
      r.face.eyeLeft = blink.left;
      r.face.eyeRight = blink.right;
    } else {
      r.face.eyeLeft = r.face.eyeRight = autoEye;
    }
    if (face) {
      const bs = face.blendshapes;
      jaw = ema(jaw, bs.get('jawOpen') ?? 0, CONFIG.RIG_JAW_EMA);
      const smile = ((bs.get('mouthSmileLeft') ?? 0) + (bs.get('mouthSmileRight') ?? 0)) / 2;
      mouthShape(jaw, bs.get('mouthFunnel') ?? 0, smile, mouth);
    } else {
      jaw = 0;
      mouth.patch = 'smile';
      mouth.scaleY = 1;
    }
    r.face.mouth = mouth.patch;
    r.face.mouthScaleY = mouth.scaleY;
    r.draw(stage.ctx, pose, now);
  };

  // On context loss the legacy character takes over, so give it the full skin that is on screen. On restore
  // the rig may be showing an older skin than the one chosen meanwhile, so select the current one again.
  if (rig) {
    const r = rig;
    r.onContextChange = () => {
      if (r.lost) {
        const id = activeSkin;
        assets.loadSkin(id).then((full) => character.setSkin(full), () => undefined);
      } else {
        const id = activeSkin;
        Promise.all([assets.loadRigSkin(id), assets.loadFace(id)])
          .then(([bitmaps, face]) => {
            r.prepareSkin(id, bitmaps);
            r.setSkin(id, face);
          })
          .catch((err: unknown) => console.warn('Could not reselect the rig skin after a context restore', err));
      }
    };
  }

  const render = (now: number): void => {
    if (!rigActive() && !tracking) character.setFace(eyes.update(null, now), 'M', false);
    const { ctx } = stage;
    background.draw(ctx, now);
    if (rig && rigActive()) driveRig(rig, now);
    else character.draw(ctx, now);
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
        aspect = video.videoWidth > 0 ? video.videoWidth / video.videoHeight : 4 / 3;
        latest = result;
        if (rig && rigActive()) {
          debug.update({ result, scores, pose: 'idle', ear: eyes.ear, viseme: mouth.patch, aspect, delegate: tracker.delegate });
          return;
        }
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
