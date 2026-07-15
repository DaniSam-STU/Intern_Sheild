// Copies the pdf.js worker bundle into public/ so it can be served as a
// static asset. Runs automatically via the "postinstall" npm script,
// so it stays in sync even after a fresh `npm install` (e.g. on Vercel's
// build servers) without anyone needing to remember a manual step.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

const src = join(projectRoot, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs');
const destDir = join(projectRoot, 'public');
const dest = join(destDir, 'pdf.worker.min.mjs');

if (!existsSync(src)) {
  console.warn('[copy-pdf-worker] pdfjs-dist worker not found at', src, '— skipping. PDF offer-letter upload may not work.');
  process.exit(0);
}

if (!existsSync(destDir)) {
  mkdirSync(destDir, { recursive: true });
}

// pdfjs-dist's worker code calls the brand-new (TC39 Stage 4, landing
// progressively through 2024-2025) Uint8Array.prototype.toHex/setFromHex
// methods internally (e.g. for encrypted-PDF key derivation). Workers run
// in their own global scope, so a polyfill added on the main thread alone
// doesn't reach this code — it has to be injected into the worker script
// itself. This keeps PDF upload working on browser engines that haven't
// shipped those methods yet, without pinning to a specific pdfjs-dist version.
const HEX_POLYFILL = `
if (typeof Uint8Array.prototype.toHex !== "function") {
  Uint8Array.prototype.toHex = function () {
    let hex = "";
    for (let i = 0; i < this.length; i++) hex += this[i].toString(16).padStart(2, "0");
    return hex;
  };
}
if (typeof Uint8Array.prototype.setFromHex !== "function") {
  Uint8Array.prototype.setFromHex = function (hex) {
    const len = Math.min(this.length, Math.floor(hex.length / 2));
    for (let i = 0; i < len; i++) this[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
    return len;
  };
}
`;

const workerSource = readFileSync(src, 'utf8');
writeFileSync(dest, HEX_POLYFILL + workerSource);
console.log('[copy-pdf-worker] copied pdf.worker.min.mjs to public/ (with Uint8Array hex polyfill)');
