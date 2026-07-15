// ============================================================
// Phase 6 (Optional): Module 14 – Scam Prediction Model
// ============================================================
// IMPORTANT — what this actually is:
// The original brief calls for training a classifier on labeled "known
// scam" / "known genuine" offer datasets. InternShield does not ship with
// such a labeled dataset, and this app runs as Vercel serverless functions
// with no persistent storage or training pipeline — there is nowhere to
// train or host a real model.
//
// Building a fake "trained model" that's secretly just rules would be
// misleading. Instead, this module implements a transparent, weighted
// multi-feature scoring function over exactly the features the brief
// specifies (domain age, email type, fee keywords, SSL status, offer
// letter score). It is logistic-regression-shaped (weighted sum -> sigmoid
// -> label) so it is a drop-in upgrade path: if a labeled dataset is ever
// collected (e.g. from the community reports this app already gathers),
// the weights below can be replaced by ones fit with real logistic
// regression / a small sklearn model, without changing the calling code
// or output shape.
// ============================================================

import {
  WebsiteInfo,
  DomainIntelligence,
  SSLInfo,
  ContactInfo,
  KeywordAnalysis,
  OfferLetterAnalysis,
  ScamPrediction,
  FeatureContribution,
  KnownEntityLookupResult,
} from '@/types';

interface PredictorInputs {
  website: WebsiteInfo;
  domain: DomainIntelligence;
  ssl: SSLInfo;
  contact: ContactInfo;
  keywords: KeywordAnalysis;
  offerLetter?: OfferLetterAnalysis;
  pagesScannedCount: number;
  knownEntity: KnownEntityLookupResult | null;
}

// Each feature is normalized to [-1, +1]: +1 = strongly "safe", -1 = strongly "scam".
// Weights are hand-set based on which signals correlate most with real internship
// scams (fee requests and scam keywords are the strongest tells; domain age and
// SSL are supporting evidence since legitimate-but-new companies do exist).
const WEIGHTS = {
  domainAge: 1.3,
  emailType: 1.1,
  feeKeywords: 2.4,
  sslStatus: 0.7,
  offerLetterScore: 1.6,
  placementGuarantee: 1.0,
} as const;

const BIAS = 0.15; // slight prior toward "safe" absent strong evidence either way

