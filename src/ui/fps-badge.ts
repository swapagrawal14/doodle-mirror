import { CONFIG } from '../config';
import { FpsMeter } from '../tracking/fps-meter';

export interface BadgeInfo {
  renderFps: number;
  detectFps: number;
  resScale: number;
  width: number;
  height: number;
  delegate: string;
}

export function formatBadge(i: BadgeInfo): string {
  return (
    `render ${i.renderFps.toFixed(0)} fps\n` +
    `detect ${i.detectFps.toFixed(0)} fps\n` +
    `res ${i.resScale.toFixed(2)}x  ${i.width}x${i.height}\n` +
    `delegate ${i.delegate}`
  );
}

export interface FpsBadge {
  /** Call once per drawn frame. */
  renderTick(nowMs: number): void;
  /** Call once per detection pass. */
  detectTick(nowMs: number): void;
  /** Throttled to 4 updates per second. */
  update(nowMs: number, resScale: number, width: number, height: number, delegate: string): void;
}

const UPDATE_EVERY_MS = 250;

/** Debug badge (top right). Returns null unless `?debug=1` is on, so normal sessions create no element. */
export function createFpsBadge(parent: HTMLElement, enabled: boolean): FpsBadge | null {
  if (!enabled) return null;
  const el = document.createElement('pre');
  el.className = 'fps-badge';
  el.setAttribute('aria-hidden', 'true');
  parent.appendChild(el);
  const render = new FpsMeter(CONFIG.DEBUG_FPS_EMA);
  const detect = new FpsMeter(CONFIG.DEBUG_FPS_EMA);
  const info: BadgeInfo = { renderFps: 0, detectFps: 0, resScale: 1, width: 0, height: 0, delegate: '-' };
  let last = 0;
  return {
    renderTick: (now) => render.tick(now),
    detectTick: (now) => detect.tick(now),
    update(now, resScale, width, height, delegate) {
      if (now - last < UPDATE_EVERY_MS) return;
      last = now;
      info.renderFps = render.fps;
      info.detectFps = detect.fps;
      info.resScale = resScale;
      info.width = width;
      info.height = height;
      info.delegate = delegate;
      el.textContent = formatBadge(info);
    },
  };
}
