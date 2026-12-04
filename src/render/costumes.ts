import { CONFIG } from '../config';
import type { ItemState } from '../lens/accessories';
import { createSlices, sliceTransforms } from '../lens/perspective';
import { brimSide } from '../lens/occlusion';
import type { Region } from '../lens/occlusion';
import { coreItemIds, parseLensManifest, type LensItem, type LensManifest } from '../lens/costumes';

const INK = '#120f17';
const OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7],
];

/** An item image with a slight ink outline baked in, drawn once at load so the frame loop only blits. */
export interface Sprite {
  canvas: HTMLCanvasElement;
  /** Padding added around the image for the outline, in sprite px. */
  pad: number;
  /** Sprite width in sprite px (image width + 2 pad). */
  width: number;
}

function buildSprite(img: HTMLImageElement, item: LensItem): Sprite {
  const pad = Math.max(2, Math.ceil(item.width * CONFIG.ACCESSORY_OUTLINE * 2));
  const canvas = document.createElement('canvas');
  canvas.width = item.width + pad * 2;
  canvas.height = item.height + pad * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  // Ink silhouette of the art, stamped around the edge, then the art on top.
  const sil = document.createElement('canvas');
  sil.width = item.width;
  sil.height = item.height;
  const sctx = sil.getContext('2d');
  if (!sctx) throw new Error('Canvas 2D is not available');
  sctx.drawImage(img, 0, 0, item.width, item.height);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = INK;
  sctx.fillRect(0, 0, item.width, item.height);
  const r = pad * 0.5;
  for (const [dx, dy] of OFFSETS) ctx.drawImage(sil, pad + dx * r, pad + dy * r);
  ctx.drawImage(img, pad, pad, item.width, item.height);
  return { canvas, pad, width: canvas.width };
}

/** Loads assets/lens/lens.json and the item images (BASE_URL aware) and draws placed items on a 2D canvas. */
export class Costumes {
  private readonly sprites = new Map<string, Sprite>();
  /** Preallocated perspective slices, refilled for each tilted item. */
  private readonly slices = createSlices(CONFIG.PERSPECTIVE_SLICES);

  private constructor(readonly manifest: LensManifest) {}

  /** Loads lens.json and the sprites of the default, vampire and ghost skins. The extra costumes load on `loadItems`. */
  static async load(): Promise<Costumes> {
    const res = await fetch(`${Costumes.base}lens/lens.json`);
    if (!res.ok) throw new Error(`lens.json failed to load (${res.status})`);
    const manifest = parseLensManifest(await res.json());
    const c = new Costumes(manifest);
    await c.loadItems(coreItemIds(manifest));
    return c;
  }

  private static readonly base = `${import.meta.env.BASE_URL}assets/`;

  /** Loads the sprites for these item ids that are not loaded yet. Unknown ids are ignored. */
  async loadItems(ids: readonly string[]): Promise<void> {
    await Promise.all(
      ids.map(async (id) => {
        const item = this.manifest.items[id];
        if (!item || this.sprites.has(id)) return;
        const img = new Image();
        img.src = `${Costumes.base}${item.file}`;
        await img.decode();
        this.sprites.set(id, buildSprite(img, item));
      }),
    );
  }

  /** The outlined sprite of an item id, or undefined while it is not loaded (the 3D head pass uploads it as a texture). */
  spriteOf(id: string): Sprite | undefined {
    return this.sprites.get(id);
  }

