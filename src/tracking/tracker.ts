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
import { copyMirrored, createTrackingResult, type TrackingResult } from './types';

type Delegate = 'GPU' | 'CPU';

interface Landmarkers {
  face: FaceLandmarker;
  hand: HandLandmarker;
  pose: PoseLandmarker;
}

// Model and WASM files are self-hosted (npm run fetch-models): no third-party requests.
const BASE = import.meta.env.BASE_URL;
const WASM_PATH = `${BASE}wasm`;
const MODEL_PATHS = {
  face: `${BASE}models/face_landmarker.task`,
  hand: `${BASE}models/hand_landmarker.task`,
  pose: `${BASE}models/pose_landmarker_lite.task`,
};

async function createLandmarkers(delegate: Delegate): Promise<Landmarkers> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
  const common = { runningMode: 'VIDEO' as const };
  const [face, hand, pose] = await Promise.all([
    FaceLandmarker.createFromOptions(fileset, {
      ...common,
      baseOptions: { modelAssetPath: MODEL_PATHS.face, delegate },
      numFaces: 1,
      outputFaceBlendshapes: true,
    }),
    HandLandmarker.createFromOptions(fileset, {
      ...common,
      baseOptions: { modelAssetPath: MODEL_PATHS.hand, delegate },
      numHands: 2,
    }),
    PoseLandmarker.createFromOptions(fileset, {
      ...common,
      baseOptions: { modelAssetPath: MODEL_PATHS.pose, delegate },
      numPoses: 1,
    }),
  ]);
  return { face, hand, pose };
}

export class Tracker {
  /** Reused every frame. */
  readonly result: TrackingResult = createTrackingResult();
  private frame = 0;
  private lastTs = -1;
  private handResult: HandLandmarkerResult | null = null;

  /** Selfie mirror on the landmarks (front camera and video files). False for the back camera. */
  mirror = true;

  private constructor(
    private readonly lm: Landmarkers,
    readonly delegate: Delegate,
  ) {}

  /** GPU delegate first, CPU fallback. Retries once if both fail. */
  static async create(): Promise<Tracker> {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return new Tracker(await createLandmarkers('GPU'), 'GPU');
      } catch (gpuError) {
        console.warn('GPU delegate failed, falling back to CPU', gpuError);
        try {
          return new Tracker(await createLandmarkers('CPU'), 'CPU');
        } catch (cpuError) {
          lastError = cpuError;
        }
      }
    }
    throw lastError;
  }

  /** Runs pose + face every frame and hands every 2nd frame. Timestamps must increase. */
  detect(video: HTMLVideoElement, tsMs: number): TrackingResult {
    const ts = tsMs > this.lastTs ? tsMs : this.lastTs + 1;
    this.lastTs = ts;
    const r = this.result;

    const pose: PoseLandmarkerResult = this.lm.pose.detectForVideo(video, ts);
    const poseLms = pose.landmarks[0];
    r.hasPose = poseLms !== undefined;
    if (poseLms) copyMirrored(poseLms, r.pose, this.mirror);

    const face: FaceLandmarkerResult = this.lm.face.detectForVideo(video, ts);
    const faceLms = face.faceLandmarks[0];
    r.hasFace = faceLms !== undefined;
    if (faceLms) {
      copyMirrored(faceLms, r.face.landmarks, this.mirror);
      const cats = face.faceBlendshapes[0]?.categories;
      if (cats) for (const c of cats) r.face.blendshapes.set(c.categoryName, c.score);
    }

    if (this.frame % CONFIG.HAND_EVERY_N_FRAMES === 0) {
      this.handResult = this.lm.hand.detectForVideo(video, ts);
    }
    this.frame++;
    const hands = this.handResult?.landmarks ?? [];
    r.handCount = Math.min(hands.length, r.hands.length);
    for (let i = 0; i < r.handCount; i++) copyMirrored(hands[i], r.hands[i].landmarks, this.mirror);
    return r;
  }

  close(): void {
    this.lm.face.close();
    this.lm.hand.close();
    this.lm.pose.close();
  }
}
