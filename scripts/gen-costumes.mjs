// Draws the five extra Doodle Lens costume pieces (witch, pumpkin, skeleton, mummy, devil) as SVG in the style of
// the existing assets/lens PNGs (thick wobbly ink outline, flat fills, paper grain) and rasterises them with
// @resvg/resvg-js to assets/lens/<id>.png. It then merges the items and skins into assets/lens/lens.json, leaving
// the existing items and the default, vampire and ghost skins untouched.
//
// Run: node scripts/gen-costumes.mjs
// Image coordinates are pixels. Anchors: hats sit on their base centre, the collar on its top V, the wrap on its
// face oval centre, clips on their middle. `widthPerFace` is the drawn width as a multiple of the face width.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDoodle, ellipsePts, rng, shape, stroke, svgDoc, toPng } from './lib/doodle-svg.mjs';

const LENS = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'lens');
const { line } = createDoodle(1, 2.5);
const closed = (rand, pts, wob) => line(rand, pts, { closed: true, ...(wob === undefined ? {} : { wob }) });

function witchHat(rand) {
  let s = '';
  // Cone, bent tip, then the brim over its base and a buckled band.
  s += shape(closed(rand, [[150, 380], [190, 250], [225, 130], [270, 40], [330, 20], [360, 50], [330, 90], [340, 150], [370, 250], [380, 380]]), '#5b2a86', 9);
  s += shape(closed(rand, [[190, 250], [225, 130], [250, 90], [255, 250]], 1.5), '#7a44ad', 0);
  s += shape(closed(rand, ellipsePts(256, 395, 245, 62, 22), 3), '#4a2070', 9);
  s += shape(closed(rand, [[158, 345], [180, 300], [350, 300], [370, 345], [350, 385], [180, 385]], 2), '#1d1428', 8);
  s += shape(closed(rand, [[230, 312], [282, 312], [282, 372], [230, 372]], 1.5), '#ffcf3d', 7);
  s += shape(closed(rand, [[246, 326], [266, 326], [266, 358], [246, 358]], 1), '#1d1428', 5);
  s += stroke(line(rand, [[60, 400], [130, 430], [256, 445], [390, 430], [460, 400]]), 6, '#2f1248');
  return s;
}

function broomClip(rand) {
  let s = '';
  // Hair clip behind a diagonal broom: handle, ink-tied binding, straw.
  s += shape(closed(rand, [[166, 215], [198, 215], [198, 335], [166, 335]], 1.5), '#c9ccd4', 7);
  s += stroke(line(rand, [[182, 240], [182, 322]]), 4, '#8f94a1');
  s += shape(closed(rand, [[30, 330], [48, 308], [330, 100], [352, 120], [335, 144], [52, 350]], 2), '#a8691f', 8);
  s += shape(closed(rand, [[250, 150], [300, 110], [335, 150], [290, 192]], 1.5), '#5b2a86', 7);
  s += shape(closed(rand, [[30, 335], [48, 275], [10, 290], [20, 240], [70, 215], [118, 300], [60, 360], [10, 380]], 3), '#f2c14e', 8);
  s += stroke(line(rand, [[40, 300], [75, 260]]), 4, '#b98618');
  s += stroke(line(rand, [[55, 330], [95, 285]]), 4, '#b98618');
  return s;
}

function pumpkinStem(rand) {
  let s = '';
  s += shape(closed(rand, [[120, 270], [118, 200], [128, 120], [160, 60], [215, 35], [240, 60], [200, 100], [190, 170], [195, 270]], 2), '#3f7a2e', 9);
  s += stroke(line(rand, [[150, 250], [148, 180], [158, 110]]), 5, '#2c5a1f');
  s += shape(closed(rand, [[190, 200], [240, 160], [290, 170], [275, 215], [225, 235]], 2), '#58a53f', 8);
  s += stroke(line(rand, [[200, 205], [265, 185]]), 4, '#2c5a1f');
  s += stroke(line(rand, [[205, 70], [250, 50], [280, 80], [262, 105]]), 6, '#3f7a2e');
  return s;
}

