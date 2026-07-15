// ============================================================
// Module 6: Offer Letter Analyzer
// Purpose: Analyze uploaded internship offer letters (text content)
// ============================================================

import { OfferLetterAnalysis } from '@/types';
import { analyzeKeywords } from './keyword-detector';

export function analyzeOfferLetter(text: string): OfferLetterAnalysis {
  const lowerText = text.toLowerCase();

  // ── Positive Checks ──────────────────────────────────────
  const hasCompanyDetails = checkCompanyDetails(lowerText);
  const hasOfficialEmail = checkOfficialEmail(text);
  const hasContactInfo = checkContactInfo(text);
  const hasLegalInfo = checkLegalInfo(lowerText);
  const hasSignature = checkSignature(lowerText);

  // ── Negative Checks ──────────────────────────────────────
  const hasFeeRequest = checkFeeRequest(lowerText);
  const keywords = analyzeKeywords(text);

  // ── Score Calculation ────────────────────────────────────
  let score = 50;
  const detectedIssues: string[] = [];
  const positives: string[] = [];

  if (hasCompanyDetails) {
    score += 15;
    positives.push('Company details are present');
  } else {
    score -= 15;
    detectedIssues.push('Missing company name/address/CIN');
  }

  if (hasOfficialEmail) {
    score += 15;
    positives.push('Official corporate email found');
  } else {
    score -= 15;
    detectedIssues.push('No official company email – uses generic provider');
  }

  if (hasContactInfo) {
    score += 10;
    positives.push('Contact information included');
  } else {
    score -= 5;
    detectedIssues.push('Missing contact information');
  }

  if (hasFeeRequest) {
    score -= 30;
    detectedIssues.push('Fee/payment requested in offer letter – major red flag');
  }

  if (hasLegalInfo) {
    score += 10;
    positives.push('Legal / terms information present');
  } else {
    score -= 5;
    detectedIssues.push('No legal information or terms found');
  }

  if (hasSignature) {
    score += 10;
    positives.push('Authorized signature/stamp mentioned');
  } else {
    score -= 5;
    detectedIssues.push('No authorized signature found');
  }

  // Deduct for scam keywords
  if (keywords.foundKeywords.length > 0) {
    score -= Math.min(25, keywords.riskScore / 2);
    keywords.foundKeywords.forEach((kw) =>
      detectedIssues.push(`Scam keyword detected: "${kw.keyword}"`)
    );
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  return {
    score,
    hasCompanyDetails,
    hasOfficialEmail,
    hasContactInfo,
    hasFeeRequest,
    hasLegalInfo,
    hasSignature,
    detectedIssues,
    positives,
    extractedText: text.slice(0, 500),
  };
}

// ── Helpers ──────────────────────────────────────────────────

function checkCompanyDetails(text: string): boolean {
  return (
    /(?:private limited|pvt\.?\s*ltd|llp|inc\.|incorporated|llc)/i.test(text) ||
    /cin\s*[:-]?\s*[ul]\d{5}/i.test(text) ||
    /(?:registered office|corporate office|head office)/i.test(text)
  );
}

function checkOfficialEmail(text: string): boolean {
  const emailRegex = /[a-zA-Z0-9._%+-]+@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  const genericProviders = [
    'gmail.com', 'yahoo.com', 'hotmail.com',
    'outlook.com', 'rediffmail.com', 'yahoo.in',
  ];
  let match;
  while ((match = emailRegex.exec(text)) !== null) {
    if (!genericProviders.includes(match[1].toLowerCase())) return true;
  }
  return false;
}

function checkContactInfo(text: string): boolean {
  return /\+?[\d\s\-().]{10,}/.test(text) || /contact|reach us|helpdesk/i.test(text);
}

function checkLegalInfo(text: string): boolean {
  return (
    /terms\s*(?:and|&)\s*conditions/i.test(text) ||
    /non[-\s]?disclosure/i.test(text) ||
    /confidentiality/i.test(text) ||
    /jurisdiction/i.test(text)
  );
}

function checkSignature(text: string): boolean {
  return (
    /(?:authorized|authorised)\s*signatory/i.test(text) ||
    /(?:hr\s*manager|hiring\s*manager|managing\s*director|ceo|cto)/i.test(text) ||
    /(?:signature|signed\s*by|stamp)/i.test(text)
  );
}

function checkFeeRequest(text: string): boolean {
  return (
    /(?:registration|training|processing|certificate)\s*fee/i.test(text) ||
    /pay\s+(?:rs|₹|inr)/i.test(text) ||
    /security\s*deposit/i.test(text) ||
    /advance\s*payment/i.test(text)
  );
}
