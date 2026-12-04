import { POSE_IDS, type PoseId, type Viseme } from '../assets/manifest';
import type { PoseScores } from '../pose/classifier';
import type { TrackingResult } from '../tracking/types';

export interface DebugInfo {
  result: TrackingResult;
  scores: PoseScores;
  pose: PoseId;
  ear: number;
  viseme: Viseme;
  aspect: number;
  delegate: string;
}

export interface DebugOverlay {
  readonly visible: boolean;
  toggle(): void;
  update(info: DebugInfo): void;
  /** Re-aligns the overlay with the stage after a resize. */
  align(): void;
  /** Points the overlay at another canvas (the lens output) and re-aligns. */
  setTarget(target: HTMLCanvasElement): void;
  /** Adds a titled group of range sliders to the debug panel (hidden with it, never recorded). */
  addSliders(title: string, sliders: SliderDef[]): void;
}

export interface SliderDef {
  label: string;
  min: number;
  max: number;
  step: number;
  get(): number;
  set(value: number): void;
}

/** Drawn on its own canvas over the stage, so it is never part of a recording. */
export function createDebugOverlay(parent: HTMLElement, initialStage: HTMLCanvasElement): DebugOverlay {
  let stage = initialStage;
  const canvas = document.createElement('canvas');
  canvas.className = 'debug-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const panel = document.createElement('pre');
  panel.className = 'debug-panel';
  panel.setAttribute('aria-label', 'Debug info');
  const controls = document.createElement('div');
  controls.className = 'debug-controls';
  controls.setAttribute('aria-label', 'Debug sliders');
  canvas.hidden = panel.hidden = controls.hidden = true;
  parent.append(canvas, panel, controls);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');

  let visible = false;
  let lastText = 0;

  const align = (): void => {
    const r = stage.getBoundingClientRect();
    canvas.style.left = `${r.left}px`;
    canvas.style.top = `${r.top}px`;
    canvas.style.width = `${r.width}px`;
    canvas.style.height = `${r.height}px`;
    canvas.width = Math.max(1, Math.round(r.width));
    canvas.height = Math.max(1, Math.round(r.height));
  };
  window.addEventListener('resize', () => visible && align());

  const dots = (lm: { x: number; y: number }[], n: number, w: number, h: number, ox: number, oy: number, color: string): void => {
    ctx.fillStyle = color;
    for (let i = 0; i < n; i++) ctx.fillRect(ox + lm[i].x * w - 1.5, oy + lm[i].y * h - 1.5, 3, 3);
  };

  return {
    get visible() {
      return visible;
    },
    toggle() {
      visible = !visible;
      canvas.hidden = panel.hidden = controls.hidden = !visible;
      if (visible) align();
    },
    align,
    setTarget(target) {
      stage = target;
      if (visible) align();
    },
    addSliders(title, sliders) {
      const head = document.createElement('div');
      head.textContent = title;
      controls.append(head);
      for (const def of sliders) {
        const row = document.createElement('label');
        const name = document.createElement('span');
        const out = document.createElement('output');
        const input = document.createElement('input');
        input.type = 'range';
        input.min = String(def.min);
        input.max = String(def.max);
        input.step = String(def.step);
        input.value = String(def.get());
        const show = (): void => {
          out.textContent = Number(input.value).toFixed(2);
        };
        input.addEventListener('input', () => {
          def.set(Number(input.value));
          show();
        });
        name.textContent = def.label;
        show();
        row.append(name, input, out);
        controls.append(row);
      }
    },
    update(info) {
      if (!visible) return;
      // Landmarks are normalised to the video frame, so draw them in a box with the video's aspect ratio.
      const w = canvas.width;
      const h = Math.min(canvas.height, w / info.aspect);
      const oy = (canvas.height - h) / 2;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const r = info.result;
      if (r.hasPose) dots(r.pose, r.pose.length, w, h, 0, oy, '#ffd93d');
      for (let i = 0; i < r.handCount; i++) dots(r.hands[i].landmarks, r.hands[i].landmarks.length, w, h, 0, oy, '#ff2e93');
      if (r.hasFace) dots(r.face.landmarks, r.face.landmarks.length, w, h, 0, oy, 'rgba(120, 220, 255, 0.6)');

      const now = performance.now();
      if (now - lastText < 100) return;
      lastText = now;
      const lines = [`pose: ${info.pose}   delegate: ${info.delegate}`];
      for (const id of POSE_IDS) lines.push(`${id.padEnd(10)} ${'#'.repeat(Math.round(info.scores[id] * 20)).padEnd(20)} ${info.scores[id].toFixed(2)}`);
      lines.push(`EAR: ${Number.isNaN(info.ear) ? 'n/a' : info.ear.toFixed(3)}   viseme: ${info.viseme}`);
      panel.textContent = lines.join('\n');
    },
  };
}
