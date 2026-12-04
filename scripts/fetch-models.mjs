// Downloads MediaPipe model files and copies the tasks-vision WASM into public/
// so the deployed site makes no third-party requests at runtime.
import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const modelsDir = join(root, 'public/models');
const wasmDir = join(root, 'public/wasm');

const BASE = 'https://storage.googleapis.com/mediapipe-models';
const MODELS = {
  'face_landmarker.task': `${BASE}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
  'hand_landmarker.task': `${BASE}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
  'pose_landmarker_lite.task': `${BASE}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`,
  'selfie_multiclass_256x256.tflite': `${BASE}/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite`,
};

mkdirSync(modelsDir, { recursive: true });
mkdirSync(wasmDir, { recursive: true });

const wasmSrc = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
if (!existsSync(wasmSrc)) {
  throw new Error(`Missing ${wasmSrc}. Run "npm install" first.`);
}
cpSync(wasmSrc, wasmDir, { recursive: true });
console.log('Copied tasks-vision WASM to public/wasm');

for (const [name, url] of Object.entries(MODELS)) {
  const dest = join(modelsDir, name);
  if (existsSync(dest) && statSync(dest).size > 0) {
    console.log(`Cached ${name}`);
    continue;
  }
  console.log(`Downloading ${name}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download ${url}: HTTP ${res.status}`);
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}
console.log('Models ready in public/models');