  /** Draws one smoothed item. Allocation free. */
  draw(ctx: CanvasRenderingContext2D, s: ItemState): void {
    const sprite = this.sprites.get(s.item.id);
    if (!sprite || s.alpha <= 0.01 || !s.primed) return;
    const p = s.place;
    const k = (p.width * s.pop) / s.item.width; // sprite px to lens px
    // Torso: the art is stretched so its anchor-to-bottom span equals the shoulder to hip distance.
    const ky = p.height > 0 ? (p.height * s.pop) / (s.item.height - s.item.anchor[1]) : k;
    const cos = Math.cos(p.rotation);
    const sin = Math.sin(p.rotation);
    ctx.globalAlpha = s.alpha * s.fade;
    if (Math.abs(p.yaw) <= CONFIG.PERSPECTIVE_MIN_RAD && Math.abs(p.pitch) <= CONFIG.PERSPECTIVE_MIN_RAD) {
      ctx.setTransform(cos * k, sin * k, -sin * ky, cos * ky, p.x, p.y);
      ctx.drawImage(sprite.canvas, -s.item.anchor[0] - sprite.pad, -s.item.anchor[1] - sprite.pad);
    } else {
      this.drawTilted(ctx, s, sprite, k);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  /**
   * Draws only the part of an item below or above its brim line (see `brimSide`), clipped in lens pixels so it works
   * with perspective as well. `all` is a plain `draw`. Allocation free.
   */
  drawRegion(ctx: CanvasRenderingContext2D, s: ItemState, region: Region): void {
    if (region === 'all') {
      this.draw(ctx, s);
      return;
    }
    const p = s.place;
    const up = brimSide(p.x, p.y, p.x, p.y, p.rotation, p.width);
    const tx = Math.cos(p.rotation);
    const ty = Math.sin(p.rotation);
    const dx = -ty * (region === 'below' ? 1 : -1);
    const dy = tx * (region === 'below' ? 1 : -1);
    // Point on the line: the anchor moved up by `up` along the sprite's down axis.
    const ox = p.x + ty * up;
    const oy = p.y - tx * up;
    const L = (ctx.canvas.width + ctx.canvas.height) * 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ox - tx * L, oy - ty * L);
    ctx.lineTo(ox + tx * L, oy + ty * L);
    ctx.lineTo(ox + tx * L + dx * L, oy + ty * L + dy * L);
    ctx.lineTo(ox - tx * L + dx * L, oy - ty * L + dy * L);
    ctx.closePath();
    ctx.clip();
    this.draw(ctx, s);
    ctx.restore();
  }

  /**
   * Perspective: the sprite is cut into vertical slices, each drawn as two clipped triangles whose affine maps hit the
   * projected corners exactly, so slices meet without gaps. `k` is sprite px to lens px. Allocation free.
   */
  private drawTilted(ctx: CanvasRenderingContext2D, s: ItemState, sprite: Sprite, k: number): void {
    const p = s.place;
    const spW = sprite.width;
    const spH = sprite.canvas.height;
    const ax = (s.item.anchor[0] + sprite.pad) / spW;
    const ay = (s.item.anchor[1] + sprite.pad) / spH;
    const slices = this.slices;
    sliceTransforms(p.yaw, p.pitch, ax, ay, spH / spW, slices);
    const half = (spW * k) / 2; // half sprite width in lens px
    const cr = Math.cos(p.rotation);
    const sr = Math.sin(p.rotation);
    for (let i = 0; i < slices.length; i++) {
      const sl = slices[i];
      const x0 = sl.sx * spW;
      const x1 = (sl.sx + sl.sw) * spW;
      // Triangle A: top left, top right, bottom left. Triangle B: top right, bottom right, bottom left.
      this.drawTriangle(ctx, sprite, p.x, p.y, cr, sr, half, spW, spH, sl.a, sl.b, sl.c, sl.d, sl.e, sl.f, x0, 0, x1, 0, x0, spH);
      this.drawTriangle(ctx, sprite, p.x, p.y, cr, sr, half, spW, spH, sl.a2, sl.b2, sl.c2, sl.d2, sl.e2, sl.f2, x1, 0, x1, spH, x0, spH);
    }
  }

  /** Draws the sprite through the map (a..f, sprite fractions to half width units) clipped to a source triangle, grown by half a pixel. */
  private drawTriangle(
    ctx: CanvasRenderingContext2D,
    sprite: Sprite,
    px: number,
    py: number,
    cr: number,
    sr: number,
    half: number,
    spW: number,
    spH: number,
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): void {
    const ma = (half * a) / spW;
    const mb = (half * b) / spW;
    const mc = (half * c) / spH;
    const md = (half * d) / spH;
    const me = half * e;
    const mf = half * f;
    // Rotate by the roll about the anchor, then move to the anchor.
    ctx.setTransform(cr * ma - sr * mb, sr * ma + cr * mb, cr * mc - sr * md, sr * mc + cr * md, px + cr * me - sr * mf, py + sr * me + cr * mf);
    // Clip in source space, grown from the centroid by half a source px per unit so triangles overlap and no seam shows.
    const cx = (x0 + x1 + x2) / 3;
    const cy = (y0 + y1 + y2) / 3;
    const g = 1 + 1 / Math.max(4, Math.abs(x1 - x0) + Math.abs(x2 - x0));
    ctx.beginPath();
    ctx.moveTo(cx + (x0 - cx) * g, cy + (y0 - cy) * g);
    ctx.lineTo(cx + (x1 - cx) * g, cy + (y1 - cy) * g);
    ctx.lineTo(cx + (x2 - cx) * g, cy + (y2 - cy) * g);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    ctx.drawImage(sprite.canvas, 0, 0);
    ctx.restore();
  }
}
