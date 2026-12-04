import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import { CONFIG } from '../config';
import { FrameGate, SegmentGovernor } from './segment-governor';

// Model and WASM files are self-hosted (npm run fetch-models): no third-party requests.
const BASE = import.meta.env.BASE_URL;
const WASM_PATH = `${BASE}wasm`;
const MODEL_PATH = `${BASE}models/selfie_multiclass_256x256.tflite`;

type Delegate = 'GPU' | 'CPU';

async function createSegmenter(delegate: Delegate): Promise<ImageSegmenter> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
  return ImageSegmenter.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: 'VIDEO',
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
}

/**
 * Person segmentation. The mask is `1 - background confidence` (class 0 of the multiclass model) stored as
 * 8 bit values so it uploads as an R8 texture. It follows the camera frame unmirrored. Runs every frame
 * at most every 2nd frame (CONFIG.LENS_SEGMENT_MIN_INTERVAL) and the last mask is reused in between.
 */
export class Segmenter {
  /** Person confidence 0..255, `width` x `height`, reused between frames. */
  mask = new Uint8Array(0);
  width = 0;
  height = 0;
  /** Bumped whenever `mask` changes, so the renderer uploads only new masks. */
  version = 0;
  private readonly governor = new SegmentGovernor(
    CONFIG.LENS_MIN_FPS,
    CONFIG.LENS_RECOVER_FPS,
    CONFIG.LENS_FPS_EMA,
    CONFIG.LENS_GOVERNOR_DWELL_FRAMES,
  );
  /** Low power mode: run on every 2nd frame at most, even where the governor still says every frame. */
  private readonly gate = this.makeGate();
  private lowPowerHalf = false;
  private lastTs = -1;

  private makeGate(): FrameGate {
    const g = new FrameGate();
    g.minHalf = CONFIG.LENS_SEGMENT_MIN_INTERVAL >= 2;
    return g;
  }

  /** Low power flag. Setting it to false never lifts the lens minimum interval (every 2nd frame). */
  get forceHalf(): boolean {
    return this.lowPowerHalf;
  }

  set forceHalf(v: boolean) {
    this.lowPowerHalf = v;
    this.gate.forceHalf = v;
  }

  private constructor(
    private readonly seg: ImageSegmenter,
    readonly delegate: Delegate,
  ) {}

  /** GPU delegate first, CPU fallback. */
  static async create(): Promise<Segmenter> {
    try {
      return new Segmenter(await createSegmenter('GPU'), 'GPU');
    } catch (gpuError) {
      console.warn('GPU delegate failed for the segmenter, falling back to CPU', gpuError);
      return new Segmenter(await createSegmenter('CPU'), 'CPU');
    }
  }

  /** 1 = every frame, 2 = every 2nd frame. */
  get interval(): 1 | 2 {
    return this.gate.minHalf ? 2 : this.governor.interval;
  }

  get fps(): number {
    return this.governor.fps;
  }

  /** Call once per frame. Returns true when the mask was refreshed. `frameMs` is the time since the last call. */
  update(video: HTMLVideoElement, tsMs: number, frameMs: number): boolean {
    const governed = this.governor.next(frameMs); // always called, it keeps the frame rate average
    if (!this.gate.allow(governed)) return false;
    const ts = tsMs > this.lastTs ? tsMs : this.lastTs + 1;
    this.lastTs = ts;
    let updated = false;
    // The mask objects are only valid inside the callback.
    this.seg.segmentForVideo(video, ts, (result) => {
      const bg = result.confidenceMasks?.[0];
      if (!bg) return;
      const src = bg.getAsFloat32Array();
      if (this.mask.length !== src.length) this.mask = new Uint8Array(src.length);
      this.width = bg.width;
      this.height = bg.height;
      for (let i = 0; i < src.length; i++) this.mask[i] = Math.round((1 - src[i]) * 255);
      updated = true;
    });
    if (updated) this.version++;
    return updated;
  }

  /** Forgets the last mask (width 0), so nothing clips against data that is no longer refreshed. */
  clear(): void {
    this.width = 0;
    this.height = 0;
    this.version++;
  }

  close(): void {
    this.seg.close();
  }
}
