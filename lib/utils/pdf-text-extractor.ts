// ============================================================
// Client-side PDF text extraction for uploaded offer letters
// ============================================================
// Runs entirely in the browser (no server upload needed) using
// pdfjs-dist. The worker file is served as a static asset from
// /public/pdf.worker.min.mjs (copied from node_modules at build
// time — see package.json "postinstall" / scripts/copy-pdf-worker.mjs).

let workerConfigured = false;

// pdfjs-dist's internal code calls the brand-new (TC39 Stage 4, landing
// progressively through 2024-2025) Uint8Array.prototype.toHex/setFromHex
// methods. Older browser engines that haven't shipped them yet throw
// "toHex is not a function" the moment pdfjs-dist is imported. Polyfilling
// here keeps PDF upload working everywhere without pinning to a specific
// pdfjs-dist version.
function ensureUint8ArrayHexPolyfill() {
  const proto = Uint8Array.prototype as unknown as {
    toHex?: () => string;
    setFromHex?: (hex: string) => number;
  };
  if (typeof proto.toHex !== 'function') {
    proto.toHex = function (this: Uint8Array) {
      let hex = '';
      for (let i = 0; i < this.length; i++) {
        hex += this[i].toString(16).padStart(2, '0');
      }
      return hex;
    };
  }
  if (typeof proto.setFromHex !== 'function') {
    proto.setFromHex = function (this: Uint8Array, hex: string) {
      const len = Math.min(this.length, Math.floor(hex.length / 2));
      for (let i = 0; i < len; i++) {
        this[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
      }
      return len;
    };
  }
}

async function getPdfJs() {
  ensureUint8ArrayHexPolyfill();
  const pdfjs = await import('pdfjs-dist');
  if (!workerConfigured) {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    workerConfigured = true;
  }
  return pdfjs;
}

export interface PdfExtractionResult {
  text: string;
  pageCount: number;
  isLikelyScanned: boolean; // true if text extraction found ~nothing (image-only PDF)
}

export async function extractTextFromPdf(file: File): Promise<PdfExtractionResult> {
  const pdfjs = await getPdfJs();
  const arrayBuffer = await file.arrayBuffer();

  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const pageCount = pdf.numPages;

  const pageTexts: string[] = [];
  for (let i = 1; i <= pageCount; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ');
    pageTexts.push(pageText);
  }

  const text = pageTexts.join('\n\n').replace(/\s+/g, ' ').trim();

  // Scanned/image-only PDFs produce almost no extractable text even though
  // they have pages. Flag this so the UI can fall back to OCR instead of
  // silently analyzing an (almost) empty string.
  const isLikelyScanned = text.length < 20 * pageCount;

  return { text, pageCount, isLikelyScanned };
}

// Renders each PDF page to a PNG blob, for OCR fallback when a PDF has no
// extractable text (i.e. it's a scan/photo embedded in a PDF wrapper rather
// than a born-digital document). Capped at a handful of pages — offer
// letters are short, and OCR-ing a long scanned document client-side would
// be slow enough to feel broken.
const MAX_OCR_PAGES = 5;

export async function renderPdfPagesToImages(file: File): Promise<Blob[]> {
  const pdfjs = await getPdfJs();
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const pageCount = Math.min(pdf.numPages, MAX_OCR_PAGES);

  const blobs: Blob[] = [];
  for (let i = 1; i <= pageCount; i++) {
    const page = await pdf.getPage(i);
    // Render at 2x scale for better OCR accuracy on small/dense text.
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const context = canvas.getContext('2d');
    if (!context) continue;

    await page.render({ canvasContext: context, viewport, canvas }).promise;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (blob) blobs.push(blob);
  }
  return blobs;
}
