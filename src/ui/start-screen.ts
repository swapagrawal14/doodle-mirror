export interface StartScreen {
  /** Resolves when the user presses "Start mirror". */
  onStart(handler: () => void): void;
  /** Called with the video file the user picked instead of using the camera. */
  onVideoFile(handler: (file: File) => void): void;
  showLoading(): void;
  /** Shows a message. With `retry` a "Try again" button appears next to the video file button. */
  showMessage(text: string, retry?: boolean): void;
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
    <button type="button" class="chip start-file" aria-label="Use a video file instead of the camera">Use a video file</button>
    <input type="file" class="start-file-input" accept="video/*" hidden />
    <button type="button" class="chip start-retry" aria-label="Try the camera again" hidden>Try again</button>
    <p class="start-status" role="status" aria-live="polite"></p>
  `;
  const button = root.querySelector<HTMLButtonElement>('.start-button');
  const status = root.querySelector<HTMLElement>('.start-status');
  if (!button || !status) throw new Error('start screen markup is broken');
  const fileButton = root.querySelector<HTMLButtonElement>('.start-file');
  const fileInput = root.querySelector<HTMLInputElement>('.start-file-input');
  if (!fileButton || !fileInput) throw new Error('start screen markup is broken');
  const retryButton = root.querySelector<HTMLButtonElement>('.start-retry');
  if (!retryButton) throw new Error('start screen markup is broken');
  fileButton.addEventListener('click', () => fileInput.click());
  parent.appendChild(root);

  return {
    onStart(handler) {
      button.addEventListener('click', handler);
      retryButton.addEventListener('click', handler);
    },
    onVideoFile(handler) {
      fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        fileInput.value = '';
        if (file) handler(file);
      });
    },
    showLoading() {
      button.disabled = true;
      fileButton.disabled = true;
      retryButton.disabled = true;
      retryButton.hidden = true;
      status.className = 'start-status loading';
      status.textContent = 'Summoning your doodle twin...';
    },
    showMessage(text, retry = false) {
      status.className = 'start-status error';
      status.textContent = text;
      retryButton.hidden = !retry;
    },
    reset() {
      button.disabled = false;
      fileButton.disabled = false;
      retryButton.disabled = false;
    },
    hide() {
      root.remove();
    },
  };
}