export function predictScamLikelihood(inputs: PredictorInputs): ScamPrediction {
  const { domain, ssl, contact, keywords, offerLetter, pagesScannedCount, knownEntity } = inputs;
  const contributions: FeatureContribution[] = [];

  // ── Feature 1: Domain Age ──────────────────────────────
  let domainAgeFeature = 0;
  if (domain.ageInDays !== null) {
    // Map age in days to [-1, 1]: <30d = -1 (scam-like), 2+ years = +1 (safe-like)
    domainAgeFeature = clamp(
      (domain.ageInDays - 180) / 545, // centers around ~6mo, scales over ~1.5yr
      -1,
      1
    );
    contributions.push({
      feature: 'Domain Age',
      value: `${domain.ageInDays} days`,
      pointsToward: domainAgeFeature > 0.1 ? 'safe' : domainAgeFeature < -0.1 ? 'scam' : 'neutral',
      weight: Math.round(Math.abs(domainAgeFeature) * WEIGHTS.domainAge * 20),
    });
  } else {
    contributions.push({
      feature: 'Domain Age',
      value: 'Unknown',
      pointsToward: 'neutral',
      weight: 0,
    });
  }

  // ── Feature 2: Email Type ──────────────────────────────
  const hasCorporate = contact.corporateEmails.length > 0;
  const hasGeneric = contact.genericEmails.length > 0;
  const emailFeature = hasCorporate && !hasGeneric ? 1 : hasGeneric && !hasCorporate ? -1 : 0;
  contributions.push({
    feature: 'Email Type',
    value: hasCorporate ? 'Corporate domain email' : hasGeneric ? 'Generic provider (Gmail/Yahoo)' : 'Not found',
    pointsToward: emailFeature > 0 ? 'safe' : emailFeature < 0 ? 'scam' : 'neutral',
    weight: Math.round(Math.abs(emailFeature) * WEIGHTS.emailType * 20),
  });

  // ── Feature 3: Fee Keywords ─────────────────────────────
  const feeKeywordHits = keywords.foundKeywords.filter(
    (k) => k.category === 'fee_related' || k.category === 'advance_payment'
  );
  const offerLetterFee = offerLetter?.hasFeeRequest ?? false;
  // "None detected" only counts as a point toward "safe" if we actually had
  // content to check. If the site blocked our scan (0 pages read), absence
  // of keywords is absence of evidence, not evidence of absence — treat it
  // as neutral so it can't be used to inflate a "safe" prediction.
  const feeFeature =
    feeKeywordHits.length > 0 || offerLetterFee ? -1 : pagesScannedCount === 0 ? 0 : 0.3;
  contributions.push({
    feature: 'Fee Keywords',
    value:
      feeKeywordHits.length > 0
        ? `${feeKeywordHits.length} fee-related term(s) found`
        : offerLetterFee
        ? 'Fee requested in offer letter'
        : pagesScannedCount === 0
        ? 'Could not check — site blocked scan'
        : 'None detected',
    pointsToward: feeFeature < 0 ? 'scam' : feeFeature > 0 ? 'safe' : 'neutral',
    weight: Math.round(Math.abs(feeFeature) * WEIGHTS.feeKeywords * 20),
  });

  // ── Feature 4: SSL Status ───────────────────────────────
  const sslFeature = !ssl.hasSSL ? -1 : ssl.isValid ? 0.6 : -0.4;
  contributions.push({
    feature: 'SSL Status',
    value: !ssl.hasSSL ? 'No SSL' : ssl.isValid ? 'Valid SSL' : 'Invalid/Expired SSL',
    pointsToward: sslFeature > 0 ? 'safe' : sslFeature < 0 ? 'scam' : 'neutral',
    weight: Math.round(Math.abs(sslFeature) * WEIGHTS.sslStatus * 20),
  });

  // ── Feature 5: Offer Letter Score ──────────────────────
  let offerLetterFeature = 0;
  if (offerLetter) {
    offerLetterFeature = clamp((offerLetter.score - 50) / 50, -1, 1);
    contributions.push({
      feature: 'Offer Letter Score',
      value: `${offerLetter.score}/100`,
      pointsToward: offerLetterFeature > 0.1 ? 'safe' : offerLetterFeature < -0.1 ? 'scam' : 'neutral',
      weight: Math.round(Math.abs(offerLetterFeature) * WEIGHTS.offerLetterScore * 20),
    });
  }

  // ── Feature 6: Placement Guarantee Language ────────────
  const placementHits = keywords.foundKeywords.filter((k) => k.category === 'placement_guarantee');
  const placementFeature = placementHits.length > 0 ? -1 : 0;
  if (placementHits.length > 0) {
    contributions.push({
      feature: 'Placement Guarantee Claims',
      value: placementHits.map((k) => k.keyword).join(', '),
      pointsToward: 'scam',
      weight: Math.round(WEIGHTS.placementGuarantee * 20),
    });
  }

  // ── Weighted sum -> sigmoid -> label ────────────────────
  const weightedSum =
    domainAgeFeature * WEIGHTS.domainAge +
    emailFeature * WEIGHTS.emailType +
    feeFeature * WEIGHTS.feeKeywords +
    sslFeature * WEIGHTS.sslStatus +
    offerLetterFeature * WEIGHTS.offerLetterScore +
    placementFeature * WEIGHTS.placementGuarantee +
    BIAS;

  const safetyProbability = sigmoid(weightedSum); // 0 = certain scam, 1 = certain safe

  const labelRaw: ScamPrediction['label'] =
    safetyProbability >= 0.65 ? 'safe' : safetyProbability >= 0.4 ? 'suspicious' : 'likely_scam';

  // Same principle as the trust score: a blocked scan can't earn "safe" —
  // we simply don't know, and "safe" implies we checked and it was clean.
  const labelCapped: ScamPrediction['label'] =
    pagesScannedCount === 0 && labelRaw === 'safe' ? 'suspicious' : labelRaw;

  // Confidence = distance from the 0.5 (maximally uncertain) midpoint, rescaled to 0-100
  const confidenceRaw = Math.round(Math.abs(safetyProbability - 0.5) * 2 * 100);
  // Cap confidence when we had little or no real content to evaluate —
  // a model "confidently" predicting safe/scam off zero readable pages is
  // overstating what it actually knows.
  const confidenceCapped =
    pagesScannedCount === 0 ? Math.min(confidenceRaw, 40) : confidenceRaw;

  // ── Known-Entity Override ─────────────────────────────────
  // Same rationale as trust-scoring.ts: a curated, sourced verdict is
  // stronger evidence than this heuristic's live feature read, so it wins.
  let label = labelCapped;
  let confidence = confidenceCapped;
  let verifiedButCapped = false;
  if (knownEntity) {
    contributions.unshift({
      feature: 'Curated Knowledge Base Match',
      value: `${knownEntity.entity.companyName} — ${knownEntity.entity.verdict.replace(/_/g, ' ')}`,
      pointsToward: knownEntity.entity.verdict === 'verified_legitimate' ? 'safe' : 'scam',
      weight: 100,
    });
    if (knownEntity.entity.verdict === 'known_scam' || knownEntity.entity.verdict === 'certification_mill') {
      label = 'likely_scam';
      confidence = Math.max(confidence, 90);
    } else if (knownEntity.entity.verdict === 'caution' && label === 'safe') {
      label = 'suspicious';
    } else if (knownEntity.entity.verdict === 'verified_legitimate' && label !== 'safe') {
      // Raise the floor, don't force the ceiling: a verified-legitimate match
      // never pushes the label down, but it also doesn't force it all the way
      // up to "safe" if the live scan itself came back thin/uncertain — note
      // when that's the actual reason it's not "safe" so it doesn't read as
      // a contradiction (verified company + non-safe label).
      label = 'suspicious';
      verifiedButCapped = true;
    }
  }

  // Sort contributions by influence so the UI can show the biggest factors first
  contributions.sort((a, b) => b.weight - a.weight);

  return {
    label,
    confidence,
    featureContributions: contributions,
    modelNote:
      verifiedButCapped
        ? `${knownEntity!.entity.companyName} is verified legitimate in the curated knowledge base, but ` +
          'this specific scan could not read live page content (the site blocked it or returned little to ' +
          'check), so the label is held at "suspicious" rather than "safe" — the company is trusted, this ' +
          'particular scan just has nothing fresh to confirm.'
        : knownEntity
        ? 'This prediction is anchored by a match in the curated knowledge base (a sourced, ' +
          'human-reviewed verdict), with the usual heuristic features as supporting context below.'
        : pagesScannedCount === 0
        ? 'Heuristic weighted-feature model, not a trained classifier. The target site blocked our scan, ' +
          'so this prediction is based on domain/SSL signals alone, with no visibility into the actual page ' +
          'content — treat it as low-confidence regardless of the label shown.'
        : 'Heuristic weighted-feature model, not a trained classifier. Weights are hand-set ' +
          'based on known scam patterns. See code comments for the path to a real trained model ' +
          'once a labeled dataset (e.g. from community reports) is available.',
  };
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function clamp(x: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, x));
}
