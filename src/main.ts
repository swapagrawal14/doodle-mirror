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
import { DOCK_DEFAULT_PX, coverRect, reservedDockHeight } from './ui/layout';
import { inkWidthCanvasPx, outputSize } from './render/lens-math';
import { FaceInk } from './lens/face-ink';
import { drawFaceInk } from './render/face-ink-draw';
import { persistIntensity, presetFor, resolveIntensity } from './lens/intensity';
import { createLookControl } from './ui/look-control';
import { stepFade } from './util/fade';
import { nextFrame, yieldToRender } from './util/yield';
import { ResGovernor } from './render/res-governor';
import { LensRenderer } from './render/lens';
import { Costumes } from './render/costumes';
import { Head3D } from './render/head-3d';
import { anyHead3dVisible, isHead3d } from './lens/head-3d-math';
import { AccessoryTracker, needsBodyAnchors, type AccessoryKind, type ItemState } from './lens/accessories';
import { FACE_OVAL } from './lens/face-regions';
import { createCranium, createSteps, craniumEllipse, planDraw, type PlanOut, type Region } from './lens/occlusion';
import { EXTRA_COSTUMES, costumePaint, extraItemIds, isExtraCostume, itemsForSkin, puppetSkinFor, type CostumeId } from './lens/costumes';
import { createCostumeToggle } from './ui/costume-controls';
import { Segmenter } from './tracking/segmenter';
import { BodyClipState, aboveNeckQuad, clipWeight, isClipKind } from './lens/body-clip';
import { addLensSliders } from './ui/lens-sliders';
import { FeatureExtractor } from './tracking/features';
import { CONFIG } from './config';
import { DetectGate, createNeeds, formatModels, trackerNeeds, type TrackerNeeds } from './tracking/schedule';
import { Tracker } from './tracking/tracker';
import type { TrackingResult } from './tracking/types';
import { CameraFailure, listCameraIds, onVideoFrames, startCamera, startVideoFile } from './ui/camera';
import { createControlBar } from './ui/controls';
import { createDebugOverlay } from './ui/debug';
import { createFpsBadge } from './ui/fps-badge';
import { lutId } from './lens/color-lut';
import { createAirControls } from './ui/air-controls';
import { createFxToggle } from './ui/fx-controls';
import { FxSprites } from './render/fx';
import { Triggers } from './triggers/triggers';
import { ParticlePool, particleCap } from './triggers/particles';
import { emitBats, emitPuff, emitSparkles } from './triggers/emitters';
import { BounceSpring, bounceShift, bounces } from './triggers/bounce';
import { nextCostume } from './triggers/wave';
import { createPaintControls } from './ui/paint-controls';
import { paintPasses } from './lens/paint-blend';
import { UV_DEBUG_LABELS, parseUvDebug, uvGridLines, uvToPixel } from './lens/uv-debug';
import { CANONICAL_UV } from './lens/face-mesh-data';
import { DEFAULT_PAINT, clampOpacity, paintFile, parsePaintParam, type PaintId } from './lens/paint';
import { AirPen } from './air/pen';
import { drawAirDoodle } from './render/air-doodle';
import { flagFromSearch, persistFlag, resolveFlag } from './util/flags';
import { runwayFrame, runwayOrder } from './runway/timeline';
import { createRunwayToggle, createTitleCard } from './ui/runway-controls';
import { resolveSrcParam } from './video/source';
import { markOnboardingDone, shouldShowOnboarding } from './onboarding/state';
import { createOnboarding } from './ui/onboarding';
import { createBoothControls } from './ui/booth-controls';
import { IDLE, cancel as boothCancel, countdownValue, isBusy, shotTaken, startSession, tick as boothTick, type BoothMode, type BoothOptions, type BoothState } from './booth/session';
import { frameLayout, stripLayout } from './booth/layout';
import { boothFilename } from './booth/filename';
import { isShareAbort, shareMethod } from './booth/share';
import { canvasToPng, composeBooth } from './render/booth-frame';
import { VoiceEngine } from './audio/voice-engine';
import { voiceFromSearch } from './audio/presets';
import { createVoiceControls } from './ui/voice-controls';
import { Recorder, pickRecordSource, type AppMode } from './record/recorder';
import { computeLayout } from './render/layout';
import { createStartScreen } from './ui/start-screen';
import { LowPower } from './tracking/low-power';
import { LowPowerWatch } from './tracking/low-power-watch';
import { FpsMeter } from './tracking/fps-meter';
import { createToast } from './ui/toast';
import { cardOpacity, motionPolicy } from './util/motion';
import { cameraMessage, canRetry } from './camera/errors';
import { canSwitchCamera, shouldMirror, toggleFacing, type Facing } from './camera/facing';
import { createCameraSwitch, createLowPowerControls } from './ui/polish-controls';
import { registerServiceWorker } from './pwa/register';

const MANIFEST_URL = `${import.meta.env.BASE_URL}assets/manifest.json`;

