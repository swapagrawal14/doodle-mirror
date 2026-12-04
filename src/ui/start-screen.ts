export interface StartScreen {
  /** Resolves when the user presses "Start mirror". */
  onStart(handler: () => void): void;
  showLoading(): void;
  showMessage(text: string): void;
  /** Re-enables the button after a failure. */
  reset(): void;
  hide(): void;
}

/** Panel over the stage (which shows the idle character) with the privacy line and the start button. Camera is requested only on click. */
export function createStartScreen(parent: HTMLElement): StartScreen {
  const root = document.createElement('div');
  root.className = 'start-screen';
  root.innerHTML = `
    <h1>Doodle Mirror</h1>
    <p class="tagline">Strike a pose, mortal.</p>
    <p class="privacy">Everything stays on your device.</p>
    <button type="button" class="start-button" aria-label="Start mirror">Start mirror</button>
    <p class="start-status" role="status" aria-live="polite"></p>
  `;
  const button = root.querySelector<HTMLButtonElement>('.start-button');
  const status = root.querySelector<HTMLElement>('.start-status');
  if (!button || !status) throw new Error('start screen markup is broken');
  parent.appendChild(root);

  return {
    onStart(handler) {
      button.addEventListener('click', handler);
    },
    showLoading() {
      button.disabled = true;
      status.className = 'start-status loading';
      status.textContent = 'Summoning your doodle twin...';
    },
    showMessage(text) {
      status.className = 'start-status error';
      status.textContent = text;
    },
    reset() {
      button.disabled = false;
    },
    hide() {
      root.remove();
    },
  };
}
