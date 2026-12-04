// Verifies assets/lens/lens.json against the files in assets/. Exits 1 with a message per problem.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLens, pngSizeFromBuffer } from './lib/lens-check.mjs';

const assets = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const read = (rel) => {
  try {
    return readFileSync(join(assets, rel));
  } catch {
    return null;
  }
};

const raw = read('lens/lens.json');
if (!raw) {
  console.error('check:lens FAILED: assets/lens/lens.json not found');
  process.exit(1);
}
const problems = checkLens(JSON.parse(raw.toString('utf8')), {
  pngSize: (file) => pngSizeFromBuffer(read(file)),
  paintFile: (paint) => `lens/paint/${paint}.png`,
});

if (problems.length > 0) {
  console.error(`check:lens FAILED (${problems.length} problem${problems.length === 1 ? '' : 's'}):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('check:lens OK');
