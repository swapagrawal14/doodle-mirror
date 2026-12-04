// Regenerates the feature list in README.md (between the features markers) from .kiro/specs/*/requirements.md.
// Usage: node scripts/gen-readme-features.mjs [--check]   (--check exits 1 when README.md is out of date)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFeatureList, replaceFeatures } from './lib/readme-features.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const specsDir = join(root, '.kiro', 'specs');
const readmePath = join(root, 'README.md');

const specs = readdirSync(specsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(specsDir, d.name, 'requirements.md')))
  .map((d) => ({ dir: d.name, requirements: readFileSync(join(specsDir, d.name, 'requirements.md'), 'utf8') }));

const current = readFileSync(readmePath, 'utf8');
const next = replaceFeatures(current, buildFeatureList(specs));

if (process.argv.includes('--check')) {
  if (next !== current) {
    console.error('README.md feature list is out of date. Run: npm run readme:features');
    process.exit(1);
  }
  console.log('readme:features up to date');
} else if (next !== current) {
  writeFileSync(readmePath, next);
  console.log(`README.md feature list updated (${specs.length} specs)`);
} else {
  console.log('README.md feature list already up to date');
}