function boneCollar(rand) {
  let s = '';
  // Two long collar bones forming a V, knobbed ends, and a short rib row under the V.
  const bone = (x1, y1, x2, y2, t) => {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const nx = -Math.sin(a) * t;
    const ny = Math.cos(a) * t;
    let o = shape(closed(rand, [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], 1.5), '#f4f1e6', 8);
    for (const [px, py, k] of [[x1, y1, -1], [x2, y2, 1]]) {
      const dx = Math.cos(a) * t * 0.6 * k;
      const dy = Math.sin(a) * t * 0.6 * k;
      o += shape(closed(rand, ellipsePts(px + dx + nx * 0.9, py + dy + ny * 0.9, t * 0.95, t * 0.95, 9), 1), '#f4f1e6', 8);
      o += shape(closed(rand, ellipsePts(px + dx - nx * 0.9, py + dy - ny * 0.9, t * 0.95, t * 0.95, 9), 1), '#f4f1e6', 8);
    }
    return o;
  };
  s += bone(30, 40, 250, 200, 17);
  s += bone(482, 40, 262, 200, 17);
  s += shape(closed(rand, ellipsePts(256, 204, 24, 20, 10), 1.5), '#f4f1e6', 8);
  return s;
}

/** Wrap strips around a head oval at (256, 200), 180 x 230. */
function mummyWrap(rand) {
  let s = '';
  const strip = (pts, fill = '#f1ead2') => shape(closed(rand, pts, 2), fill, 8);
  // Rings of cloth outside the oval, left and right, in slightly tilted bands.
  for (const side of [-1, 1]) {
    const x0 = 256 + side * 92;
    const x1 = 256 + side * 215;
    for (let i = 0; i < 6; i++) {
      const y = 40 + i * 52;
      s += strip([[x0, y + 6], [x1, y - 10 + (i % 2) * 8], [x1 + side * 8, y + 28], [x0, y + 44]], i % 2 ? '#e3dabd' : '#f1ead2');
    }
  }
  // Cloth above and below the face opening.
  s += strip([[160, 78], [256, 24], [352, 78], [350, 112], [256, 62], [162, 112]]);
  s += strip([[168, 318], [256, 352], [344, 318], [346, 356], [256, 392], [166, 356]], '#e3dabd');
  // Two loose strips crossing the cheeks, leaving the eyes and the mouth clear.
  s += strip([[168, 196], [215, 232], [208, 264], [160, 230]]);
  s += strip([[344, 196], [297, 232], [304, 264], [352, 230]]);
  // Dangling frayed end.
  s += strip([[340, 330], [372, 360], [392, 400], [366, 396], [340, 372]], '#e3dabd');
  s += stroke(line(rand, [[360, 372], [372, 392]]), 4);
  return s;
}

function mummyBandage(rand) {
  let s = '';
  s += shape(closed(rand, [[10, 70], [60, 40], [210, 28], [360, 40], [410, 70], [405, 110], [350, 124], [210, 114], [70, 124], [15, 110]], 2), '#f1ead2', 9);
  s += shape(closed(rand, [[110, 36], [150, 34], [190, 120], [150, 122]], 1.5), '#e3dabd', 7);
  s += shape(closed(rand, [[250, 32], [290, 34], [320, 118], [280, 120]], 1.5), '#e3dabd', 7);
  s += shape(closed(rand, [[190, 54], [230, 54], [226, 100], [186, 100]], 1.5), '#e8b0b4', 6);
  s += stroke(line(rand, [[200, 62], [218, 90]]), 4);
  s += stroke(line(rand, [[218, 62], [200, 90]]), 4);
  return s;
}

function devilHorns(rand) {
  let s = '';
  // Two curved horns, tips pointing up and outwards, on a small dark band.
  for (const side of [-1, 1]) {
    const x = (v) => 256 + side * (v - 256 + 45);
    s += shape(closed(rand, [[x(250), 280], [x(250), 220], [x(280), 150], [x(330), 100], [x(400), 70], [x(430), 48], [x(440), 100], [x(420), 160], [x(380), 220], [x(360), 285]], 2), '#d4203a', 9);
    s += shape(closed(rand, [[x(270), 250], [x(290), 190], [x(330), 140], [x(375), 105], [x(345), 160], [x(315), 225]], 1.5), '#f2586c', 0);
    s += stroke(line(rand, [[x(280), 262], [x(352), 262]]), 5, '#8a1226');
  }
  return s;
}

