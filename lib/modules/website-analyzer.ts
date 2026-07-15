// ============================================================
// Module 1: Website Information Analyzer
// Purpose: Collect basic information about the submitted company website
// ============================================================

import { WebsiteInfo } from '@/types';

// Shared browser-like headers so legitimate sites' bot-protection (Cloudflare,
// Fastly, etc.) don't return false 403s that would wrongly tank the trust score.
export const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

// Scam offers very often put the actual fee/payment ask on a page one click
// away from the homepage (an "Apply", "Internship", or "Form" page) rather
// than on the homepage itself, which tends to be generic marketing copy.
// Checking only the homepage misses this entirely — so we look at the
// homepage's own links and proactively fetch a handful of the most
// scam-relevant ones too. This is a best-effort crawl (capped, time-boxed,
// same-origin only) — not a full site crawl.
const RELEVANT_PATH_PATTERNS = [
  /intern(ship)?/i,
  /\bapply\b/i,
  /\bform\b/i,
  /admission/i,
  /enroll?ment/i,
  /registration/i,
  /\bfee(s)?\b/i,
  /pricing/i,
  /payment/i,
  /\bjoin\b/i,
];

const MAX_PAGES_TO_CRAWL = 4; // homepage + up to this many internal pages
const PER_PAGE_TIMEOUT_MS = 8000;

export interface CrawledPage {
  url: string;
  statusCode: number | null;
  html: string;
}

export async function analyzeWebsite(
  url: string
): Promise<{ info: WebsiteInfo; rawHtml: string; crawledPages: CrawledPage[] }> {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url.startsWith('http') ? url : `https://${url}`);
  } catch {
    return {
      rawHtml: '',
      crawledPages: [],
      info: {
        url,
        domain: url,
        isAccessible: false,
        httpsEnabled: false,
        companyName: null,
        contactEmail: null,
        contactPhone: null,
        hasContactPage: false,
        hasPhysicalAddress: false,
        responseTime: 0,
        statusCode: null,
        error: 'Invalid URL format',
      },
    };
  }

  const domain = parsedUrl.hostname.replace(/^www\./, '');
  const httpsEnabled = parsedUrl.protocol === 'https:';
  const start = Date.now();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PER_PAGE_TIMEOUT_MS);

    const response = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      headers: BROWSER_HEADERS,
    });
    clearTimeout(timeout);

    const responseTime = Date.now() - start;
    const html = await response.text();

    const companyName = extractCompanyName(html, domain);
    const contactEmail = extractContactEmail(html);
    const contactPhone = extractContactPhone(html);
    const hasContactPage = checkContactPage(html);
    const hasPhysicalAddress = checkPhysicalAddress(html);

    const homepage: CrawledPage = { url: parsedUrl.toString(), statusCode: response.status, html };

    // Best-effort: find and fetch a few internal pages most likely to carry
    // fee/payment/internship-application content. Failures here are silently
    // skipped — this is a bonus signal, not a requirement.
    const internalPages = await crawlRelevantInternalPages(parsedUrl, html);

    return {
      rawHtml: html,
      crawledPages: [homepage, ...internalPages],
      info: {
        url: parsedUrl.toString(),
        domain,
        // Any HTTP response (even 4xx/5xx) means the server is reachable/online.
        // True inaccessibility is a network-level failure (DNS, timeout, refused) — caught below.
        isAccessible: true,
        httpsEnabled,
        companyName,
        contactEmail,
        contactPhone,
        hasContactPage,
        hasPhysicalAddress,
        responseTime,
        statusCode: response.status,
      },
    };
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Unknown error fetching website';
    return {
      rawHtml: '',
      crawledPages: [],
      info: {
        url: parsedUrl.toString(),
        domain,
        isAccessible: false,
        httpsEnabled,
        companyName: null,
        contactEmail: null,
        contactPhone: null,
        hasContactPage: false,
        hasPhysicalAddress: false,
        responseTime: Date.now() - start,
        statusCode: null,
        error: msg,
      },
    };
  }
}

// ── Internal page crawling ────────────────────────────────────

