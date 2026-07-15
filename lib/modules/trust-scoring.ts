// ============================================================
// Module 8 + 9: Risk Assessment Engine & Decision Engine
// Purpose: Aggregate all module results into a Trust Score + verdict
// ============================================================

import {
  WebsiteInfo,
  DomainIntelligence,
  SSLInfo,
  ContactInfo,
  KeywordAnalysis,
  OfferLetterAnalysis,
  TrustScore,
  RiskLevel,
  RiskFactor,
  KnownEntityLookupResult,
} from '@/types';

interface ScoringInputs {
  website: WebsiteInfo;
  domain: DomainIntelligence;
  ssl: SSLInfo;
  contact: ContactInfo;
  keywords: KeywordAnalysis;
  offerLetter?: OfferLetterAnalysis;
  // How many pages were actually fetched and scanned for scam keywords.
  // A "no keywords found" result means something very different when this
  // is 0 (we saw nothing) versus 4 (we checked the homepage + internal pages
  // and found nothing) — the score must reflect that, not just the UI copy.
  pagesScannedCount: number;
  // A match in the curated knowledge base (database/known-entities.json),
  // if any. This is a much stronger signal than the live heuristics below —
  // it's an already-established verdict, not an inference — so it overrides
  // rather than just nudges the final score. null if no match was found.
  knownEntity: KnownEntityLookupResult | null;
}