async function boot(): Promise<void> {
  registerServiceWorker();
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

  // Doodle Lens is the default mode. If WebGL2 or the costume art is unavailable, the puppet rig takes over.
  let lens: LensRenderer | null = null;
  let costumes: Costumes | null = null;
  let mode: AppMode = 'puppet';
  if (CONFIG.LENS_MODE) {
    try {
      lens = new LensRenderer();
      costumes = await Costumes.load();
      await lens.loadBackground().catch((err: unknown) => console.warn('Lens background failed to load', err));
      mode = 'lens';
    } catch (err) {
      console.warn('Doodle Lens unavailable, using the puppet mode', err);
      lens?.dispose();
      lens = null;
      costumes = null;
    }
  }
  const lensOut = document.createElement('canvas');
  lensOut.className = 'stage lens-stage';
  lensOut.setAttribute('role', 'img');
  lensOut.setAttribute('aria-label', 'Your doodle twin');
  lensOut.style.display = 'none';
  stage.canvas.after(lensOut);
  const lensCtx = lensOut.getContext('2d', { alpha: false });
  if (!lensCtx) throw new Error('Canvas 2D is not available in this browser');
  const accessories = new AccessoryTracker();
  let segmenter: Segmenter | null = null;
  /** Time between the last two animation frames while the lens draws, 0 otherwise. Feeds the segmentation governor. */
  let renderMs = 0;
  let lastRafMs = 0;
  /** Collar pass: the person layer is kept here so the face can be redrawn over the collar. */
  // Head occlusion: a copy of the picture before the accessories, put back over the pieces that sit behind the head.
  const cranium = createCranium();
  const occLayer = document.createElement('canvas');
  const occCtx = occLayer.getContext('2d');
  if (!occCtx) throw new Error('Canvas 2D is not available in this browser');
  const occKinds: AccessoryKind[] = [];
  // 3D head pass (WebGL2 depth test against the face mesh). Null when WebGL2 setup fails: the Canvas2D occluder below stays.
  // ?head3d=0 forces the 2D occluder (URL only, never stored), to isolate a problem in the unverified 3D pass.
  let head3d: Head3D | null = null;
  if (resolveFlag('head3d', window.location.search, null, true)) {
    try {
      head3d = new Head3D();
      const h3 = head3d;
      // Free the extra GL context on page teardown (not when the page goes into the back/forward cache).
      window.addEventListener('pagehide', (e) => {
        if (!e.persisted) h3.dispose();
      });
    } catch (err) {
      console.warn('3D head pass unavailable, using the 2D occluder', err);
    }
  }
  let head3dBounce = false;
  const head3dShifted = (k: AccessoryKind): boolean => head3dBounce && bounces(k);
  const head3dSprite = (id: string) => costumes?.spriteOf(id);
  const drawPiece = (c: Costumes, s: ItemState, region: Region, bouncing: boolean): void => {
    if (bouncing && bounces(s.kind)) {
      // Offset for this draw only: the smoothed placement is left alone.
      s.place.x += shift.x;
      s.place.y += shift.y;
      c.drawRegion(lensCtx, s, region);
      s.place.x -= shift.x;
      s.place.y -= shift.y;
    } else c.drawRegion(lensCtx, s, region);
  };
  const occPlan: PlanOut = { steps: [], count: 0 };
  const personLayer = document.createElement('canvas');
  const personCtx = personLayer.getContext('2d');
  if (!personCtx) throw new Error('Canvas 2D is not available in this browser');
  /** Body costumes clipped by the person mask are drawn here first, then masked with the person layer. */
  const itemLayer = document.createElement('canvas');
  const itemCtx = itemLayer.getContext('2d');
  if (!itemCtx) throw new Error('Canvas 2D is not available in this browser');
  const bodyClip = new BodyClipState(64);
  const neckQuad = new Float64Array(8);
  /** Low power: the last face paint frame, redrawn on the frames where the paint is skipped. */
  const paintCache = document.createElement('canvas');
  const paintCacheCtx = paintCache.getContext('2d');
  let paintCacheValid = false;
  /** The lens draws while it exists, its context is alive and the camera has produced a frame. */
  const lensActive = (): boolean => mode === 'lens' && lens !== null && !lens.lost;
  /** Height reserved for the bottom dock: measured once shown (capped at 22% of the viewport), a default until then. */
  const dockPx = (): number => {
    const measured = controls.element.hidden ? DOCK_DEFAULT_PX : controls.element.offsetHeight || DOCK_DEFAULT_PX;
    return reservedDockHeight(measured, window.innerHeight);
  };
  const fitLens = (): void => {
    app.style.setProperty('--dock-h', `${dockPx()}px`);
    // Full bleed: the canvas fills the viewport (CSS object-fit: cover crops the overflow), the dock floats over it.
    lensOut.style.width = '100%';
    lensOut.style.height = '100%';
  };
  /** Keeps the lens canvas at css size * min(dpr, 2) * resolution scale. Numeric keys only, so a steady frame allocates nothing. */
  const resGovernor = new ResGovernor();
  let sizeKeyW = 0;
  let sizeKeyH = 0;
  let sizeKeyDpr = 0;
  let sizeKeyScale = 0;
  let sizeKeyMax = 0;
  const applyLensSize = (l: LensRenderer): void => {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!(vw > 0) || !(vh > 0)) return;
    const cover = coverRect(vw, vh, window.innerWidth, window.innerHeight);
    const css = { w: Math.round(cover.w), h: Math.round(cover.h) };
    const dpr = window.devicePixelRatio || 1;
    const scale = resGovernor.scale;
    const maxSide = resGovernor.maxSide;
    if (css.w === sizeKeyW && css.h === sizeKeyH && dpr === sizeKeyDpr && scale === sizeKeyScale && maxSide === sizeKeyMax) return;
    sizeKeyW = css.w;
    sizeKeyH = css.h;
    sizeKeyDpr = dpr;
    sizeKeyScale = scale;
    sizeKeyMax = maxSide;
    const size = outputSize(vw, vh, css.w, css.h, dpr, scale, maxSide);
    l.pxScale = size.pxScale;
    l.setOutputSize(size.w, size.h);
  };
  window.addEventListener('resize', fitLens);

  /** The rig draws only while it exists and its WebGL context is alive. Otherwise the legacy character draws. */
  const rigActive = (): boolean => rig !== null && !rig.lost;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let policy = motionPolicy(motionQuery.matches);
  const applyMotion = (): void => {
    policy = motionPolicy(motionQuery.matches);
    background.reduced = motionQuery.matches;
    character.motionScale = motionQuery.matches ? CONFIG.REDUCED_MOTION_FACTOR : 1;
    if (rig) rig.motionScale = character.motionScale;
  };
  applyMotion();
  motionQuery.addEventListener('change', applyMotion);

  // Skin swap: keep the old skin until the new one is decoded; on failure fall back to default.
  const layout = computeLayout(manifest.canvas);
  /** The costume chosen in the UI. In lens mode it picks the accessory set. */
  let activeSkin: CostumeId = 'default';
  /** Current Look, for the debug badge. */
  let lookId: string = CONFIG.LENS_DEFAULT_LOOK;
  /** Models scheduled this frame, for the debug badge. */
  let modelsNow = '';
  /** The skin currently loaded into the puppet rig or legacy character. */
  let puppetSkin: SkinId = 'default';
  let swapToken = 0;
  const applyAccessories = (): void => {
    if (costumes) accessories.setItems(itemsForSkin(costumes.manifest, activeSkin));
    lens?.setCostume(activeSkin, performance.now());
  };
  applyAccessories();
  const video = document.createElement('video');
  video.className = 'camera-feed';
  video.setAttribute('aria-label', 'Your camera');
  app.appendChild(video);
  const debug = createDebugOverlay(app, stage.canvas);
  const fpsBadge = createFpsBadge(app, flagFromSearch(window.location.search, 'debug') === true);
  const recorder = new Recorder(stage.canvas);
  let pipOn = false;
  const toggleRecord = async (): Promise<void> => {
    if (recorder.recording) {
      recorder.stop();
      return;
    }
    try {
      // Record what is on screen: after a lens context loss the puppet is drawn even though the mode is still lens.
      recorder.canvas = pickRecordSource(shownLens ? 'lens' : 'puppet', lensOut, stage.canvas);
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
      controls.notify('Recording is not available right now.', true);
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
    onPuppetToggle: () => setMode(mode === 'lens' ? 'puppet' : 'lens'),
  });
  // Chips appearing or wrapping change the dock height: refit so the canvas never sits under it.
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => fitLens()).observe(controls.element);
  if (lens) {
    addLensSliders(debug, lens.params);
    const l = lens;
    l.onContextChange = () => {
      lastVideoTime = -1; // after a restore the next video frame must run the smoothing and ink passes again
      paintCacheValid = false;
      if (l.failed) {
        // The rebuild threw: the lens will not come back this session, so make the puppet the real mode.
        mode = 'puppet';
        controls.setPuppet(true, false);
        controls.notify('Doodle Lens stopped after a graphics reset. Reload the page to get it back. Showing the puppet.', true);
      } else if (l.lost) {
        controls.setPuppet(true);
        controls.notify('Doodle Lens paused: the graphics context was lost. Showing the puppet until it returns.', true);
      } else {
        controls.setPuppet(mode === 'puppet');
        controls.notify('');
      }
      // A recording of the lens canvas would freeze, so end it and keep what was captured.
      if (recorder.recording && l.lost) recorder.stop();
    };
  }
  controls.setPuppet(mode === 'puppet', lens !== null);
  // Look strength (low, medium, strong): ?look= wins, then the stored choice, default clean.
  const lookStorage = ((): Storage | null => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  if (lens) {
    const l = lens;
    const applyLook = (id: ReturnType<typeof resolveIntensity>): void => {
      Object.assign(l.params, presetFor(id));
      lookId = id;
    };
    const initialLook = resolveIntensity(window.location.search, lookStorage);
    applyLook(initialLook);
    createLookControl(
      controls.sheet,
      (id) => {
        applyLook(id);
        persistIntensity(id, lookStorage);
      },
      initialLook,
    );
  }
  const faceInk = new FaceInk();
  let faceInkAlpha = 0;
  let faceInkMs = 0;
  // Air Doodle: off unless ?air=1 or the stored toggle says so. It draws on the lens canvas only.
  const airPen = new AirPen();
  const airStorage = ((): Storage | null => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  let airOn = lens !== null && resolveFlag('air', window.location.search, airStorage, false);
  if (lens) {
    createAirControls(
      controls.sheet,
      {
        onToggle: (on) => {
          airOn = on;
          persistFlag('air', on, airStorage);
          if (!on) airPen.reset();
        },
        onColor: (hex) => (airPen.color = hex),
        onBrush: (brush) => (airPen.brush = brush),
        onKeep: (keep) => (airPen.keep = keep),
      },
      airOn,
    );
  }
  /** The UV grid texture for ?uvdebug=1: lines every 0.1 in u and v, with the key landmark ids written at their UV. */
  const makeUvGridTexture = (): HTMLCanvasElement => {
    const size = 512;
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const g = cv.getContext('2d');
    if (!g) return cv;
    g.fillStyle = 'rgba(255,255,255,0.15)';
    g.fillRect(0, 0, size, size);
    g.lineWidth = 2;
    for (const t of uvGridLines()) {
      const major = Math.abs(t - 0.5) < 1e-6;
      g.strokeStyle = major ? '#ff2d55' : '#101010';
      const [px] = uvToPixel(t, t, size);
      g.beginPath();
      g.moveTo(px, 0);
      g.lineTo(px, size);
      g.moveTo(0, px);
      g.lineTo(size, px);
      g.stroke();
    }
    g.font = 'bold 20px sans-serif';
    g.fillStyle = '#0a3cff';
    for (const id of UV_DEBUG_LABELS) {
      const [x, y] = uvToPixel(CANONICAL_UV[id * 2], CANONICAL_UV[id * 2 + 1], size);
      g.fillRect(x - 3, y - 3, 6, 6);
      g.fillText(String(id), Math.min(x + 5, size - 40), y - 5);
    }
    return cv;
  };
  // Face paint: off unless ?paint=1, ?paint=<id> or the stored toggle says so. The texture loads on first use.
  const paintParam = parsePaintParam(window.location.search);
  // ?uvdebug=1 overrides the paint with a UV grid drawn through the same mesh path. Never stored.
  const uvDebug = lens !== null && parseUvDebug(window.location.search);
  let paintOn = lens !== null && (uvDebug || paintParam !== null || resolveFlag('paint', window.location.search, airStorage, false));
  let paintId: PaintId = paintParam ?? DEFAULT_PAINT;
  let paintOpacity: number = CONFIG.PAINT_OPACITY;
  let paintLoaded: PaintId | null = null;
  let paintLoading = false;
  /** Draws the face paint layer with multiply or soft light plus a weaker plain pass, so the skin shows through. */
  const drawPaintLayer = (ctx: CanvasRenderingContext2D, src: CanvasImageSource): void => {
    const passes = uvDebug ? [{ op: 'source-over' as const, alpha: 1 }] : paintPasses(paintOpacity, CONFIG.PAINT_BLEND, CONFIG.PAINT_SOLID_SHARE);
    for (const pass of passes) {
      ctx.globalCompositeOperation = pass.op;
      ctx.globalAlpha = pass.alpha;
      ctx.drawImage(src, 0, 0);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  };
  const ensurePaint = (): void => {
    if (uvDebug && lens) {
      if (paintLoaded === null) {
        lens.setPaint(makeUvGridTexture());
        paintLoaded = paintId;
      }
      return;
    }
    if (!lens || paintLoading || paintLoaded === paintId) return;
    const want = paintId;
    paintLoading = true;
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}assets/${paintFile(want)}`;
    img
      .decode()
      .then(() => {
        lens?.setPaint(img);
        paintLoaded = want;
      })
      .catch((err: unknown) => console.warn('Face paint failed to load', err))
      .finally(() => {
        paintLoading = false;
        // A pick made while this load ran needs its own load.
        if (paintOn && paintId !== want) ensurePaint();
      });
  };
  const paintCtl = lens && !uvDebug
    ? createPaintControls(
      controls.sheet,
      {
        onToggle: (on) => {
          paintOn = on;
          persistFlag('paint', on, airStorage);
          if (on) ensurePaint();
        },
        onPaint: (id) => {
          paintId = id;
          ensurePaint();
        },
        onOpacity: (v) => (paintOpacity = clampOpacity(v, paintOpacity)),
      },
      { on: paintOn, paint: paintId, opacity: paintOpacity },
      )
    : null;
  if (lens && paintOn) ensurePaint();
  // More costumes: off unless ?costumes=1 or the stored toggle says so. Their sprites load when first switched on.
  let extrasOn = lens !== null && costumes !== null && resolveFlag('costumes', window.location.search, airStorage, false);
  if (lens && costumes) {
    const cs = costumes;
    const extraChips = controls.addCostumes(EXTRA_COSTUMES);
    const applyExtras = (): void => {
      extraChips.setVisible(extrasOn);
      if (extrasOn) cs.loadItems(extraItemIds(cs.manifest)).catch((err: unknown) => console.warn('Extra costumes failed to load', err));
    };
    createCostumeToggle(
      controls.sheet,
      (on) => {
        extrasOn = on;
        persistFlag('costumes', on, airStorage);
        applyExtras();
        if (!on && isExtraCostume(activeSkin)) void selectSkin('default');
      },
      extrasOn,
    );
    applyExtras();
  }
  // Spooky fx: off unless ?fx=1 or the stored toggle says so. The sprites load when first switched on.
  let fxOn = lens !== null && resolveFlag('fx', window.location.search, airStorage, false);
  let fxSprites: FxSprites | null = null;
  let fxLoading = false;
  const triggers = new Triggers();
  const pool = new ParticlePool();
  const bounce = new BounceSpring();
  const shift = { x: 0, y: 0 };
  let lastFxMs = 0;
  const ensureFx = (): void => {
    if (fxSprites || fxLoading) return;
    fxLoading = true;
    FxSprites.load()
      .then((f) => (fxSprites = f))
      .catch((err: unknown) => console.warn('Spooky fx sprites failed to load', err))
      .finally(() => (fxLoading = false));
  };
  if (lens) {
    createFxToggle(
      controls.sheet,
      (on) => {
        fxOn = on;
        persistFlag('fx', on, airStorage);
        if (on) ensureFx();
        else {
          triggers.reset();
          pool.clear();
          bounce.reset();
        }
      },
      fxOn,
    );
    if (fxOn) ensureFx();
  }
  // Monster voice and sound fx: off unless ?voice=vampire|ghost|monster, ?sfx=1 or the stored toggles. The AudioContext
  // is only created inside a click or key handler, so the browser autoplay rules are met.
  const voiceEngine = new VoiceEngine();
  const voiceParam = voiceFromSearch(window.location.search);
  voiceEngine.voice = voiceParam ?? 'off';
  voiceEngine.panelOn = voiceParam === 'off' ? false : voiceParam !== null || resolveFlag('voice', '', airStorage, false);
  voiceEngine.sfx = resolveFlag('sfx', window.location.search, airStorage, false);
  recorder.audioRouter = {
    wants: () => voiceEngine.wantsRecording(),
    attach: (mic) => voiceEngine.attachRecording(mic),
    detach: () => voiceEngine.detachRecording(),
  };
  createVoiceControls(
    controls.sheet,
    {
      onPanel: (on) => {
        voiceEngine.panelOn = on;
        persistFlag('voice', on, airStorage);
        voiceEngine.ensureContext();
        voiceEngine.update();
      },
      onVoice: (v) => {
        voiceEngine.voice = v;
        voiceEngine.ensureContext();
        voiceEngine.update();
      },
      onHeadphones: (on) => {
        voiceEngine.headphones = on;
        voiceEngine.update();
      },
      onSfx: (on) => {
        voiceEngine.sfx = on;
        persistFlag('sfx', on, airStorage);
        if (on) voiceEngine.ensureContext();
      },
    },
    { panelOn: voiceEngine.panelOn, voice: voiceEngine.voice, sfx: voiceEngine.sfx },
  );
  // ?sfx=1 on load: make the context on the first gesture so effects can play.
  if (voiceEngine.sfx) {
    const unlock = (): void => {
      voiceEngine.ensureContext();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }
  // Photo booth: off unless ?booth=1 or the stored toggle says so. Lens mode only. The countdown is a DOM overlay, so it is not in the photo.
  const boothOpts: BoothOptions = {
    countdownS: CONFIG.BOOTH_COUNTDOWN_S,
    burstCountdownS: CONFIG.BOOTH_BURST_COUNTDOWN_S,
    burstShots: CONFIG.BOOTH_BURST_SHOTS,
  };
  let boothOn = lens !== null && resolveFlag('booth', window.location.search, airStorage, false);
  let boothState: BoothState = IDLE;
  let boothShots: HTMLCanvasElement[] = [];
  let boothResult: { file: File; url: string } | null = null;
  const costumeLabel = (): string =>
    manifest.skins[activeSkin as SkinId]?.label ?? EXTRA_COSTUMES.find((c) => c.id === activeSkin)?.label ?? 'Doodle';
  const booth = lens
    ? createBoothControls(
        controls.sheet,
        app,
        {
          onToggle: (on) => {
            boothOn = on;
            persistFlag('booth', on, airStorage);
            if (!on) endBooth();
          },
          onShutter: (mode) => startBooth(mode),
          onCancel: () => {
            endBooth();
            controls.notify('Photo cancelled.');
          },
          onSave: () => {
            if (!boothResult) return;
            const a = document.createElement('a');
            a.href = boothResult.url;
            a.download = boothResult.file.name;
            a.click();
          },
          onShare: () => {
            const r = boothResult;
            if (!r) return;
            navigator
              .share({ files: [r.file], title: CONFIG.BOOTH_CAPTION })
              .catch((err: unknown) => {
                if (!isShareAbort(err)) controls.notify('Sharing failed. Use Save photo instead.', true);
              });
          },
        },
        boothOn,
      )
    : null;
  function endBooth(): void {
    boothState = boothCancel();
    boothShots = [];
    booth?.setCountdown(0);
    booth?.setBusy(false);
  }
  function startBooth(mode: BoothMode): void {
    if (!lensActive() || !tracking || isBusy(boothState)) return;
    if (recorder.recording) {
      controls.notify('Stop recording before taking a photo.');
      return;
    }
    if (boothResult) URL.revokeObjectURL(boothResult.url);
    boothResult = null;
    booth?.hideResult();
    boothShots = [];
    boothState = startSession(mode, performance.now(), boothOpts);
    booth?.setBusy(true);
    controls.notify('');
  }
  /** Runs after drawLens in the same task, so lensOut holds the finished frame (strokes and fx included). */
  const stepBooth = (now: number): void => {
    if (!isBusy(boothState)) return;
    boothState = boothTick(boothState, now);
    booth?.setCountdown(countdownValue(boothState, now));
    if (boothState.phase !== 'capture') return;
    const snap = document.createElement('canvas');
    snap.width = lensOut.width;
    snap.height = lensOut.height;
    snap.getContext('2d')?.drawImage(lensOut, 0, 0);
    boothShots.push(snap);
    const mode = boothState.mode;
    const step = shotTaken(boothState, now, boothOpts);
    boothState = step.state;
    if (!step.finished) return;
    const shots = boothShots;
    const name = costumeLabel();
    endBooth();
    const layout =
      mode === 'burst'
        ? stripLayout(snap.width, snap.height, shots.length, {
            photoWidth: CONFIG.BOOTH_STRIP_PHOTO_WIDTH,
            borderFraction: CONFIG.BOOTH_BORDER_FRACTION,
            gapFraction: CONFIG.BOOTH_STRIP_GAP_FRACTION,
            captionFraction: CONFIG.BOOTH_STRIP_CAPTION_FRACTION,
          })
        : frameLayout(snap.width, snap.height, { borderFraction: CONFIG.BOOTH_BORDER_FRACTION, captionFraction: CONFIG.BOOTH_CAPTION_FRACTION });
    canvasToPng(composeBooth(layout, shots, CONFIG.BOOTH_CAPTION, name))
      .then((blob) => {
        const file = new File([blob], boothFilename(mode === 'burst' ? 'strip' : 'photo', name, new Date()), { type: 'image/png' });
        boothResult = { file, url: URL.createObjectURL(file) };
        booth?.showResult({ canShare: shareMethod(navigator, file) === 'share', filename: file.name });
        controls.notify('Photo ready.');
      })
      .catch((err: unknown) => {
        console.warn(err);
        controls.notify('Could not make the photo.', true);
      });
  };
  /** Costumes the wave cycles through: the three core ones, plus the extras while they are on. */
  const waveOrder = (): CostumeId[] => ['default', 'vampire', 'ghost', ...(extrasOn ? EXTRA_COSTUMES.map((c) => c.id) : [])];
  const setMode = (next: AppMode): void => {
    if (next === mode || !lens) return;
    if (recorder.recording) {
      controls.notify('Stop recording before switching modes.');
      return;
    }
    mode = next;
    controls.setPuppet(mode === 'puppet');
    if (mode === 'puppet') {
      debug.setTarget(stage.canvas);
      // Bring the puppet to the costume chosen while in lens mode.
      const want = puppetSkinFor(activeSkin);
      if (puppetSkin !== want) {
        void selectPuppetSkin(want).then(() => {
          if (!isExtraCostume(activeSkin)) activeSkin = puppetSkin;
          controls.setSkin(activeSkin);
        });
      }
    } else {
      applyAccessories();
    }
  };
  controls.setSkin(activeSkin);
  if (!Recorder.isSupported()) {
    controls.setRecordAvailable(false);
    controls.notify('This browser cannot record clips. Try Chrome, Edge or Firefox.', true);
  }
  const selectSkin = async (id: CostumeId): Promise<void> => {
    if (lensActive()) {
      if (id === activeSkin) return;
      activeSkin = id;
      applyAccessories();
      controls.setSkin(id);
      // A costume with a paint selects it. The Face paint toggle still decides whether it shows.
      const cp = costumes ? costumePaint(costumes.manifest, id) : null;
      if (cp) {
        paintId = cp;
        paintCtl?.setPaint(cp);
        if (paintOn) ensurePaint();
      }
      // Fog poof over the middle of the lens frame, scaled from the 1080x1920 stage it was drawn for.
      const k = lensPoofScale();
      background.poof(lensOut.width / 2 / k, (lensOut.height * 0.5) / k, performance.now());
      voiceEngine.play('poof');
      return;
    }
    // Lens only costumes have no puppet art: the puppet shows the default skin for them.
    const previous = activeSkin;
    const swaps = puppetSkinFor(id) !== puppetSkin;
    await selectPuppetSkin(puppetSkinFor(id));
    activeSkin = isExtraCostume(id) ? id : puppetSkin;
    controls.setSkin(activeSkin);
    if (!swaps && id !== previous) background.poof(layout.centreX, layout.floorLineY - (manifest.canvas.floorY * layout.scale) / 2, performance.now());
  };
  const lensPoofScale = (): number => Math.max(0.2, (lensOut.height / CONFIG.STAGE_H) * 1.6);
  const selectPuppetSkin = async (id: SkinId): Promise<void> => {
    if (id === puppetSkin) return;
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
    if (token !== swapToken || target === puppetSkin) {
      controls.setSkin(puppetSkin);
      return;
    }
    if (r) {
      try {
        r.prepareSkin(target, await assets.loadRigSkin(target));
        if (token !== swapToken) {
          controls.setSkin(puppetSkin);
          return;
        }
        r.setSkin(target, next);
      } catch (err) {
        console.warn(`Rig skin "${target}" failed to load, keeping the current skin`, err);
        controls.setSkin(puppetSkin);
        return;
      }
    } else {
      character.setSkin(next as SkinAssets);
    }
    puppetSkin = target;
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
        const id = puppetSkin;
        assets.loadSkin(id).then((full) => character.setSkin(full), () => undefined);
      } else {
        const id = puppetSkin;
        Promise.all([assets.loadRigSkin(id), assets.loadFace(id)])
          .then(([bitmaps, face]) => {
            r.prepareSkin(id, bitmaps);
            r.setSkin(id, face);
          })
          .catch((err: unknown) => console.warn('Could not reselect the rig skin after a context restore', err));
      }
    };
  }

  let shownLens: boolean | null = null;
  let lastVideoTime = -1;
  let lastDrawnTrack = -1;
  let lastFxTrack = -1;
  let trackVersion = 0;
  let lastInkTrack = -1;
  const showCanvas = (lensOn: boolean): void => {
    if (shownLens === lensOn) return;
    shownLens = lensOn;
    stage.canvas.style.display = lensOn ? 'none' : 'block';
    lensOut.style.display = lensOn ? 'block' : 'none';
    debug.setTarget(lensOn ? lensOut : stage.canvas);
  };

  /** Runs the trigger detectors on the newest tracking result, spawns and ages particles. Allocation free. */
  const stepFx = (now: number): void => {
    const dt = lastFxMs > 0 ? now - lastFxMs : 0;
    lastFxMs = now;
    if (lastFxTrack !== trackVersion) {
      lastFxTrack = trackVersion;
      const r = tracking ? latest : null;
      const face = r && r.hasFace ? r.face : null;
      const hand = r && r.handCount > 0 ? r.hands[0].landmarks : null;
      const e = triggers.update(face ? face.blendshapes : null, hand, aspect, now);
      pool.setCap(particleCap(segmenter ? segmenter.interval : 1));
      if (accessories.hasFace) {
        const m = accessories.faceMetrics;
        if (e.blink && policy.particles) {
          emitBats(pool, m, Math.random);
          voiceEngine.play('bats');
        }
        if (e.breath && policy.particles) emitPuff(pool, m, Math.random);
        if (e.smile && policy.particles) {
          emitSparkles(pool, m, Math.random);
          voiceEngine.play('sparkle');
        }
        if (e.brows && policy.shake) bounce.kick();
      }
      if (e.wave && lensActive()) void selectSkin(nextCostume(waveOrder(), activeSkin));
    }
    pool.update(dt);
    bounce.step(dt);
  };

  /** Lens frame: background, doodled person, collar, the face again, then the other accessories, all on `lensOut`. */
  const drawLens = (l: LensRenderer, c: Costumes, now: number): boolean => {
    if (video.readyState < 2 || video.videoWidth === 0) return false;
    if (video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      applyLensSize(l);
      l.passScale = segmenter && segmenter.interval === 2 ? CONFIG.LENS_SCALE_LOW : CONFIG.LENS_SCALE;
      l.bloom = !(lowPowerOn && lowPower.active);
      l.prepare(video);
    }
    const w = l.canvas.width;
    const h = l.canvas.height;
    if (lensOut.width !== w || lensOut.height !== h) {
      lensOut.width = w;
      lensOut.height = h;
      fitLens();
    }
    if (lastDrawnTrack !== trackVersion) {
      lastDrawnTrack = trackVersion;
      const r = tracking ? latest : null;
      const face = r && r.hasFace ? r.face : null;
      accessories.update(
        face ? face.landmarks : null,
        face ? (face.blendshapes.get('jawOpen') ?? 0) : 0,
        r && r.hasPose ? r.pose : null,
        w,
        h,
        now,
        face && face.hasMatrix ? face.matrix : null,
        activeTracker ? activeTracker.mirror : true,
      );
    }
    {
      const r = tracking ? latest : null;
      l.setFace(r && r.hasFace ? r.face.landmarks : null);
    }
    const fxReady = fxOn ? fxSprites : null;
    const fxLive = fxReady !== null;
    const fx = policy.particles ? fxReady : null; // reduced motion: no particles, the wave trigger still runs
    if (fxLive) stepFx(now);
    // The paper overlay is drawn into the WebGL canvas only when its size or look changed: do it before the layers.
    const paper = l.renderPaper();
    l.render('background', now);
    lensCtx.drawImage(l.canvas, 0, 0);
    // Bats fly out from behind the head: over the background, under the person.
    if (fx) fx.draw(lensCtx, pool, true);
    l.render('person', now);
    lensCtx.drawImage(l.canvas, 0, 0);
    // The collar sits over the body but under the face: draw it, then put the face oval of the person back on top.
    let collar = false;
    for (const s of accessories.states) if ((s.kind === 'collar' || s.kind === 'torso') && s.alpha > 0.01 && s.primed) collar = true;
    if (collar && accessories.hasFace) {
      if (personLayer.width !== w || personLayer.height !== h) {
        personLayer.width = w;
        personLayer.height = h;
      }
      personCtx.clearRect(0, 0, w, h);
      personCtx.drawImage(l.canvas, 0, 0);
      // Body items on the person (mask known and the item overlaps it) are clipped to the mask. Others draw as before.
      const hasMask = segmenter !== null && segmenter.width > 0 && lens !== null;
      const mask = hasMask && segmenter ? segmenter.mask : null;
      let clipped = false;
      const states = accessories.states;
      for (let i = 0; i < states.length; i++) {
        const s = states[i];
        if (s.kind !== 'collar' && s.kind !== 'torso') continue;
        let on = false;
        if (isClipKind(s.kind) && mask && segmenter) {
          const p = s.place;
          const bw = p.width * s.pop;
          const wgt = clipWeight(mask, segmenter.width, segmenter.height, l.mirror, p.x, p.y, bw, p.height > 0 ? p.height * s.pop : bw * 0.5, p.rotation, w, h);
          on = bodyClip.decide(i, mask, wgt);
        } else bodyClip.decide(i, null, 0);
        if (on) clipped = true;
        else c.draw(lensCtx, s);
      }
      if (clipped) {
        if (itemLayer.width !== w || itemLayer.height !== h) {
          itemLayer.width = w;
          itemLayer.height = h;
        }
        itemCtx.globalCompositeOperation = 'source-over';
        itemCtx.clearRect(0, 0, w, h);
        for (let i = 0; i < states.length; i++) {
          const s = states[i];
          if ((s.kind === 'collar' || s.kind === 'torso') && bodyClip.isOn(i)) c.draw(itemCtx, s);
        }
        itemCtx.globalCompositeOperation = 'destination-in';
        itemCtx.drawImage(personLayer, 0, 0);
        itemCtx.globalCompositeOperation = 'source-over';
        lensCtx.drawImage(itemLayer, 0, 0);
      }
      const m = accessories.faceMetrics;
      lensCtx.save();
      lensCtx.beginPath();
      if (clipped) {
        // Hair, ears and face above the neck line go back over the item.
        aboveNeckQuad(m.chinX, m.chinY, m.roll, w + h, neckQuad);
        lensCtx.moveTo(neckQuad[0], neckQuad[1]);
        lensCtx.lineTo(neckQuad[2], neckQuad[3]);
        lensCtx.lineTo(neckQuad[4], neckQuad[5]);
        lensCtx.lineTo(neckQuad[6], neckQuad[7]);
        lensCtx.closePath();
      } else {
        lensCtx.ellipse(m.ovalX, m.ovalY, m.faceWidth * CONFIG.COLLAR_FACE_CLIP_RX, m.ovalH * CONFIG.COLLAR_FACE_CLIP_RY, m.roll, 0, Math.PI * 2);
      }
      lensCtx.clip();
      lensCtx.drawImage(personLayer, 0, 0);
      lensCtx.restore();
    }
    // Face paint: over the doodle (and the collar's face redraw), under the other accessories.
    if (paintOn && paintLoaded !== null && tracking && latest?.hasFace) {
      const low = lowPowerOn && lowPower.active;
      if (low && !lowPower.paintNow()) {
        // Low power: this frame reuses the paint of the previous one.
        if (paintCacheValid) drawPaintLayer(lensCtx, paintCache);
      } else if ((uvDebug || paintOpacity > 0) && l.renderPaint(latest.face.landmarks, 1)) {
        drawPaintLayer(lensCtx, l.canvas);
        if (low && paintCacheCtx) {
          if (paintCache.width !== w || paintCache.height !== h) {
            paintCache.width = w;
            paintCache.height = h;
          }
          paintCacheCtx.clearRect(0, 0, w, h);
          paintCacheCtx.drawImage(l.canvas, 0, 0);
          paintCacheValid = true;
        }
      } else paintCacheValid = false;
    } else paintCacheValid = false;
    // Face landmark ink strokes: over the doodle and the face paint, under the accessories.
    {
      const r = tracking ? latest : null;
      const have = faceInk.update(
        r && r.hasFace ? r.face.landmarks : null,
        w,
        h,
        now,
        CONFIG.FACE_INK_WOBBLE_PX * l.pxScale,
        lastInkTrack !== trackVersion,
      );
      lastInkTrack = trackVersion;
      faceInkAlpha = stepFade(faceInkAlpha, have ? 1 : 0, faceInkMs > 0 ? now - faceInkMs : 0, CONFIG.FACE_INK_FADE_MS);
      faceInkMs = now;
      // The Clean look has no ink at all, on the face or anywhere else.
      if (l.params.clean < 0.5) drawFaceInk(lensCtx, faceInk, inkWidthCanvasPx(l.params.inkPx, l.pxScale), faceInkAlpha);
    }
    const bouncing = fxLive && policy.shake && bounce.active;
    if (bouncing) bounceShift(bounce.offset, accessories.faceMetrics.faceWidth, accessories.faceMetrics.roll, shift);
    head3dBounce = bouncing;
    const lms3d = tracking && latest?.hasFace ? latest.face.landmarks : null;
    // With no head item on screen the depth pass and the canvas copy are skipped; the other pieces are drawn as usual.
    const noHead3d = accessories.hasFace && !anyHead3dVisible(accessories.states);
    if (
      accessories.hasFace &&
      !(lowPowerOn && lowPower.active) &&
      head3d &&
      head3d.usable &&
      lms3d &&
      (noHead3d ||
        head3d.render(
        accessories.states,
        head3dSprite,
        lms3d,
        w,
        h,
        accessories.hasMatrix ? accessories.headMatrix : null,
        activeTracker ? activeTracker.mirror : true,
        shift.x,
        shift.y,
        head3dShifted,
      ))
    ) {
      // 3D head pieces were depth tested against the face mesh on their own canvas. Fangs and other pieces stay 2D.
      for (const s of accessories.states) {
        if (s.kind === 'collar' || s.kind === 'torso' || isHead3d(s.kind)) continue;
        drawPiece(c, s, 'all', bouncing);
      }
      if (!noHead3d) lensCtx.drawImage(head3d.canvas, 0, 0);
    } else if (accessories.hasFace && !(lowPowerOn && lowPower.active)) {
      // Head occlusion (2D fallback): back pieces, then the head (mesh outline of the picture so far), then front pieces.
      const sts = accessories.states;
      if (occKinds.length !== sts.length) {
        occKinds.length = sts.length;
        occPlan.steps = createSteps(sts.length);
      }
      for (let i = 0; i < sts.length; i++) occKinds[i] = sts[i].kind;
      planDraw(occKinds, accessories.faceMetrics.yaw, occPlan);
      if (occLayer.width !== w || occLayer.height !== h) {
        occLayer.width = w;
        occLayer.height = h;
      }
      occCtx.clearRect(0, 0, w, h);
      occCtx.drawImage(lensCtx.canvas, 0, 0);
      const lms = tracking && latest?.hasFace ? latest.face.landmarks : null;
      for (let i = 0; i < occPlan.count; i++) {
        const st = occPlan.steps[i];
        if (st.type === 'item') drawPiece(c, sts[st.index], st.region, bouncing);
        else if (lms) {
          lensCtx.save();
          lensCtx.beginPath();
          for (let j = 0; j < FACE_OVAL.length; j++) {
            const q = lms[FACE_OVAL[j]];
            if (j === 0) lensCtx.moveTo(q.x * w, q.y * h);
            else lensCtx.lineTo(q.x * w, q.y * h);
          }
          lensCtx.closePath();
          lensCtx.clip();
          lensCtx.drawImage(occLayer, 0, 0);
          lensCtx.restore();
          // The skull and hair behind the face oval hide the back band too (head proxy, see craniumEllipse).
          if (craniumEllipse(lms, w, h, cranium)) {
            lensCtx.save();
            lensCtx.beginPath();
            lensCtx.ellipse(cranium.cx, cranium.cy, cranium.rx, cranium.ry, cranium.rotation, 0, Math.PI * 2);
            lensCtx.clip();
            lensCtx.drawImage(occLayer, 0, 0);
            lensCtx.restore();
          }
        }
      }
    } else {
      for (const s of accessories.states) {
        if (s.kind === 'collar' || s.kind === 'torso') continue;
        drawPiece(c, s, 'all', bouncing);
      }
    }
    // Paper grain and vignette go over the whole drawn picture, accessories included. Sparkles, the poof and the air
    // doodle come after it, so the user's own drawing and the effects stay clean and bright.
    if (paper) lensCtx.drawImage(paper, 0, 0);
    if (fx) fx.draw(lensCtx, pool, false);
    const k = lensPoofScale();
    lensCtx.setTransform(k, 0, 0, k, 0, 0);
    background.drawPoof(lensCtx, now);
    lensCtx.setTransform(1, 0, 0, 1, 0, 0);
    if (airOn) {
      const r = tracking ? latest : null;
      const hand = r && r.handCount > 0 ? r.hands[0].landmarks : null;
      airPen.update(hand, w / h, now);
      drawAirDoodle(lensCtx, airPen, w, h, now);
    }
    return true;
  };

  const render = (now: number): void => {
    if (lens && costumes && lensActive() && tracking && drawLens(lens, costumes, now)) {
      // A gap longer than 250 ms is a hidden tab or a stall, not a load figure.
      renderMs = lastRafMs > 0 && now - lastRafMs < 250 ? now - lastRafMs : 0;
      lastRafMs = now;
      resGovernor.update(renderMs);
      if (fpsBadge) {
        fpsBadge.renderTick(now);
        fpsBadge.update(now, resGovernor.scale, lens.canvas.width, lens.canvas.height, activeTracker?.delegate ?? '-', accessories.faceMetrics.yaw, accessories.faceMetrics.pitch, {
          look: lookId,
          lut: lutId(activeSkin),
          models: modelsNow,
        });
      }
      if (lowPowerOn) {
        lowPowerControls?.setActive(lowPower.update(renderMs));
        if (segmenter) segmenter.forceHalf = lowPower.active;
      } else if (lowPowerAuto) {
        // Never on by itself at start: only after the frame rate stayed under 15 for 5 s in a row.
        lowPowerMeter.tick(now);
        if (lowPowerWatch.update(now, lowPowerMeter.fps)) {
          lowPowerOn = true;
          lowPowerControls?.setOn(true); // not stored: the next visit starts with low power off again
          lowPower.resetTiming();
          toast.show('Low power on: the frame rate stayed low. Turn it off in More.');
        }
      }
      if (boothOn) stepBooth(now);
      showCanvas(true);
      schedule();
      return;
    }
    lastRafMs = 0;
    renderMs = 0;
    if (isBusy(boothState)) endBooth();
    showCanvas(false);
    if (!rigActive() && !tracking) character.setFace(eyes.update(null, now), 'M', false);
    const { ctx } = stage;
    background.draw(ctx, now);
    if (rig && rigActive()) driveRig(rig, now);
    else character.draw(ctx, now);
    background.drawPoof(ctx, now);
    schedule();
  };
  // One pending frame at a time, and none while the tab is hidden (the visibilitychange handler resumes it).
  let rafPending = false;
  function schedule(): void {
    if (rafPending || document.hidden) return;
    rafPending = true;
    requestAnimationFrame((t) => {
      rafPending = false;
      render(t);
    });
  }
  schedule();

  // Runway mode: a 30 second auto show over every costume. Off unless ?runway=1 or the Runway button. Lens mode only.
  const runwayIds = runwayOrder();
  const titleCard = createTitleCard(app);
  let runwayStart = -1;
  let runwayLast = -1;
  let runwayRestore: CostumeId = 'default';
  let runwayToken = 0;
  const onRunwayInput = (e: Event): void => {
    // The Runway button handles its own press.
    if (e.target instanceof Element && e.target.closest('.runway-toggle')) return;
    stopRunway(true);
  };
  function stopRunway(restore: boolean): void {
    runwayToken++;
    const wasOn = runwayStart >= 0;
    runwayStart = -1;
    runwayLast = -1;
    window.removeEventListener('keydown', onRunwayInput);
    window.removeEventListener('pointerdown', onRunwayInput);
    titleCard.hide();
    runwayToggle?.setOn(false);
    if (wasOn && restore && lensActive()) void selectSkin(runwayRestore);
  }
  const runwayTick = (now: number): void => {
    if (runwayStart < 0) return;
    if (!lensActive()) {
      stopRunway(false);
      return;
    }
    const f = runwayFrame((now - runwayStart) / 1000, runwayIds);
    if (f.done) {
      stopRunway(true);
      return;
    }
    if (f.index !== runwayLast) {
      runwayLast = f.index;
      const id = f.id as CostumeId;
      if (id === activeSkin) {
        // Already wearing it (the first look): still do the poof.
        background.poof(lensOut.width / 2 / lensPoofScale(), (lensOut.height * 0.5) / lensPoofScale(), now);
        voiceEngine.play('poof');
      } else void selectSkin(id);
    }
    titleCard.update(f, cardOpacity(f.cardOpacity, policy));
    requestAnimationFrame(runwayTick);
  };
  const startRunway = (): void => {
    if (!lens || !costumes || !lensActive() || !tracking) {
      controls.notify('Runway needs Doodle Lens running. Start the mirror first.');
      runwayToggle?.setOn(false);
      return;
    }
    const token = ++runwayToken;
    runwayRestore = activeSkin;
    const cs = costumes;
    // The show visits the extra costumes even when the More costumes toggle is off, so load their sprites first.
    cs.loadItems(extraItemIds(cs.manifest))
      .catch((err: unknown) => console.warn('Extra costumes failed to load', err))
      .then(() => {
        if (token !== runwayToken) return;
        runwayStart = performance.now();
        window.addEventListener('keydown', onRunwayInput);
        window.addEventListener('pointerdown', onRunwayInput);
        requestAnimationFrame(runwayTick);
      });
  };
  const runwayToggle = lens ? createRunwayToggle(controls.sheet, (on) => (on ? startRunway() : stopRunway(true))) : null;

  // Low power: off unless ?lowpower=1 or the stored toggle says so. It extends the segmentation governor (see the spec).
  let lowPowerOn = lens !== null && resolveFlag('lowpower', window.location.search, airStorage, false);
  const lowPower = new LowPower(
    CONFIG.LOWPOWER_ENTER_FPS,
    CONFIG.LOWPOWER_EXIT_FPS,
    CONFIG.LOWPOWER_EMA,
    CONFIG.LOWPOWER_DWELL_FRAMES,
  );
  const lowPowerWatch = new LowPowerWatch(CONFIG.LOWPOWER_AUTO_FPS, CONFIG.LOWPOWER_AUTO_HOLD_MS, CONFIG.LOWPOWER_AUTO_WARMUP_MS);
  const lowPowerMeter = new FpsMeter(CONFIG.LOWPOWER_EMA);
  let lowPowerAuto = lens !== null;
  const toast = createToast(app);
  const lowPowerControls = lens
    ? createLowPowerControls(
      controls.sheet,
      app,
      (on) => {
        lowPowerOn = on;
        persistFlag('lowpower', on, airStorage);
        lowPowerWatch.reset();
        lowPowerMeter.reset();
        if (!on) {
          lowPowerAuto = false; // the user turned it off: do not switch it on again by itself

          lowPower.resetTiming();
          if (segmenter) segmenter.forceHalf = false;
        }
      },
      lowPowerOn,
    )
    : null;

  // Camera facing: the selfie mirror applies to the front camera and video files only.
  let facing: Facing = 'user';
  let cameraDeviceId: string | null = null;
  let activeTracker: Tracker | null = null;
  let switching = false;
  const applyMirror = (): void => {
    const m = shouldMirror(facing, videoUrl ? 'file' : 'camera');
    if (lens) lens.mirror = m;
    if (activeTracker) activeTracker.mirror = m;
    lastVideoTime = -1;
  };
  const cameraSwitch = createCameraSwitch(controls.sheet, () => void switchCamera());
  async function switchCamera(): Promise<void> {
    if (switching || videoUrl) return;
    switching = true;
    cameraSwitch.setBusy(true);
    const previous = facing;
    try {
      const info = await startCamera(video, { facing: toggleFacing(facing) }, cameraDeviceId);
      facing = info.facing;
      cameraDeviceId = info.deviceId;
    } catch (err) {
      console.warn('Camera switch failed', err);
      controls.notify('Could not switch the camera.', true);
      try {
        const info = await startCamera(video, { facing: previous });
        facing = info.facing;
        cameraDeviceId = info.deviceId;
      } catch (again) {
        console.warn('Could not restore the previous camera', again);
        controls.notify('Camera lost. Reload the page to start it again.', true);
      }
    }
    cameraSwitch.setFacing(facing);
    lens?.setMask(null, 0, 0); // the old mask belongs to the other camera
    lowPower.resetTiming();
    lowPowerWatch.reset();
    lowPowerMeter.reset();
    applyMirror();
    switching = false;
    cameraSwitch.setBusy(false);
  }

  // A hidden tab pauses the loops and the tracking work, and resumes cleanly when it is shown again.
  let hiddenTab = document.hidden;
  document.addEventListener('visibilitychange', () => {
    hiddenTab = document.hidden;
    if (hiddenTab) {
      stopRunway(true);
      if (isBusy(boothState)) endBooth();
      if (videoUrl) video.pause();
      return;
    }
    lastRafMs = 0;
    renderMs = 0;
    lastFxMs = 0;
    lowPower.resetTiming();
    lowPowerWatch.reset();
    lowPowerMeter.reset();
    if (videoUrl && tracking) void video.play().catch(() => undefined);
    schedule();
  });

  // Video source: ?src= (same origin only) or the "Use a video file" button replaces the camera.
  const srcParamPresent = new URLSearchParams(window.location.search).has('src');
  let videoUrl: string | null = resolveSrcParam(window.location.search, window.location.origin, import.meta.env.BASE_URL);
  if (srcParamPresent && !videoUrl) console.warn('?src= ignored: only same-origin or relative paths are allowed');

  const start = createStartScreen(app);
  // First run: three cards over the start screen, before the camera is requested. ?onboarding=0 skips them.
  if (shouldShowOnboarding(window.location.search, airStorage)) createOnboarding(app, () => markOnboardingDone(airStorage));
  const extractor = new FeatureExtractor();
  const scores = createScores();
  const hysteresis = new Hysteresis();

  const begin = async (): Promise<void> => {
    start.showLoading();
    try {
      // Let the loading text paint before any heavy work, so the page never looks hung.
      await nextFrame();
      // Only the face model is created up front (with the camera, in parallel). Hand, pose and the segmenter load
      // later, one per macrotask, so Start mirror never blocks the UI for the sum of all model loads.
      const [tracker, cam] = await Promise.all([
        Tracker.create(),
        videoUrl ? startVideoFile(video, videoUrl).then(() => null) : startCamera(video, { facing }),
      ]);
      activeTracker = tracker;
      if (cam) {
        facing = cam.facing;
        cameraDeviceId = cam.deviceId;
        cameraSwitch.setFacing(facing);
        void listCameraIds().then((ids) => cameraSwitch.setVisible(canSwitchCamera(ids.length, false)));
      }
      applyMirror();
      // Dock and chips are visible as soon as the camera runs, not after the optional models.
      controls.show();
      start.hide();
      fitLens();
      if (lens) {
        void yieldToRender()
          .then(() => Segmenter.create())
          .then((seg) => {
            segmenter = seg;
          })
          .catch((err: unknown) => {
            console.warn('Segmenter unavailable', err);
            controls.notify('Background cut-out unavailable: showing the whole frame.', true);
          });
      }
      const needs = createNeeds();
      const detectGate = new DetectGate(CONFIG.TRACK_BUDGET_MS);
      const currentNeeds = (): TrackerNeeds => {
        let shoulderItems = false;
        for (const s of accessories.states) if (needsBodyAnchors(s.kind)) shoulderItems = true;
        trackerNeeds({ mode: lens && lensActive() ? 'lens' : 'puppet', shoulderItems, airOn, waveOn: fxOn, clean: lens !== null && lens.params.clean > 0.5 }, needs);
        if (fpsBadge) modelsNow = formatModels(needs, segmenter !== null);
        return needs;
      };
      /** Lens detection: face first, then segmentation, hands and pose each in a later macrotask so a pending render can run. */
      let maskSkipped = false;
      const detectLens = async (now: number, n: TrackerNeeds): Promise<void> => {
        const { ts, plan: p } = tracker.beginFrame(now, n);
        tracker.detectFace(video, ts);
        aspect = video.videoWidth > 0 ? video.videoWidth / video.videoHeight : 4 / 3;
        latest = tracker.result;
        fpsBadge?.detectTick(now);
        const later = p.hand || p.pose;
        trackVersion++; // face driven stickers and ink update now, hand and pose bump again when they finish
        debug.update({ result: tracker.result, scores, pose: 'idle', ear: eyes.ear, viseme: mouth.patch, aspect, delegate: tracker.delegate });
        if (segmenter && n.segment) {
          await yieldToRender();
          if (segmenter.update(video, now, renderMs) && lens) lens.setMask(segmenter.mask, segmenter.width, segmenter.height);
          maskSkipped = false;
        } else if (segmenter && !maskSkipped) {
          maskSkipped = true; // Clean without body items: drop the old mask once, the whole frame shows
          segmenter.clear();
          lens?.setMask(null, 0, 0);
        }
        if (p.hand) {
          await yieldToRender();
          tracker.detectHand(video, ts);
        } else if (!n.hand) tracker.clearHands();
        if (p.pose) {
          await yieldToRender();
          tracker.detectPose(video, ts);
        } else if (!n.pose) tracker.clearPose();
        if (later) trackVersion++;
      };
      onVideoFrames(video, (now) => {
        if (hiddenTab) return; // no tracking work while the tab is hidden
        if (video.readyState < 2) return; // no stream (a failed camera switch), nothing to detect
        const n = currentNeeds();
        if ((n.hand && !tracker.hasHand) || (n.pose && !tracker.hasPose)) void tracker.ensure(n);
        if (lens && lensActive()) {
          if (!detectGate.tryBegin(now)) return; // previous pass still running or over budget: skip, never queue
          const t0 = performance.now();
          detectLens(now, n)
            .catch((err: unknown) => console.error(err))
            .finally(() => detectGate.end(t0, performance.now()));
          return;
        }
        const result = tracker.detect(video, now, n);
        aspect = video.videoWidth > 0 ? video.videoWidth / video.videoHeight : 4 / 3;
        latest = result;
        trackVersion++;
        fpsBadge?.detectTick(now);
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
      if (flagFromSearch(window.location.search, 'runway') === true) startRunway();
    } catch (err) {
      console.error(err);
      if (err instanceof CameraFailure) {
        start.showMessage(cameraMessage(err.kind, videoUrl !== null), canRetry(err.kind));
        // A video that would not play must not block the camera on the next try.
        if (videoUrl) {
          if (videoUrl.startsWith('blob:')) URL.revokeObjectURL(videoUrl);
          videoUrl = null;
        }
      } else {
        start.showMessage('Tracking unavailable. The doodle will keep idling.');
      }
      start.reset();
    }
  };
  start.onStart(() => void begin());
  start.onVideoFile((file) => {
    if (videoUrl?.startsWith('blob:')) URL.revokeObjectURL(videoUrl);
    videoUrl = URL.createObjectURL(file);
    void begin();
  });
}

boot().catch((err: unknown) => {
  console.error(err);
});
