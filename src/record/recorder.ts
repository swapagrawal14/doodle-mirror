import { CONFIG } from '../config';

export interface Clip {
  blob: Blob;
  filename: string;
  mime: string;
  /** False when the mic was denied or unavailable. */
  hasAudio: boolean;
}

/** Preferred container and codec order (tech.md): webm vp9, webm vp8, then mp4 for Safari. */
export const MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
] as const;

/** First candidate the browser supports, or null. Pure apart from the injected support check. */
export function pickMimeType(isSupported: (mime: string) => boolean): string | null {
  return MIME_CANDIDATES.find((m) => isSupported(m)) ?? null;
}

export function extensionForMime(mime: string): 'webm' | 'mp4' {
  return mime.startsWith('video/mp4') ? 'mp4' : 'webm';
}

/** doodle-mirror-<timestamp>.<ext> */
export function clipFilename(date: Date, mime: string): string {
  const stamp = date.toISOString().replace(/\.\d+Z$/, '').replace(/[:T]/g, '-');
  return `doodle-mirror-${stamp}.${extensionForMime(mime)}`;
}

/** Whole seconds left on the countdown, never below 0. */
export function remainingSeconds(elapsedMs: number, maxSeconds: number = CONFIG.RECORD_MAX_SECONDS): number {
  return Math.max(0, Math.ceil(maxSeconds - elapsedMs / 1000));
}

/** Optional audio routing (Monster voice). When absent or not wanted, the raw mic tracks are muxed as before. */
export interface AudioRouter {
  wants(): boolean;
  /** Returns the stream to mux (processed mic plus sfx). */
  attach(mic: MediaStream | null): MediaStream | null;
  /** Called once the recording ends. Releases the graph and stops the mic. */
  detach(): void;
}

export type AppMode = 'lens' | 'puppet';

/** The canvas to record: the lens composite in lens mode, the rig stage in puppet mode. */
export function pickRecordSource<T>(mode: AppMode, lens: T, stage: T): T {
  return mode === 'lens' ? lens : stage;
}

/**
 * Records one canvas plus optional mic audio. The canvas is the lens composite (doodled person, background and
 * costume pieces, never the raw webcam image) or the rig stage; `canvas` can be switched between recordings.
 */
export class Recorder {
  private recorder: MediaRecorder | null = null;
  private timer = 0;
  private chunks: Blob[] = [];

  /** Set by main.ts when the Monster voice feature exists. Null keeps the original behaviour. */
  audioRouter: AudioRouter | null = null;

  constructor(public canvas: HTMLCanvasElement) {}

  static isSupported(): boolean {
    return typeof MediaRecorder !== 'undefined' && pickMimeType((m) => MediaRecorder.isTypeSupported(m)) !== null;
  }

  get recording(): boolean {
    return this.recorder !== null && this.recorder.state === 'recording';
  }

  /** Starts recording. Resolves with whether audio is included. Falls back to silent video if the mic is denied. */
  async start(onTick: (remainingS: number) => void, onClip: (clip: Clip) => void): Promise<{ audio: boolean }> {
    const mime = pickMimeType((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) throw new Error('Recording is not supported in this browser');

    let mic: MediaStream | null = null;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      console.warn('Microphone unavailable, recording without audio', err);
    }
    const stream = this.canvas.captureStream(CONFIG.RECORD_FPS);
    const router = this.audioRouter?.wants() ? this.audioRouter : null;
    if (router) {
      const processed = router.attach(mic);
      if (processed) for (const track of processed.getAudioTracks()) stream.addTrack(track);
    } else if (mic) for (const track of mic.getAudioTracks()) stream.addTrack(track);

    this.chunks = [];
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    } catch (err) {
      // Release the mic and the audio graph, or the mic stays open with no recording.
      router?.detach();
      for (const track of stream.getTracks()) track.stop();
      if (mic) for (const track of mic.getTracks()) track.stop();
      throw err;
    }
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    recorder.onstop = () => {
      window.clearInterval(this.timer);
      for (const track of stream.getTracks()) track.stop();
      this.recorder = null;
      router?.detach();
      onClip({
        blob: new Blob(this.chunks, { type: mime }),
        filename: clipFilename(new Date(), mime),
        mime,
        hasAudio: mic !== null,
      });
      this.chunks = [];
    };
    this.recorder = recorder;
    recorder.start(1000);

    const startedAt = performance.now();
    onTick(CONFIG.RECORD_MAX_SECONDS);
    this.timer = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      onTick(remainingSeconds(elapsed));
      if (elapsed >= CONFIG.RECORD_MAX_SECONDS * 1000) this.stop();
    }, 250);
    return { audio: mic !== null };
  }

  stop(): void {
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
  }
}
