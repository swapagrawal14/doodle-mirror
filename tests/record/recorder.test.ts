import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../../src/config';
import { Recorder, clipFilename, extensionForMime, pickMimeType, pickRecordSource, remainingSeconds } from '../../src/record/recorder';

describe('pickMimeType', () => {
  it('prefers vp9, then vp8, then mp4', () => {
    expect(pickMimeType(() => true)).toBe('video/webm;codecs=vp9,opus');
    expect(pickMimeType((m) => !m.includes('vp9'))).toBe('video/webm;codecs=vp8,opus');
    expect(pickMimeType((m) => m === 'video/mp4')).toBe('video/mp4');
  });
  it('returns null when nothing is supported', () => {
    expect(pickMimeType(() => false)).toBeNull();
  });
});

describe('clip naming and countdown', () => {
  it('names clips doodle-mirror-<timestamp> with the right extension', () => {
    const d = new Date('2025-12-04T09:08:07.123Z');
    expect(clipFilename(d, 'video/webm;codecs=vp9,opus')).toBe('doodle-mirror-2025-12-04-09-08-07.webm');
    expect(clipFilename(d, 'video/mp4')).toMatch(/^doodle-mirror-.*\.mp4$/);
    expect(extensionForMime('video/mp4;codecs=avc1')).toBe('mp4');
    expect(extensionForMime('video/webm')).toBe('webm');
  });
  it('counts down from 30 s and stops at 0', () => {
    expect(remainingSeconds(0)).toBe(CONFIG.RECORD_MAX_SECONDS);
    expect(remainingSeconds(1)).toBe(30);
    expect(remainingSeconds(1001)).toBe(29);
    expect(remainingSeconds(29_999)).toBe(1);
    expect(remainingSeconds(30_000)).toBe(0);
    expect(remainingSeconds(99_000)).toBe(0);
  });
});

describe('pickRecordSource', () => {
  it('records the lens composite in lens mode and the rig stage in puppet mode', () => {
    expect(pickRecordSource('lens', 'lensCanvas', 'stageCanvas')).toBe('lensCanvas');
    expect(pickRecordSource('puppet', 'lensCanvas', 'stageCanvas')).toBe('stageCanvas');
  });
});

describe('Recorder audio routing', () => {
  const tracks = (): { stop: ReturnType<typeof vi.fn> }[] => [{ stop: vi.fn() }];

  function setup(opts: { recorderThrows?: boolean } = {}) {
    const micTracks = tracks();
    const mic = { getAudioTracks: () => micTracks, getTracks: () => micTracks } as unknown as MediaStream;
    const added: unknown[] = [];
    const stream = { addTrack: (t: unknown) => added.push(t), getTracks: () => [] } as unknown as MediaStream;
    let onstop: (() => void) | null = null;
    class FakeMediaRecorder {
      state = 'inactive';
      ondataavailable: unknown = null;
      constructor() {
        if (opts.recorderThrows) throw new Error('boom');
      }
      set onstop(fn: () => void) {
        onstop = fn;
      }
      start(): void {
        this.state = 'recording';
      }
      stop(): void {
        this.state = 'inactive';
        onstop?.();
      }
      static isTypeSupported = (): boolean => true;
    }
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => mic } });
    vi.stubGlobal('window', { setInterval: () => 1, clearInterval: () => undefined });
    const canvas = { captureStream: () => stream } as unknown as HTMLCanvasElement;
    return { canvas, micTracks, added };
  }

  afterEach(() => vi.unstubAllGlobals());

  it('muxes the raw mic when no router wants the audio', async () => {
    const { canvas, micTracks, added } = setup();
    const rec = new Recorder(canvas);
    const router = { wants: () => false, attach: vi.fn(), detach: vi.fn() };
    rec.audioRouter = router;
    await rec.start(() => undefined, () => undefined);
    expect(router.attach).not.toHaveBeenCalled();
    expect(added).toEqual(micTracks);
    rec.stop();
    expect(router.detach).not.toHaveBeenCalled();
  });

  it('muxes the router output and detaches on stop when it wants the audio', async () => {
    const { canvas, micTracks, added } = setup();
    const rec = new Recorder(canvas);
    const processed = { getAudioTracks: () => ['p1'] } as unknown as MediaStream;
    const router = { wants: () => true, attach: vi.fn(() => processed), detach: vi.fn() };
    rec.audioRouter = router;
    await rec.start(() => undefined, () => undefined);
    expect(router.attach).toHaveBeenCalledOnce();
    expect(added).toEqual(['p1']);
    expect(added).not.toEqual(micTracks);
    rec.stop();
    expect(router.detach).toHaveBeenCalledOnce();
  });

  it('detaches the router and stops the mic when the MediaRecorder constructor throws', async () => {
    const { canvas, micTracks } = setup({ recorderThrows: true });
    const rec = new Recorder(canvas);
    const router = { wants: () => true, attach: vi.fn(() => null), detach: vi.fn() };
    rec.audioRouter = router;
    await expect(rec.start(() => undefined, () => undefined)).rejects.toThrow('boom');
    expect(router.detach).toHaveBeenCalledOnce();
    expect(micTracks[0].stop).toHaveBeenCalled();
  });
});
