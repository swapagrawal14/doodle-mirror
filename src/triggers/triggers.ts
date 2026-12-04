import { CONFIG } from '../config';
import { pinchRatio } from '../air/pinch';
import { BlinkDetector } from './blink';
import { LevelTrigger, bs, browRaise, smileAmount } from './level';
import { WaveDetector, handX } from './wave';

/** What fired this frame. The same object is reused every call. */
export interface TriggerEvents {
  blink: boolean;
  breath: boolean;
  brows: boolean;
  smile: boolean;
  wave: boolean;
}

/** Runs the five detectors on tracker output. Pure and DOM-free. */
export class Triggers {
  readonly events: TriggerEvents = { blink: false, breath: false, brows: false, smile: false, wave: false };
  private readonly blinkD = new BlinkDetector();
  private readonly jaw = new LevelTrigger(CONFIG.FX_JAW_ON, CONFIG.FX_JAW_OFF, CONFIG.FX_JAW_COOLDOWN_MS);
  private readonly brow = new LevelTrigger(CONFIG.FX_BROW_ON, CONFIG.FX_BROW_OFF, CONFIG.FX_BROW_COOLDOWN_MS);
  private readonly smileD = new LevelTrigger(CONFIG.FX_SMILE_ON, CONFIG.FX_SMILE_OFF, CONFIG.FX_SMILE_COOLDOWN_MS);
  private readonly waveD = new WaveDetector();

  /**
   * `blendshapes` is the face blendshape map or null with no face. `hand` is the first hand's 21 landmarks or null.
   * `aspect` is the frame width over height (for the pinch ratio).
   */
  update(
    blendshapes: ReadonlyMap<string, number> | null,
    hand: ReadonlyArray<{ x: number; y: number }> | null,
    aspect: number,
    nowMs: number,
  ): TriggerEvents {
    const e = this.events;
    if (blendshapes) {
      e.blink = this.blinkD.update(bs(blendshapes, 'eyeBlinkLeft'), bs(blendshapes, 'eyeBlinkRight'), nowMs);
      e.breath = this.jaw.update(bs(blendshapes, 'jawOpen'), nowMs);
      e.brows = this.brow.update(browRaise(blendshapes), nowMs);
      e.smile = this.smileD.update(smileAmount(blendshapes), nowMs);
    } else {
      this.blinkD.reset();
      this.jaw.reset();
      this.brow.reset();
      this.smileD.reset();
      e.blink = e.breath = e.brows = e.smile = false;
    }
    // A pinch is the Air Doodle pen: never a wave.
    const pinching = hand !== null && pinchRatio(hand, aspect) < CONFIG.FX_WAVE_PINCH_BLOCK;
    e.wave = this.waveD.update(hand ? handX(hand) : null, pinching, nowMs);
    return e;
  }

  reset(): void {
    this.blinkD.reset();
    this.jaw.reset();
    this.brow.reset();
    this.smileD.reset();
    this.waveD.reset();
  }
}