export function calculateTrustScore(inputs: ScoringInputs): TrustScore {
  const { website, domain, ssl, contact, keywords, offerLetter, pagesScannedCount, knownEntity } = inputs;

  // ── Per-Module Scores (0-100) ─────────────────────────────

  // Website (20% weight)
  const websiteScore = computeWebsiteScore(website);

  // Domain (25% weight)
  const domainScore = computeDomainScore(domain);

  // SSL (15% weight)
  const sslScore = computeSSLScore(ssl);

  // Contact (20% weight)
  const contactScore = contact.trustScore;

  // Keywords (20% weight, inverted – high keyword risk = low score).
  // Critically: a "clean" keyword scan is only meaningful if pages were
  // actually readable. If the site blocked our scan entirely (0 pages),
  // "0 keywords found" must NOT translate into a perfect 100 — that's an
  // absence-of-evidence-as-evidence-of-absence bug, and exactly the kind of
  // false "safe" result a scam site gets for free just by blocking scrapers.
  const rawKeywordsScore = Math.max(0, 100 - keywords.riskScore);
  const keywordsScore =
    pagesScannedCount === 0
      ? 35 // unknown — capped well below "safe", can't be dragged up by a clean scan that never happened
      : pagesScannedCount === 1
      ? Math.min(rawKeywordsScore, 75) // homepage only — some signal, but capped (fee asks are often one page deeper)
      : rawKeywordsScore; // multiple pages actually checked — trust the real result

  // Offer Letter (optional – adjusts final score if present)
  const offerLetterScore = offerLetter?.score ?? null;

  // ── Weighted Overall ─────────────────────────────────────
  let weighted: number;
  if (offerLetterScore !== null) {
    weighted =
      websiteScore * 0.15 +
      domainScore * 0.20 +
      sslScore * 0.12 +
      contactScore * 0.16 +
      keywordsScore * 0.17 +
      offerLetterScore * 0.20;
  } else {
    weighted =
      websiteScore * 0.20 +
      domainScore * 0.25 +
      sslScore * 0.15 +
      contactScore * 0.20 +
      keywordsScore * 0.20;
  }

  const overall = Math.round(Math.max(0, Math.min(100, weighted)));

  // ── Risk Level ────────────────────────────────────────────
  const riskLevel: RiskLevel =
    overall >= 80 ? 'safe' :
    overall >= 60 ? 'low_risk' :
    overall >= 40 ? 'suspicious' :
    'high_risk';

  // ── Risk Factors ─────────────────────────────────────────
  const riskFactors: RiskFactor[] = [];
  const positiveFactors: string[] = [];

  // Website
  if (!website.isAccessible || website.statusCode === null) {
    riskFactors.push({ factor: 'Website Inaccessible', severity: 'high', detail: 'The website could not be reached at time of analysis' });
  } else if (website.statusCode >= 400) {
    riskFactors.push({ factor: 'Website Returned an Error', severity: 'low', detail: `Server responded with HTTP ${website.statusCode} — site may block automated scans; verify manually` });
  } else {
    positiveFactors.push('Website is accessible and responsive');
  }
  if (!website.httpsEnabled) {
    riskFactors.push({ factor: 'No HTTPS', severity: 'high', detail: 'Website does not use HTTPS encryption' });
  } else {
    positiveFactors.push('Website uses HTTPS');
  }

  // Scan coverage — a clean keyword scan only means something if we could
  // actually read the content. Flag low/zero coverage explicitly so it
  // can't be silently mistaken for "nothing suspicious was found."
  if (pagesScannedCount === 0) {
    riskFactors.push({
      factor: 'Unable to Verify Content',
      severity: 'medium',
      detail: 'The site blocked or refused our scan, so its content could not be checked for scam language. This result should not be treated as a clean bill of health.',
    });
  } else if (pagesScannedCount === 1) {
    riskFactors.push({
      factor: 'Limited Scan Coverage',
      severity: 'low',
      detail: 'Only the homepage was readable. Internship fee/payment terms are often only shown on an internal "Apply" or "Form" page, which could not be checked here.',
    });
  }

  // Domain
  if (domain.ageInDays !== null && domain.ageInDays < 30) {
    riskFactors.push({ factor: 'Very New Domain', severity: 'high', detail: `Domain is only ${domain.ageInDays} days old` });
  } else if (domain.ageInDays !== null && domain.ageInDays < 90) {
    riskFactors.push({ factor: 'New Domain', severity: 'medium', detail: `Domain is ${domain.ageInDays} days old (< 3 months)` });
  } else if (domain.ageInDays !== null && domain.ageInDays >= 365) {
    positiveFactors.push(`Domain is ${Math.floor(domain.ageInDays / 365)} year(s) old`);
  }
  if (domain.domainLifetimeDays !== null && domain.domainLifetimeDays < 365) {
    riskFactors.push({ factor: 'Short Registration Period', severity: 'medium', detail: 'Domain registered for less than 1 year' });
  }

  // SSL
  if (!ssl.hasSSL) {
    riskFactors.push({ factor: 'No SSL Certificate', severity: 'high', detail: 'Website lacks SSL/TLS certificate' });
  } else if (ssl.daysUntilExpiry !== null && ssl.daysUntilExpiry < 14) {
    riskFactors.push({ factor: 'SSL Expiring Soon', severity: 'high', detail: `Certificate expires in ${ssl.daysUntilExpiry} days` });
  } else if (ssl.isValid) {
    positiveFactors.push('Valid SSL certificate present');
  }

  // Contact
  if (contact.genericEmails.length > 0) {
    riskFactors.push({ factor: 'Generic Email Contact', severity: 'medium', detail: `Uses ${contact.genericEmails[0]} instead of a corporate email` });
  }
  if (contact.corporateEmails.length > 0) {
    positiveFactors.push(`Corporate email present: ${contact.corporateEmails[0]}`);
  }
  if (!contact.hasPhysicalAddress) {
    riskFactors.push({ factor: 'No Physical Address', severity: 'medium', detail: 'No verifiable office address found' });
  } else {
    positiveFactors.push('Physical address is listed');
  }

  // Keywords
  keywords.foundKeywords
    .filter((kw) => kw.severity === 'high')
    .forEach((kw) => {
      riskFactors.push({ factor: `Scam Keyword: "${kw.keyword}"`, severity: 'high', detail: `Found ${kw.occurrences} time(s) in content` });
    });
  keywords.foundKeywords
    .filter((kw) => kw.severity === 'medium')
    .forEach((kw) => {
      riskFactors.push({ factor: `Warning Keyword: "${kw.keyword}"`, severity: 'medium', detail: `Found ${kw.occurrences} time(s) in content` });
    });

  // Offer Letter
  if (offerLetter?.hasFeeRequest) {
    riskFactors.push({ factor: 'Fee Requested in Offer Letter', severity: 'high', detail: 'Offer letter mentions payment/fee requirements' });
  }

  // Known-Entities Knowledge Base — a curated match is the strongest signal
  // available, since it's an already-established verdict rather than an
  // inference from current live state.
  if (knownEntity) {
    const { entity, averageRating, reviews } = knownEntity;
    const ratingNote = averageRating !== null ? ` Community rating: ${averageRating}/5 from ${reviews.length} review(s).` : '';
    if (entity.verdict === 'known_scam') {
      riskFactors.push({ factor: 'Known Scam (Curated List)', severity: 'high', detail: `${entity.summary}${ratingNote}` });
    } else if (entity.verdict === 'certification_mill') {
      riskFactors.push({ factor: 'Known Certification Mill (Curated List)', severity: 'high', detail: `${entity.summary}${ratingNote}` });
    } else if (entity.verdict === 'caution') {
      riskFactors.push({ factor: 'Flagged for Caution (Curated List)', severity: 'medium', detail: `${entity.summary}${ratingNote}` });
    } else if (entity.verdict === 'verified_legitimate') {
      positiveFactors.push(`Verified legitimate in curated knowledge base: ${entity.summary}${ratingNote}`);
    }
  }

  // ── Verdict ───────────────────────────────────────────────
  // A site that blocks our scan entirely cannot be called "safe" or
  // "verified" no matter how good its domain/SSL/contact scores look —
  // those modules say nothing about whether the actual internship terms
  // are legitimate. Cap the ceiling explicitly rather than relying on the
  // keyword-score dampening alone to pull the weighted average down enough.
  const verdictRaw =
    overall >= 85 ? 'verified' :
    overall >= 70 ? 'likely_safe' :
    overall >= 50 ? 'suspicious' :
    overall >= 30 ? 'likely_scam' :
    'scam';

  const verdict: TrustScore['verdict'] =
    pagesScannedCount === 0 && (verdictRaw === 'verified' || verdictRaw === 'likely_safe')
      ? 'suspicious'
      : verdictRaw;

  const riskLevelFinal: RiskLevel =
    pagesScannedCount === 0 && (riskLevel === 'safe' || riskLevel === 'low_risk')
      ? 'suspicious'
      : riskLevel;

  // ── Known-Entity Override ─────────────────────────────────
  // A curated, sourced verdict beats the live heuristic estimate — that's
  // the whole point of maintaining the list. known_scam/certification_mill
  // forces the worst verdict regardless of how clean the live signals look
  // (this is exactly the gap that motivated building the list: a
  // competently-run scam can look clean on every live heuristic).
  // verified_legitimate raises a floor rather than forcing "verified",
  // since a known-good company's site could still be temporarily
  // misconfigured (expired cert, etc.) and that's still worth surfacing.
  let overallFinal = overall;
  let verdictFinal = verdict;
  let riskLevelFinalOverridden = riskLevelFinal;

  function verdictFromScore(score: number): TrustScore['verdict'] {
    return score >= 85 ? 'verified' :
      score >= 70 ? 'likely_safe' :
      score >= 50 ? 'suspicious' :
      score >= 30 ? 'likely_scam' :
      'scam';
  }

  function riskLevelFromScore(score: number): RiskLevel {
    return score >= 80 ? 'safe' : score >= 60 ? 'low_risk' : score >= 40 ? 'suspicious' : 'high_risk';
  }

  if (knownEntity?.entity.verdict === 'known_scam') {
    overallFinal = Math.min(overall, 10);
    verdictFinal = 'scam';
    riskLevelFinalOverridden = 'high_risk';
  } else if (knownEntity?.entity.verdict === 'certification_mill') {
    overallFinal = Math.min(overall, 20);
    verdictFinal = 'likely_scam';
    riskLevelFinalOverridden = 'high_risk';
  } else if (knownEntity?.entity.verdict === 'caution') {
    // Cap the score, then re-derive the verdict/risk level FROM that capped
    // score so all three stay consistent with each other (rather than
    // capping the number but leaving an unrelated verdict string in place).
    overallFinal = Math.min(overall, 55);
    verdictFinal = verdictFromScore(overallFinal);
    riskLevelFinalOverridden = riskLevelFromScore(overallFinal);
  } else if (knownEntity?.entity.verdict === 'verified_legitimate') {
    // Raise the floor, then re-derive verdict/risk level from the raised
    // score for the same consistency reason.
    overallFinal = Math.max(overall, 75);
    verdictFinal = verdictFromScore(overallFinal);
    riskLevelFinalOverridden = riskLevelFromScore(overallFinal);
  }

  const recommendation = buildRecommendation(verdictFinal, riskFactors, pagesScannedCount, knownEntity);

  const label =
    riskLevelFinalOverridden === 'safe' ? 'Safe' :
    riskLevelFinalOverridden === 'low_risk' ? 'Low Risk' :
    riskLevelFinalOverridden === 'suspicious' ? 'Suspicious' :
    'High Risk';

  return {
    overall: overallFinal,
    riskLevel: riskLevelFinalOverridden,
    label,
    breakdown: {
      website: Math.round(websiteScore),
      domain: Math.round(domainScore),
      ssl: Math.round(sslScore),
      contact: Math.round(contactScore),
      keywords: Math.round(keywordsScore),
      ...(offerLetterScore !== null && { offerLetter: Math.round(offerLetterScore) }),
    },
    riskFactors,
    positiveFactors,
    recommendation,
    verdict: verdictFinal,
  };
}

