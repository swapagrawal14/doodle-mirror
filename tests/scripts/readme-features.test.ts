import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildFeatureList, replaceFeatures, specSummary, specTitle, START, END } from '../../scripts/lib/readme-features.mjs';

describe('readme features', () => {
  it('builds title and first sentence from a spec', () => {
    const md = '# Air Doodle: requirements\n\nDraw in the air with your finger. More text.\n\n1. **Pen.** x';
    expect(specTitle('air-doodle', md)).toBe('Air Doodle');
    expect(specSummary(md)).toBe('Draw in the air with your finger.');
  });
  it('uses the folder name for a generic heading and strips list markers', () => {
    const md = '# Requirements Document\n\n## Introduction\n\n1. **Runway mode.** A show.';
    expect(specTitle('doodle-mirror', md)).toBe('Doodle Mirror');
    expect(specSummary(md)).toBe('Runway mode. A show.');
  });
  it('sorts by folder name and is deterministic', () => {
    const a = { dir: 'b-spec', requirements: '# B: requirements\n\nSecond.' };
    const b = { dir: 'a-spec', requirements: '# A: requirements\n\nFirst.' };
    const list = buildFeatureList([a, b]);
    expect(list).toBe(buildFeatureList([b, a]));
    expect(list.split('\n')[0]).toContain('**A**');
  });
  it('replaces only the marked block and is idempotent', () => {
    const readme = `top\n${START}\nold\n${END}\nbottom`;
    const once = replaceFeatures(readme, '- new');
    expect(once).toBe(`top\n${START}\n- new\n${END}\nbottom`);
    expect(replaceFeatures(once, '- new')).toBe(once);
    expect(() => replaceFeatures('no markers', 'x')).toThrow();
  });
  it('README documents every flag read in src', () => {
    const readme = readFileSync('README.md', 'utf8');
    for (const f of ['air', 'paint', 'costumes', 'fx', 'booth', 'voice', 'sfx', 'runway', 'src', 'onboarding', 'lowpower']) {
      expect(readme).toContain(`\`?${f}=`);
    }
  });
});
