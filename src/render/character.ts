import { CONFIG, type TransitionMode } from '../config';
import type { Manifest, PoseId } from '../assets/manifest';
import { computeLayout, type CharacterLayout } from './layout';
import type { SkinAssets } from './asset-store';
import { createTransitionSample, sampleTransition, type TransitionSample } from './transition';

const TWO_PI = Math.PI * 2;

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

  /** Starts a transition to a new pose. */
  setPose(pose: PoseId, nowMs: number): void {
    if (pose === this.target) return;
    this.outgoing = this.shown;
    this.target = pose;
    this.transitionStart = nowMs;
  }

  draw(ctx: CanvasRenderingContext2D, nowMs: number): void {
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
    ctx.restore();
  }
}