// ── Sub-score Helpers ─────────────────────────────────────────

function computeWebsiteScore(website: WebsiteInfo): number {
  // True network failure (DNS/timeout/refused) — statusCode is null
  if (!website.isAccessible || website.statusCode === null) return 10;

  // Server responded. A 403/429 often just means anti-bot protection blocked our
  // scanner — the site is genuinely online, so don't punish it as harshly as a real outage.
  const status = website.statusCode;
  let score = status >= 200 && status < 400 ? 60 : status === 403 || status === 429 ? 45 : 25;

  if (website.httpsEnabled) score += 20;
  if (website.contactEmail) score += 10;
  if (website.hasContactPage) score += 5;
  if (website.hasPhysicalAddress) score += 10;
  if (website.responseTime < 2000) score += 5;
  return Math.min(100, score);
}

function computeDomainScore(domain: DomainIntelligence): number {
  if (domain.ageInDays === null) return 40;
  const age = domain.ageInDays;
  if (age >= 1825) return 95; // 5+ years
  if (age >= 730) return 85;  // 2+ years
  if (age >= 365) return 70;  // 1+ year
  if (age >= 180) return 55;  // 6+ months
  if (age >= 90) return 40;   // 3+ months
  if (age >= 30) return 25;   // 1+ month
  return 10;                  // < 30 days
}

