import { describe, expect, it } from 'vitest';
import { formatBadge } from '../../src/ui/fps-badge';

describe('formatBadge', () => {
  it('lists render fps, detect fps, res scale, output size and delegate', () => {
    const text = formatBadge({ renderFps: 29.6, detectFps: 14.2, resScale: 0.875, width: 1120, height: 630, delegate: 'GPU' });
    expect(text).toContain('render 30 fps');
    expect(text).toContain('detect 14 fps');
    expect(text).toContain('0.88x');
    expect(text).toContain('1120x630');
    expect(text).toContain('GPU');
  });

  it('adds yaw and pitch only when given', () => {
    const base = { renderFps: 30, detectFps: 30, resScale: 1, width: 10, height: 10, delegate: 'GPU' };
    expect(formatBadge(base)).not.toContain('yaw');
    expect(formatBadge({ ...base, yawDeg: 12.4, pitchDeg: -7.6 })).toContain('yaw 12  pitch -8');
  });
});
