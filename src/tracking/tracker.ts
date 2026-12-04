import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
  type FaceLandmarkerResult,
  type HandLandmarkerResult,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';
import { CONFIG } from '../config';
import { yieldToRender } from '../util/yield';
import { createPlan, plan, type FramePlan, type TrackerNeeds } from './schedule';
import { copyMirrored, createTrackingResult, type TrackingResult } from './types';

type Delegate = 'GPU' | 'CPU';
type Fileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

// Model and WASM files are self-hosted (npm run fetch-models): no third-party requests.
const BASE = import.meta.env.BASE_URL;
const WASM_PATH = `${BASE}wasm`;
const MODEL_PATHS = {
  face: `${BASE}models/face_landmarker.task`,
  hand: `${BASE}models/hand_landmarker.task`,
  pose: `${BASE}models/pose_landmarker_lite.task`,
};

async function createFace(fileset: Fileset, delegate: Delegate): Promise<FaceLandmarker> {
  return FaceLandmarker.createFromOptions(fileset, {
    runningMode: 'VIDEO',
    baseOptions: { modelAssetPath: MODEL_PATHS.face, delegate },
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
  });
}

/**
 * MediaPipe runs on the main thread (tasks-vision needs a classic worker with importScripts, which cannot be checked
 * here). The face model is created first. Hand and pose are created lazily by `ensure`, one per macrotask, and
 * `detectFace`, `detectHand` and `detectPose` are separate calls so the caller can yield to the renderer between them.
 */
export class Tracker {
  /** Reused every frame. */
  readonly result: TrackingResult = createTrackingResult();
  private frame = 0;
  private lastTs = -1;
  private handResult: HandLandmarkerResult | null = null;
  private hand: HandLandmarker | null = null;
  private pose: PoseLandmarker | null = null;
  private ensuring: Promise<void> | null = null;
  private readonly framePlan = createPlan();

  /** Selfie mirror on the landmarks (front camera and video files). False for the back camera. */
  mirror = true;

  private constructor(
    private readonly fileset: Fileset,
    private readonly face: FaceLandmarker,
    readonly delegate: Delegate,
  ) {}

