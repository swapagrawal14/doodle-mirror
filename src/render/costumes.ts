import { CONFIG } from '../config';
import type { ItemState } from '../lens/accessories';
import { coreItemIds, parseLensManifest, type LensItem, type LensManifest } from '../lens/costumes';

const INK = '#120f17';
const OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7],
];

/** An item image with a slight ink outline baked in, drawn once at load so the frame loop only blits. */
interface Sprite {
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

  /** Draws one smoothed item. Allocation free. */
  draw(ctx: CanvasRenderingContext2D, s: ItemState): void {
    const sprite = this.sprites.get(s.item.id);
    if (!sprite || s.alpha <= 0.01 || !s.primed) return;
    const p = s.place;
    const k = p.width / s.item.width; // sprite px to lens px
    const cos = Math.cos(p.rotation) * k;
    const sin = Math.sin(p.rotation) * k;
    ctx.globalAlpha = s.alpha;
    ctx.setTransform(cos, sin, -sin, cos, p.x, p.y);
    ctx.drawImage(sprite.canvas, -s.item.anchor[0] - sprite.pad, -s.item.anchor[1] - sprite.pad);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }
}
