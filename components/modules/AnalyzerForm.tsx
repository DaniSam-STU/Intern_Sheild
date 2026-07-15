'use client';
import { useState, useRef } from 'react';
import { AnalysisResult } from '@/types';
import ResultsDashboard from './ResultsDashboard';
import { extractTextFromPdf, renderPdfPagesToImages } from '@/lib/utils/pdf-text-extractor';
import { extractTextFromImage, isImageFile } from '@/lib/utils/ocr-extractor';

export default function AnalyzerForm() {
  const [url, setUrl] = useState('');
  const [offerText, setOfferText] = useState('');
  const [showOfferUpload, setShowOfferUpload] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState('');
  const [step, setStep] = useState('');
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [ocrProgress, setOcrProgress] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const STEPS = [
    'Checking website accessibility…',
    'Analyzing domain registration…',
    'Verifying SSL certificate…',
    'Checking contact authenticity…',
    'Scanning for scam keywords…',
    'Calculating trust score…',
  ];

  async function handleAnalyze() {
    if (!url.trim()) { setError('Please enter a company URL'); return; }
    setError('');
    setResult(null);
    setLoading(true);

    // Cycle through step messages for UX
    let si = 0;
    setStep(STEPS[0]);
    const stepInterval = setInterval(() => {
      si = Math.min(si + 1, STEPS.length - 1);
      setStep(STEPS[si]);
    }, 1500);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), offerLetterText: offerText || undefined }),
      });
      clearInterval(stepInterval);
      if (!res.ok) {
        const d = await res.json();
        setError(d.error ?? 'Analysis failed');
      } else {
        const data: AnalysisResult = await res.json();
        setResult(data);
        setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth' }), 200);
      }
    } catch {
      clearInterval(stepInterval);
      setError('Network error — please check your connection and try again.');
    } finally {
      setLoading(false);
      setStep('');
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileError('');
    setUploadedFileName('');
    setOcrProgress('');

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isTxt = file.type === 'text/plain' || file.name.toLowerCase().endsWith('.txt');
    const isImage = isImageFile(file);

    if (!isPdf && !isTxt && !isImage) {
      setFileError('Please upload a .pdf, .jpg, .png, or .txt file.');
      e.target.value = '';
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setFileError('File is too large (max 15MB).');
      e.target.value = '';
      return;
    }

    if (isTxt) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const text = ev.target?.result as string;
        setOfferText(text);
        setUploadedFileName(file.name);
      };
      reader.onerror = () => setFileError('Could not read this file. Try pasting the text instead.');
      reader.readAsText(file);
      return;
    }

    if (isImage) {
      await runOcr(file);
      e.target.value = '';
      return;
    }

    // PDF path
    setFileLoading(true);
    try {
      const { text, pageCount, isLikelyScanned } = await extractTextFromPdf(file);
      if (isLikelyScanned) {
        // No selectable text — this is a scan/photo embedded in a PDF
        // wrapper. Fall back to OCR on rendered page images rather than
        // making the user retype everything by hand.
        setOcrProgress('No text layer found — running OCR on the scanned pages…');
        const images = await renderPdfPagesToImages(file);
        if (images.length === 0) {
          setFileError(
            `This PDF (${pageCount} page${pageCount > 1 ? 's' : ''}) has no selectable text and couldn't be rendered for OCR. ` +
            'Please paste the offer letter text manually.'
          );
        } else {
          await runOcrOnImages(images, file.name);
        }
      } else {
        setOfferText(text);
        setUploadedFileName(file.name);
      }
    } catch (err) {
      setFileError(
        err instanceof Error && err.message.includes('password')
          ? 'This PDF is password-protected. Please remove the password or paste the text manually.'
          : 'Could not read this PDF. Try a different file or paste the text manually.'
      );
    } finally {
      setFileLoading(false);
      setOcrProgress('');
      e.target.value = ''; // allow re-selecting the same file
    }
  }

  async function runOcr(file: File) {
    setFileLoading(true);
    try {
      const { text, confidence, isLikelyUnreadable } = await extractTextFromImage(file, (status, progress) => {
        setOcrProgress(`${status}… ${Math.round(progress * 100)}%`);
      });
      if (isLikelyUnreadable) {
        setFileError(
          'Could not reliably read text from this image (it may be blurry, low-resolution, or mostly handwritten). ' +
          `OCR confidence was low (${Math.round(confidence)}%). Try a clearer photo/screenshot, or paste the text manually.`
        );
        if (text) setOfferText(text); // still surface whatever was found
      } else {
        setOfferText(text);
        setUploadedFileName(file.name);
      }
    } catch {
      setFileError('Could not process this image. Try a different file or paste the text manually.');
    } finally {
      setFileLoading(false);
      setOcrProgress('');
    }
  }

  async function runOcrOnImages(images: Blob[], originalFileName: string) {
    const texts: string[] = [];
    let minConfidence = 100;
    for (let i = 0; i < images.length; i++) {
      setOcrProgress(`Reading page ${i + 1} of ${images.length}…`);
      const file = new File([images[i]], `page-${i + 1}.png`, { type: 'image/png' });
      const { text, confidence } = await extractTextFromImage(file);
      texts.push(text);
      minConfidence = Math.min(minConfidence, confidence);
    }
    const combined = texts.join('\n\n').trim();
    if (combined.length < 30 || minConfidence < 35) {
      setFileError(
        `This scanned PDF's text was hard to read reliably (OCR confidence ${Math.round(minConfidence)}%). ` +
        'Please paste the offer letter text manually if possible, for a more accurate scan.'
      );
      if (combined) setOfferText(combined);
    } else {
      setOfferText(combined);
      setUploadedFileName(originalFileName);
    }
  }

  return (
    <section className="max-w-3xl mx-auto px-4 py-10">
      {/* ── Analyzer Card ── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <h2 className="text-lg font-bold text-slate-800 mb-1">
          🔍 Analyze a Company or Internship
        </h2>
        <p className="text-slate-500 text-sm mb-5">
          Enter the company website URL to scan. Optionally paste your offer letter text for deeper analysis.
        </p>

        {/* URL input */}
        <div className="flex gap-2 mb-4">
          <div className="flex-1 relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🌐</span>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
              placeholder="https://company-internship.com"
              className="w-full pl-9 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#00C9A7] focus:border-transparent"
            />
          </div>
          <button
            onClick={handleAnalyze}
            disabled={loading}
            className="px-5 py-3 bg-[#0D1B2A] text-white rounded-xl text-sm font-semibold hover:bg-[#1B4F72] transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
          >
            {loading ? 'Scanning…' : 'Scan Now'}
          </button>
        </div>

        {/* Offer letter toggle */}
        <button
          onClick={() => setShowOfferUpload(!showOfferUpload)}
          className="text-[#00C9A7] text-xs font-medium hover:underline mb-3 flex items-center gap-1"
        >
          <span>{showOfferUpload ? '▾' : '▸'}</span>
          {showOfferUpload ? 'Hide' : 'Add Offer Letter'} (optional — for deeper scan)
        </button>

        {showOfferUpload && (
          <div className="mb-4 space-y-2 fade-up">
            <div className="flex gap-2 items-center">
              <button
                onClick={() => fileRef.current?.click()}
                disabled={fileLoading}
                className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200 transition-colors disabled:opacity-60"
              >
                {fileLoading ? `⏳ ${ocrProgress || 'Reading…'}` : '📎 Upload .pdf, .jpg, .png, or .txt'}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".txt,text/plain,.pdf,application/pdf,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileUpload}
              />
              {uploadedFileName && !fileLoading && (
                <span className="text-xs text-slate-400">📄 {uploadedFileName}</span>
              )}
            </div>
            {fileLoading && ocrProgress && (
              <p className="text-xs text-slate-400">
                OCR can take 10–30 seconds the first time (downloading the recognition model) and on longer documents.
              </p>
            )}
            {fileError && (
              <div className="flex items-start gap-2 bg-orange-50 border border-orange-200 rounded-lg p-2.5 text-xs text-orange-700">
                <span>⚠️</span><span>{fileError}</span>
              </div>
            )}
            <textarea
              value={offerText}
              onChange={(e) => { setOfferText(e.target.value); setUploadedFileName(''); }}
              placeholder="Or paste your offer letter text here…"
              rows={4}
              className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00C9A7] resize-none font-mono"
            />
            {offerText && (
              <p className="text-xs text-[#00C9A7]">
                ✓ {offerText.length} characters loaded
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
            <span>⚠️</span><span>{error}</span>
          </div>
        )}

        {/* Example URLs */}
        <div className="flex flex-wrap gap-2 mt-4">
          <span className="text-xs text-slate-400">Try:</span>
          {['github.com', 'internshala.com', 'google.com'].map((ex) => (
            <button
              key={ex}
              onClick={() => setUrl(`https://${ex}`)}
              className="text-xs text-[#1B4F72] underline-offset-2 hover:underline"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {/* ── Scanning Overlay ── */}
      {loading && (
        <div className="mt-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center fade-up">
          <div className="scanning-pulse inline-flex items-center justify-center w-16 h-16 rounded-full bg-[#0D1B2A] mb-4 shadow-lg">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#00C9A7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <h3 className="font-semibold text-slate-800 mb-1">Analyzing…</h3>
          <p className="text-slate-500 text-sm">{step}</p>
          {/* Progress indicators */}
          <div className="flex justify-center gap-1.5 mt-4">
            {STEPS.map((s, i) => (
              <div
                key={i}
                className="w-2 h-2 rounded-full transition-colors duration-300"
                style={{
                  background: step === s ? '#00C9A7' : step > s ? '#0D1B2A' : '#E2E8F0',
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── Results ── */}
      {result && (
        <div ref={resultsRef} className="mt-8">
          <ResultsDashboard result={result} />
        </div>
      )}
    </section>
  );
}