  /** Face model only: GPU delegate first, CPU fallback. Retries once if both fail. */
  static async create(): Promise<Tracker> {
    const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return new Tracker(fileset, await createFace(fileset, 'GPU'), 'GPU');
      } catch (gpuError) {
        console.warn('GPU delegate failed, falling back to CPU', gpuError);
        try {
          return new Tracker(fileset, await createFace(fileset, 'CPU'), 'CPU');
        } catch (cpuError) {
          lastError = cpuError;
        }
      }
    }
    throw lastError;
  }

  get hasHand(): boolean {
    return this.hand !== null;
  }

  get hasPose(): boolean {
    return this.pose !== null;
  }

  /**
   * Creates the hand and pose models that `needs` asks for and are still missing, one per macrotask. Safe to call
   * every frame: it returns the running promise. A model that fails to load stays off (detect skips it).
   */
  ensure(needs: TrackerNeeds): Promise<void> {
    if ((!needs.hand || this.hand) && (!needs.pose || this.pose)) return this.ensuring ?? Promise.resolve();
    if (this.ensuring) return this.ensuring;
    this.ensuring = this.load(needs).finally(() => {
      this.ensuring = null;
    });
    return this.ensuring;
  }

  private async load(needs: TrackerNeeds): Promise<void> {
    const common = { runningMode: 'VIDEO' as const };
    if (needs.hand && !this.hand) {
      await yieldToRender();
      try {
        this.hand = await HandLandmarker.createFromOptions(this.fileset, {
          ...common,
          baseOptions: { modelAssetPath: MODEL_PATHS.hand, delegate: this.delegate },
          numHands: 2,
        });
      } catch (err) {
        console.warn('Hand model unavailable', err);
      }
    }
    if (needs.pose && !this.pose) {
      await yieldToRender();
      try {
        this.pose = await PoseLandmarker.createFromOptions(this.fileset, {
          ...common,
          baseOptions: { modelAssetPath: MODEL_PATHS.pose, delegate: this.delegate },
          numPoses: 1,
        });
      } catch (err) {
        console.warn('Pose model unavailable', err);
      }
    }
  }

  /** Starts a tracked frame: returns a strictly increasing timestamp and the plan for it (a reused object). */
  beginFrame(tsMs: number, needs: TrackerNeeds): { ts: number; plan: FramePlan } {
    const ts = tsMs > this.lastTs ? tsMs : this.lastTs + 1;
    this.lastTs = ts;
    plan(this.frame++, needs, CONFIG.HAND_EVERY_N_FRAMES, CONFIG.LENS_POSE_EVERY_N_FRAMES, this.framePlan, CONFIG.PUPPET_POSE_EVERY_N_FRAMES);
    return { ts, plan: this.framePlan };
  }

  detectFace(video: HTMLVideoElement, ts: number): void {
    const r = this.result;
    const face: FaceLandmarkerResult = this.face.detectForVideo(video, ts);
    const faceLms = face.faceLandmarks[0];
    r.hasFace = faceLms !== undefined;
    r.face.hasMatrix = false;
    if (faceLms) {
      copyMirrored(faceLms, r.face.landmarks, this.mirror);
      const cats = face.faceBlendshapes[0]?.categories;
      if (cats) for (const c of cats) r.face.blendshapes.set(c.categoryName, c.score);
      const m = face.facialTransformationMatrixes?.[0]?.data;
      if (m && m.length >= 16) {
        for (let i = 0; i < 16; i++) r.face.matrix[i] = m[i];
        r.face.hasMatrix = true;
      }
    }
  }

  /** Runs hands when the model is loaded, else clears the hands. Returns true when a hand pass ran. */
  detectHand(video: HTMLVideoElement, ts: number): boolean {
    if (!this.hand) {
      this.clearHands();
      return false;
    }
    this.handResult = this.hand.detectForVideo(video, ts);
    this.copyHands();
    return true;
  }

  private copyHands(): void {
    const r = this.result;
    const hands = this.handResult?.landmarks ?? [];
    r.handCount = Math.min(hands.length, r.hands.length);
    for (let i = 0; i < r.handCount; i++) copyMirrored(hands[i], r.hands[i].landmarks, this.mirror);
  }

  clearHands(): void {
    this.handResult = null;
    this.result.handCount = 0;
  }

  /** Runs pose when the model is loaded, else clears it. Returns true when a pose pass ran. */
  detectPose(video: HTMLVideoElement, ts: number): boolean {
    const r = this.result;
    if (!this.pose) {
      r.hasPose = false;
      return false;
    }
    const pose: PoseLandmarkerResult = this.pose.detectForVideo(video, ts);
    const lms = pose.landmarks[0];
    r.hasPose = lms !== undefined;
    if (lms) copyMirrored(lms, r.pose, this.mirror);
    return true;
  }

  clearPose(): void {
    this.result.hasPose = false;
  }

  /**
   * Synchronous detection of everything `needs` asks for: face every frame, pose and hands as planned. Models that
   * are not needed are cleared so stale results never linger. Puppet mode: pose every frame, hands every 2nd frame
   * (the last hand result is kept on the frames in between). Timestamps must increase.
   */
  detect(video: HTMLVideoElement, tsMs: number, needs: TrackerNeeds): TrackingResult {
    const { ts, plan: p } = this.beginFrame(tsMs, needs);
    if (p.pose) this.detectPose(video, ts);
    else if (!needs.pose) this.clearPose();
    this.detectFace(video, ts);
    if (p.hand) this.detectHand(video, ts);
    else if (!needs.hand) this.clearHands();
    else this.copyHands();
    return this.result;
  }

  close(): void {
    this.face.close();
    this.hand?.close();
    this.pose?.close();
  }
}
