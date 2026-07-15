// ============================================================
// Client-side OCR for uploaded offer letter images (and scanned PDFs)
// ============================================================
// Runs entirely in the browser using tesseract.js. Worker, WASM core, and
// English training data are all self-hosted under /public/ocr/ (copied
// from node_modules at install time — see scripts/copy-ocr-assets.mjs) so
// this doesn't depend on a third-party CDN at runtime, consistent with the
// rest of this project's keyless/self-hosted approach.
//
// OCR is meaningfully slower and less reliable than real text extraction:
// a clean, born-digital PDF or .txt file should always be preferred when
// available. This exists specifically for the common real-world case of a
// photographed or screenshotted offer letter, where there is no extractable
// text at all otherwise.

export interface OcrResult {
  text: string;
  confidence: number; // 0-100, tesseract's own average confidence score
  isLikelyUnreadable: boolean; // true if OCR found ~nothing or had very low confidence
}

export async function extractTextFromImage(
  file: File,
  onProgress?: (status: string, progress: number) => void
): Promise<OcrResult> {
  const Tesseract = await import('tesseract.js');

  const worker = await Tesseract.createWorker('eng', 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/',
    langPath: '/ocr/',
    gzip: true,
    logger: (m) => {
      if (onProgress && m.status && typeof m.progress === 'number') {
        onProgress(m.status, m.progress);
      }
    },
  });

  try {
    const { data } = await worker.recognize(file);
    const text = data.text.replace(/\s+/g, ' ').trim();
    const confidence = data.confidence ?? 0;

    // Low confidence + very little text usually means a blurry photo, a
    // non-text image, or a handwriting-heavy document Tesseract can't
    // reliably read — flag it rather than silently analyzing noise.
    const isLikelyUnreadable = text.length < 30 || confidence < 35;

    return { text, confidence, isLikelyUnreadable };
  } finally {
    await worker.terminate();
  }
}

export function isImageFile(file: File): boolean {
  return (
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    /\.(jpe?g|png|webp)$/i.test(file.name)
  );
}
