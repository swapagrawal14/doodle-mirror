import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { EXTRA_COSTUMES } from '../../src/lens/costumes';
import { cardOpacity, poofTimes, RUNWAY_TITLES, runwayFrame, runwayOrder, slotSeconds } from '../../src/runway/timeline';

describe('runway timeline', () => {
  const ids = runwayOrder();
  it('visits every core and extra costume, each with a title', () => {
    expect(ids.slice(0, 3)).toEqual(['default', 'vampire', 'ghost']);
    for (const e of EXTRA_COSTUMES) expect(ids).toContain(e.id);
    for (const id of ids) expect(RUNWAY_TITLES[id]?.title).toBeTruthy();
  });
  it('lasts 30 seconds in equal slots', () => {
    expect(CONFIG.RUNWAY_TOTAL_S).toBe(30);
    expect(slotSeconds(ids.length) * ids.length).toBeCloseTo(30);
    expect(runwayFrame(29.99, ids).done).toBe(false);
    expect(runwayFrame(30, ids).done).toBe(true);
    expect(runwayFrame(30, ids).index).toBe(ids.length - 1);
  });
  it('poofs at the start of every slot', () => {
    const p = poofTimes(ids.length);
    expect(p).toHaveLength(ids.length);
    expect(p[0]).toBe(0);
    expect(p[1]).toBeCloseTo(30 / ids.length);
    for (let i = 0; i < p.length; i++) expect(runwayFrame(p[i] + 0.001, ids).index).toBe(i);
  });
  it('picks costume and card by time', () => {
    const slot = 30 / ids.length;
    expect(runwayFrame(0.2, ids).id).toBe('default');
    expect(runwayFrame(slot + 1, ids).id).toBe('vampire');
    expect(runwayFrame(slot * 3 + 1, ids).title).toBe(RUNWAY_TITLES[ids[3]].title);
    expect(runwayFrame(slot * 3 + 1, ids).counter).toBe(`Look 4 of ${ids.length}`);
    expect(runwayFrame(-5, ids).index).toBe(0);
  });
  it('fades the title card in, holds, fades out and hides it', () => {
    const slot = 3.75;
    expect(cardOpacity(0, slot)).toBe(0);
    expect(cardOpacity(0.2, slot)).toBeCloseTo(0.5);
    expect(cardOpacity(1.2, slot)).toBe(1);
    expect(cardOpacity(CONFIG.RUNWAY_CARD_S - 0.2, slot)).toBeCloseTo(0.5);
    expect(cardOpacity(CONFIG.RUNWAY_CARD_S + 0.1, slot)).toBe(0);
    expect(runwayFrame(slot + 1.2, ids).cardOpacity).toBeGreaterThan(0.9);
    expect(runwayFrame(30, ids).cardOpacity).toBe(0);
  });
  it('reports progress', () => {
    expect(runwayFrame(15, ids).progress).toBeCloseTo(0.5);
  });
});
