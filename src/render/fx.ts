import { CONFIG } from '../config';
import { KIND_BAT, ParticlePool } from '../triggers/particles';

const FILES = ['bat_a', 'bat_b', 'puff', 'candy', 'spark'] as const;

/** Loads the particle sprites (assets/lens/fx, BASE_URL aware) and draws a ParticlePool on a 2D canvas. */
export class FxSprites {
  private constructor(private readonly imgs: HTMLImageElement[]) {}

  /** Fetches and decodes the five sprites. Called the first time the effects are switched on. */
  static async load(): Promise<FxSprites> {
    const base = `${import.meta.env.BASE_URL}assets/lens/fx/`;
    const imgs = await Promise.all(
      FILES.map(async (f) => {
        const img = new Image();
        img.src = `${base}${f}.png`;
        await img.decode();
        return img;
      }),
    );
    return new FxSprites(imgs);
  }

  /** Draws live particles. `bats` selects the layer: true draws only bats (behind the person), false the rest. Allocation free. */
  draw(ctx: CanvasRenderingContext2D, pool: ParticlePool, bats: boolean): void {
    for (let i = 0; i < pool.size; i++) {
      if (pool.active[i] === 0) continue;
      const kind = pool.kind[i];
      if ((kind === KIND_BAT) !== bats) continue;
      const img = this.imgs[kind === KIND_BAT ? (Math.floor(pool.age[i] / CONFIG.FX_BAT_FLAP_MS) & 1) : kind + 1];
      const s = pool.sizePx[i];
      ctx.globalAlpha = pool.alpha(i);
      ctx.translate(pool.x[i], pool.y[i]);
      ctx.rotate(pool.rot[i]);
      ctx.drawImage(img, -s / 2, -s / 2, s, s);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.globalAlpha = 1;
  }
}
