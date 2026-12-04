/**
 * Resolves in a later macrotask, so a pending requestAnimationFrame render can run first. Uses one MessageChannel
 * (no clamped timer delay); falls back to setTimeout where it is missing. At most one wait is in flight per call site
 * order, waiters are resolved in order.
 */
let channel: MessageChannel | null = null;
const waiting: Array<() => void> = [];

export function yieldToRender(): Promise<void> {
  if (typeof MessageChannel === 'undefined') return new Promise((resolve) => setTimeout(resolve, 0));
  if (!channel) {
    channel = new MessageChannel();
    channel.port1.onmessage = (): void => {
      waiting.shift()?.();
    };
  }
  const port = channel.port2;
  return new Promise((resolve) => {
    waiting.push(resolve);
    port.postMessage(0);
  });
}

/** Resolves after the next paint (a rAF then a macrotask), or after 100 ms where rAF is paused (hidden tab). */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      resolve();
    };
    setTimeout(finish, 100);
    requestAnimationFrame(() => setTimeout(finish, 0));
  });
}
