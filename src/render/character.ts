import { CONFIG, type TransitionMode } from '../config';
import type { EyeState, Manifest, PoseId, Rect, Viseme } from '../assets/manifest';
import { computeLayout, type CharacterLayout } from './layout';
import type { SkinAssets } from './asset-store';
import { createTransitionSample, sampleTransition, type TransitionSample } from './transition';

const TWO_PI = Math.PI * 2;

export interface FaceState {
  eyes: EyeState;
  mouth: Viseme;
  /** 0 = face not tracked (neutral smile), 1 = fully live. Eases in between. */
  live: number;
}

/**
 * Draws one complete pre-drawn pose at a time. Only whole-drawing transforms are used
 * (scale at the feet, breathing, sway, bob): limbs are never moved.
 */
export class Character {
  mode: TransitionMode = CONFIG.TRANSITION_MODE;
  /** 1 = full secondary motion, lower for reduced motion. */
  motionScale = 1;

  private readonly layout: CharacterLayout;
  private shown: PoseId = 'idle';
  private outgoing: PoseId = 'idle';
  private target: PoseId = 'idle';
  private transitionStart = -Infinity;
  private readonly sample: TransitionSample = createTransitionSample();
  private readonly face: FaceState = { eyes: 'open', mouth: 'smile', live: 0 };
  private liveTarget = 0;
  private lastDrawMs = -1;

  constructor(
    private readonly manifest: Manifest,
    private skin: SkinAssets,
  ) {
    this.layout = computeLayout(manifest.canvas);
  }

  get pose(): PoseId {
    return this.target;
  }

  get skinAssets(): SkinAssets {
    return this.skin;
  }

  /** Swaps the whole pose pack, keeping the current pose. */
  setSkin(skin: SkinAssets): void {
    this.skin = skin;
  }

  /** Sets the live face. `tracked` false fades the mouth to a neutral smile and keeps auto-blink eyes. */
  setFace(eyes: EyeState, mouth: Viseme, tracked: boolean): void {
    this.face.eyes = eyes;
    this.face.mouth = mouth;
    this.liveTarget = tracked ? 1 : 0;
  }

  /** Starts a transition to a new pose. */
  setPose(pose: PoseId, nowMs: number): void {
    if (pose === this.target) return;
    this.outgoing = this.shown;
    this.target = pose;
    this.transitionStart = nowMs;
  }

  draw(ctx: CanvasRenderingContext2D, nowMs: number): void {
    const dt = this.lastDrawMs < 0 ? 0 : nowMs - this.lastDrawMs;
    this.lastDrawMs = nowMs;
    const step = dt / CONFIG.FACE_FADE_MS;
    this.face.live += Math.max(-step, Math.min(step, this.liveTarget - this.face.live));
    const s = sampleTransition(this.mode, nowMs - this.transitionStart, this.sample);
    const t = nowMs / 1000;
    const m = this.motionScale;
    const breath = 1 + CONFIG.BREATH_AMPLITUDE * m * Math.sin((TWO_PI * t) / CONFIG.BREATH_PERIOD_S);
    const sway = CONFIG.SWAY_PX * m * Math.sin((TWO_PI * t) / CONFIG.SWAY_PERIOD_S);

    this.shown = s.showIncoming ? this.target : this.outgoing;
    if (s.showOutgoing) this.drawPose(ctx, this.outgoing, s.outScaleX, s.outScaleY, s.outAlpha, breath, sway, s.bobY);
    if (s.showIncoming) this.drawPose(ctx, this.target, s.inScaleX, s.inScaleY, s.inAlpha, breath, sway, s.bobY);
  }

  private drawPose(
    ctx: CanvasRenderingContext2D,
    pose: PoseId,
    sx: number,
    sy: number,
    alpha: number,
    breath: number,
    sway: number,
    bobY: number,
  ): void {
    const { scale, centreX, floorLineY } = this.layout;
    const c = this.manifest.canvas;
    ctx.save();
    ctx.globalAlpha = alpha;
    // Pivot at the feet: translate to the floor line, scale, then draw with the floor point at the origin.
    ctx.translate(centreX + sway, floorLineY + bobY);
    ctx.scale(scale * sx, scale * sy * breath);
    ctx.drawImage(this.skin.poses[pose], -c.w / 2, -c.floorY);
    this.drawFace(ctx, pose);
    ctx.restore();
  }

  /** Face patches in pose-image coordinates under the same transform as the pose. */
  private drawFace(ctx: CanvasRenderingContext2D, pose: PoseId): void {
    const skin = this.manifest.skins[this.skin.id];
    const entry = skin.poses[pose];
    const mode = entry.face;
    if (mode === 'none') return;
    const k = entry.head.size / skin.face.refSize;
    const patch = (img: ImageBitmap, r: Rect): void => {
      const c = this.manifest.canvas;
      ctx.drawImage(
        img,
        entry.head.x + r.x * k - c.w / 2,
        entry.head.y + r.y * k - c.floorY,
        r.w * k,
        r.h * k,
      );
    };
    if (mode === 'full' || mode === 'eyes-only') {
      patch(this.skin.eyes[this.face.eyes], skin.face.eyes[this.face.eyes].rect);
    }
    if (mode === 'full' || mode === 'mouth-only') {
      const live = this.face.live;
      if (live < 1) patch(this.skin.mouths.smile, skin.face.mouths.smile.rect);
      if (live > 0) {
        const prev = ctx.globalAlpha;
        ctx.globalAlpha = prev * live;
        patch(this.skin.mouths[this.face.mouth], skin.face.mouths[this.face.mouth].rect);
        ctx.globalAlpha = prev;
      }
    }
  }
}