async function crawlRelevantInternalPages(
  baseUrl: URL,
  homepageHtml: string
): Promise<CrawledPage[]> {
  const candidates = extractSameOriginLinks(baseUrl, homepageHtml)
    .filter((link) => RELEVANT_PATH_PATTERNS.some((p) => p.test(link.pathname)))
    .slice(0, MAX_PAGES_TO_CRAWL);

  if (candidates.length === 0) return [];

  const results = await Promise.allSettled(
    candidates.map(async (link) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), PER_PAGE_TIMEOUT_MS);
      try {
        const res = await fetch(link.toString(), {
          signal: controller.signal,
          headers: BROWSER_HEADERS,
        });
        const html = await res.text();
        return { url: link.toString(), statusCode: res.status, html } as CrawledPage;
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  return results
    .filter((r): r is PromiseFulfilledResult<CrawledPage> => r.status === 'fulfilled')
    .map((r) => r.value);
}

function extractSameOriginLinks(baseUrl: URL, html: string): URL[] {
  const hrefRegex = /href=["']([^"'#]+)["']/gi;
  const seen = new Set<string>();
  const links: URL[] = [];
  let match: RegExpExecArray | null;

  while ((match = hrefRegex.exec(html)) !== null) {
    try {
      const resolved = new URL(match[1], baseUrl);
      if (resolved.hostname !== baseUrl.hostname) continue; // same-origin only
      const key = resolved.pathname;
      if (seen.has(key)) continue;
      seen.add(key);
      links.push(resolved);
    } catch {
      // ignore malformed hrefs (mailto:, javascript:, etc.)
    }
  }
  return links;
}

// ── Helpers ──────────────────────────────────────────────────

function extractCompanyName(html: string, domain: string): string | null {
  // Try <title>
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (titleMatch) {
    // Split on common separators used between brand name and tagline
    const title = titleMatch[1]
      .split(/\s*[-|–—:·•]\s*/)[0]
      .trim();
    if (title.length > 1 && title.length < 60) return title;
  }

  // Try og:site_name
  const ogMatch = html.match(
    /property="og:site_name"\s+content="([^"]+)"/i
  );
  if (ogMatch) return ogMatch[1].trim();

  // Fallback: humanize domain
  return domain
    .split('.')[0]
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function extractContactEmail(html: string): string | null {
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const matches = html.match(emailRegex) || [];
  const realMatches = matches.filter((e) => !isPlaceholderEmail(e));

  // Prioritise corporate-looking emails
  const corpEmail = realMatches.find(
    (e) =>
      !/(gmail|yahoo|hotmail|outlook|rediffmail)\.com/i.test(e) &&
      !/noreply|no-reply|donotreply/i.test(e)
  );
  if (corpEmail) return corpEmail.toLowerCase();

  return realMatches[0]?.toLowerCase() ?? null;
}

function isPlaceholderEmail(email: string): boolean {
  return /^(you|your[-_]?name|example|user|test|john\.?doe|jane\.?doe|name|email|sample|placeholder|someone|info)@(domain|example|yourcompany|company|email|test|sample)\.(com|org|net)$/i.test(
    email
  );
}

function extractContactPhone(html: string): string | null {
  const phoneRegex =
    /(?:\+91[\s-]?)?(?:\d{10}|\d{5}[\s-]\d{5}|\(\d{4}\)[\s-]\d{6})/g;
  const matches = html.match(phoneRegex);
  return matches?.[0] ?? null;
}

function checkContactPage(html: string): boolean {
  const contactPatterns = [
    /href=["'][^"']*contact[^"']*["']/i,
    /href=["'][^"']*about[^"']*["']/i,
    /href=["'][^"']*reach[^"']*["']/i,
  ];
  return contactPatterns.some((p) => p.test(html));
}

function checkPhysicalAddress(html: string): boolean {
  const addressPatterns = [
    /\d+[,\s]+[A-Z][a-z]+\s+(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Nagar|Colony|Block)/i,
    /(?:Mumbai|Delhi|Bangalore|Bengaluru|Chennai|Hyderabad|Pune|Kolkata|Noida|Gurugram)/i,
    /PIN\s*[-:]?\s*\d{6}/i,
    /\b\d{6}\b(?:\s*,\s*India)?/i,
  ];
  return addressPatterns.some((p) => p.test(html));
}