function clipTail(rand) {
  let s = '';
  // Hair clip with a curling devil tail ending in an arrow tip.
  s += shape(closed(rand, [[118, 310], [158, 310], [158, 420], [118, 420]], 1.5), '#c9ccd4', 7);
  s += stroke(line(rand, [[138, 330], [138, 408]]), 4, '#8f94a1');
  s += shape(closed(rand, [[140, 340], [122, 270], [140, 200], [200, 150], [240, 110], [232, 70], [252, 56], [262, 70], [270, 120], [235, 180], [200, 215], [170, 270], [170, 340]], 2), '#d4203a', 9);
  s += shape(closed(rand, [[196, 56], [250, 8], [305, 62], [270, 76], [252, 140], [232, 76]], 1.5), '#d4203a', 9);
  s += stroke(line(rand, [[152, 300], [150, 250], [180, 205]]), 5, '#8a1226');
  return s;
}

/**
 * id, draw fn, seed, size, lens.json fields. `anchor` is pixels in the image; `faceOval` replaces it for wraps.
 * Order is the order they are listed in lens.json.
 */
const ITEMS = [
  ['witch_hat', witchHat, 21, [512, 470], { anchor: [256, 400], widthPerFace: 1.6, note: 'hat: base centre of the brim sits on the forehead top (landmark 10), rotates with the face roll' }],
  ['clip_broom', broomClip, 22, [360, 430], { anchor: [180, 215], widthPerFace: 0.55, note: 'broom clip on the hair above the screen-left temple, rotates with roll' }],
  ['pumpkin_stem', pumpkinStem, 23, [320, 290], { anchor: [160, 262], widthPerFace: 0.4, note: 'hat: stem base sits on the forehead top, rotates with roll' }],
  ['bone_collar', boneCollar, 24, [512, 270], { anchor: [256, 32], note: 'same placement as vampire_collar: anchor just under the chin, width from shoulders' }],
  ['mummy_wrap', mummyWrap, 25, [512, 420], { faceOval: { cx: 256, cy: 200, w: 180, h: 230 }, note: 'same placement as ghost_hood: faceOval fitted to the face oval, rotates with roll' }],
  ['mummy_bandage', mummyBandage, 26, [420, 150], { anchor: [210, 75], widthPerFace: 1.0, note: 'bandage across the forehead, centred a little below the forehead top, rotates with roll' }],
  ['devil_horns', devilHorns, 27, [512, 300], { anchor: [256, 275], widthPerFace: 1.2, note: 'hat: horn base centre sits on the forehead top, rotates with roll' }],
  ['clip_tail', clipTail, 28, [320, 430], { anchor: [136, 330], widthPerFace: 0.5, note: 'pointy tail clip on the hair above the screen-right temple, rotates with roll' }],
];

/** costume id -> items and paint (paint ids come from src/lens/paint.ts). */
const COSTUMES = {
  witch: { items: ['witch_hat', 'clip_broom'], paint: 'witch' },
  pumpkin: { items: ['pumpkin_stem'], paint: 'pumpkin' },
  skeleton: { items: ['bone_collar'], paint: 'skeleton' },
  mummy: { items: ['mummy_wrap', 'mummy_bandage'] },
  devil: { items: ['devil_horns', 'clip_tail'], paint: 'devil' },
};

const manifestPath = join(LENS, 'lens.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
for (const [id, draw, seed, [w, h], fields] of ITEMS) {
  const png = toPng(svgDoc(draw(rng(seed)), w, h), w);
  writeFileSync(join(LENS, `${id}.png`), png);
  console.log(`assets/lens/${id}.png ${png.length} bytes`);
  manifest.items[id] = { file: `lens/${id}.png`, size: [w, h], ...fields };
}
manifest.skins = { ...manifest.skins };
manifest.paints = {};
for (const [id, c] of Object.entries(COSTUMES)) {
  manifest.skins[id] = c.items;
  if (c.paint) manifest.paints[id] = c.paint;
}
manifest.notes = `${manifest.notes.split(' Extra costumes')[0]} Extra costumes (lens only, generated by scripts/gen-costumes.mjs): witch = witch_hat + clip_broom; pumpkin = pumpkin_stem; skeleton = bone_collar; mummy = mummy_wrap + mummy_bandage; devil = devil_horns + clip_tail. "paints" maps a costume to the face paint it selects.`;
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 1)}\n`);
