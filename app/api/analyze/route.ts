// ============================================================
// API Route: /api/analyze
// Orchestrates all Phase 1-3 modules
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { analyzeWebsite } from '@/lib/modules/website-analyzer';
import { analyzeDomain } from '@/lib/modules/domain-intelligence';
import { checkSSL } from '@/lib/modules/ssl-checker';
import { checkContactAuthenticity } from '@/lib/modules/contact-checker';
import { analyzeKeywords } from '@/lib/modules/keyword-detector';
import { calculateTrustScore } from '@/lib/modules/trust-scoring';
import { predictScamLikelihood } from '@/lib/modules/scam-predictor';
import { findKnownEntity } from '@/lib/utils/known-entities-store';
import { AnalysisResult } from '@/types';

// This route makes several outbound calls (target site, RDAP, crt.sh) that can
// each take a few seconds. Vercel's default serverless timeout (10s on Hobby)
// can be too short; this raises the ceiling on plans that support it. Hobby
// plans cap at 60s regardless of this value, which is still enough headroom.
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { url, offerLetterText } = body as {
      url: string;
      offerLetterText?: string;
    };

    if (!url || typeof url !== 'string') {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    const cleanUrl = url.trim().startsWith('http') ? url.trim() : `https://${url.trim()}`;

    // Run website + SSL analysis in parallel (independent network calls)
    const [{ info: website, crawledPages }, ssl] = await Promise.all([
      analyzeWebsite(cleanUrl),
      checkSSL(cleanUrl),
    ]);

    const domain = await analyzeDomain(website.domain);

    // Strip HTML tags for keyword/contact text analysis. Combines the
    // homepage with any scam-relevant internal pages found during crawling
    // (e.g. "/internship", "/apply", "/form") — scam fee/payment language is
    // very often placed one click away from the homepage, not on it, so
    // checking the homepage alone misses it.
    const stripHtml = (html: string) =>
      html
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ');

    // A 403/429/5xx response with a short body is almost always a block page
    // or proxy error message, not real site content — counting that as
    // "scanned" would let a site earn full keyword-scan credit just by
    // serving an error page. Require a non-error status AND a body long
    // enough to plausibly be a real page before trusting it as coverage.
    const MIN_REAL_PAGE_LENGTH = 500;
    const isGenuineContent = (p: { statusCode: number | null; html: string }) =>
      p.statusCode !== null &&
      p.statusCode < 400 &&
      p.html.length >= MIN_REAL_PAGE_LENGTH;

    const genuinePages = crawledPages.filter(isGenuineContent);
    // Still feed all fetched text into keyword detection — even a partial or
    // error-ish page might leak something useful — but only count genuinely
    // substantial, non-error pages toward "coverage" for scoring purposes.
    const pageText = crawledPages.map((p) => stripHtml(p.html)).join(' ');
    const pagesScanned = genuinePages.map((p) => p.url);

    const contact = checkContactAuthenticity(
      website.contactEmail ? [website.contactEmail] : [],
      website.domain,
      pageText
    );

    const keywords = analyzeKeywords(pageText + ' ' + (offerLetterText ?? ''));

    // Offer letter analysis if text provided
    let offerLetter;
    if (offerLetterText && offerLetterText.trim().length > 50) {
      const { analyzeOfferLetter } = await import('@/lib/modules/offer-letter-analyzer');
      offerLetter = analyzeOfferLetter(offerLetterText);
    }

    // Check the curated known-entities knowledge base (manually maintained,
    // see database/known-entities.json). A match here is a much stronger
    // signal than any of the live heuristics above, since it represents an
    // already-confirmed verdict rather than an inference from current
    // domain/SSL/keyword state. Failures here (e.g. no database attached)
    // degrade gracefully to "no match" rather than failing the whole scan.
    let knownEntity = null;
    try {
      knownEntity = await findKnownEntity(website.domain, website.companyName);
    } catch (err) {
      console.error('[/api/analyze] known-entities lookup failed (continuing without it):', err);
    }

    const trustScore = calculateTrustScore({
      website,
      domain,
      ssl,
      contact,
      keywords,
      offerLetter,
      pagesScannedCount: pagesScanned.length,
      knownEntity,
    });

    const prediction = predictScamLikelihood({
      website,
      domain,
      ssl,
      contact,
      keywords,
      offerLetter,
      pagesScannedCount: pagesScanned.length,
      knownEntity,
    });

    const result: AnalysisResult = {
      url: cleanUrl,
      analyzedAt: new Date().toISOString(),
      website,
      domain,
      ssl,
      contact,
      keywords,
      offerLetter,
      trustScore,
      prediction,
      pagesScanned,
      knownEntity,
    };

    return NextResponse.json(result);
  } catch (err) {
    console.error('[/api/analyze]', err);
    return NextResponse.json(
      { error: 'Analysis failed. Please try again.' },
      { status: 500 }
    );
  }
}