function computeSSLScore(ssl: SSLInfo): number {
  if (!ssl.hasSSL) return 0;
  if (!ssl.isValid) return 20;
  if (ssl.daysUntilExpiry === null) return 70;
  if (ssl.daysUntilExpiry < 14) return 30;
  if (ssl.daysUntilExpiry < 30) return 55;
  if (ssl.daysUntilExpiry < 60) return 75;
  return 100;
}

function buildRecommendation(
  verdict: string,
  riskFactors: RiskFactor[],
  pagesScannedCount: number,
  knownEntity: KnownEntityLookupResult | null
): string {
  const highCount = riskFactors.filter((r) => r.severity === 'high').length;

  if (knownEntity?.entity.verdict === 'known_scam') {
    return `This company is on our curated list of known scams: ${knownEntity.entity.summary} Do NOT pay any fees or share personal information.`;
  }
  if (knownEntity?.entity.verdict === 'certification_mill') {
    return `This company is on our curated list of certification mills: ${knownEntity.entity.summary} Any certificate from them is unlikely to hold real value — verify accreditation independently before paying anything.`;
  }
  if (knownEntity?.entity.verdict === 'caution') {
    return `This company has a caution flag in our curated list: ${knownEntity.entity.summary} Combine this with the other findings below before deciding.`;
  }
  if (knownEntity?.entity.verdict === 'verified_legitimate') {
    return `This company is on our curated list of verified legitimate providers: ${knownEntity.entity.summary} Still worth checking the specific role/offer details below.`;
  }

  if (pagesScannedCount === 0) {
    return (
      'We could not read this website\'s content, so we cannot confirm whether it is safe — ' +
      'a "Suspicious" rating here means "unverified," not "confirmed risky." Do not pay any fees ' +
      'or share personal documents based on this scan alone. Check our community reports, search the ' +
      'company name plus "scam" or "review", and verify the company independently before proceeding.'
    );
  }

  switch (verdict) {
    case 'verified':
      return 'This company shows strong trust indicators. Proceed with normal caution.';
    case 'likely_safe':
      return 'This company appears legitimate. Verify details independently before committing.';
    case 'suspicious':
      return `${highCount} high-severity issue(s) found. Research this company further before sharing personal information.`;
    case 'likely_scam':
      return 'Multiple red flags detected. Do NOT pay any fees. Report this on our community portal.';
    case 'scam':
      return 'This appears to be a scam. Do NOT engage. Block and report immediately.';
    default:
      return 'Unable to determine risk level – proceed with extreme caution.';
  }
}
