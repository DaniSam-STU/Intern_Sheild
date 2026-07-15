// Copies the tesseract.js worker, WASM core, and English training data into
// public/ocr/ so OCR can run entirely client-side without depending on a
// third-party CDN at runtime (consistent with this project's preference for
// self-hosted, keyless dependencies — see README "Local Development").
//
// Runs automatically via the "postinstall" npm script, so it stays in sync
// even after a fresh `npm install` (e.g. on Vercel's build servers).
import { existsSync, mkdirSync, copyFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const destDir = join(projectRoot, 'public', 'ocr');

if (!existsSync(destDir)) {
  mkdirSync(destDir, { recursive: true });
}

const files = [
  {
    src: join(projectRoot, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js'),
    dest: join(destDir, 'worker.min.js'),
  },
  // tesseract.js's getCore.js auto-picks one of these based on SIMD support
  // (assumed true on all modern browser engines) and whether `lstmOnly` is
  // set (true by default in this project's usage) — copy both SIMD variants
  // so either path resolves correctly without having to hardcode which one
  // gets used.
  {
    src: join(projectRoot, 'node_modules', 'tesseract.js-core', 'tesseract-core-simd-lstm.wasm.js'),
    dest: join(destDir, 'tesseract-core-simd-lstm.wasm.js'),
  },
  {
    src: join(projectRoot, 'node_modules', 'tesseract.js-core', 'tesseract-core-simd-lstm.wasm'),
    dest: join(destDir, 'tesseract-core-simd-lstm.wasm'),
  },
  {
    src: join(projectRoot, 'node_modules', 'tesseract.js-core', 'tesseract-core-simd.wasm.js'),
    dest: join(destDir, 'tesseract-core-simd.wasm.js'),
  },
  {
    src: join(projectRoot, 'node_modules', 'tesseract.js-core', 'tesseract-core-simd.wasm'),
    dest: join(destDir, 'tesseract-core-simd.wasm'),
  },
  {
    // Pre-gzipped, as tesseract.js expects to fetch+gunzip it itself.
    src: join(projectRoot, 'node_modules', '@tesseract.js-data', 'eng', '4.0.0_best_int', 'eng.traineddata.gz'),
    dest: join(destDir, 'eng.traineddata.gz'),
  },
];

let allOk = true;
for (const { src, dest } of files) {
  if (!existsSync(src)) {
    console.warn('[copy-ocr-assets] missing', src, '— OCR (image/scanned-PDF offer letter upload) may not work.');
    allOk = false;
    continue;
  }
  copyFileSync(src, dest);
}

if (allOk) {
  console.log('[copy-ocr-assets] copied tesseract.js worker, WASM core, and eng.traineddata.gz to public/ocr/');
} else {
  console.warn('[copy-ocr-assets] completed with missing files — see warnings above.');
}
